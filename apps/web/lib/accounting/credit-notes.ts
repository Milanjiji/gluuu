import type { PoolClient } from "pg";
import { SYSTEM_KEYS } from "@/lib/accounting/chart";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import { buildCreditNotePosting, repostSource } from "@/lib/accounting/postings";
import { applyCreditNoteStock, fromMilliQty, toMilliQty } from "@/lib/accounting/stock";
import { recostItems } from "@/lib/accounting/valuation";

export class CreditNoteValidationError extends Error {
  public readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "CreditNoteValidationError";
    this.status = status;
  }
}

export async function validateLinkedInvoiceCreditLimits(
  client: PoolClient,
  input: {
    userId: string;
    invoiceId: string;
    contactId: string;
    excludeCreditNoteId?: string;
    lines: Array<{
      invoice_item_id?: string | null;
      quantity: number | string;
    }>;
    newTotalPaise: number;
  }
): Promise<{
  invoiceNumber: string;
  placeOfSupply: string | null;
  isInterState: boolean;
}> {
  const invRes = await client.query<{
    id: string;
    invoice_number: string;
    contact_id: string;
    status: string;
    place_of_supply: string | null;
    is_inter_state: boolean;
    total: string;
  }>(
    `SELECT id, invoice_number, contact_id, status, place_of_supply,
            is_inter_state, total::text AS total
     FROM accounting_invoices
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [input.invoiceId, input.userId]
  );
  const inv = invRes.rows[0];
  if (!inv) {
    throw new CreditNoteValidationError("Linked invoice not found", 404);
  }
  if (inv.status === "draft" || inv.status === "cancelled") {
    throw new CreditNoteValidationError(
      `Cannot create a credit note for a ${inv.status} invoice`,
      400
    );
  }
  if (inv.contact_id !== input.contactId) {
    throw new CreditNoteValidationError(
      "Credit note customer must match linked invoice customer",
      400
    );
  }

  // Group requested quantities per invoice_item_id
  const reqByInvItem = new Map<string, number>();
  for (const l of input.lines) {
    if (!l.invoice_item_id) continue;
    const prev = reqByInvItem.get(l.invoice_item_id) ?? 0;
    reqByInvItem.set(l.invoice_item_id, prev + toMilliQty(l.quantity));
  }

  if (reqByInvItem.size > 0) {
    const invItemIds = Array.from(reqByInvItem.keys());
    const invItemsRes = await client.query<{
      id: string;
      description: string;
      quantity: string;
    }>(
      `SELECT id, description, quantity::numeric(12,3)::text AS quantity
       FROM accounting_invoice_items
       WHERE id = ANY($1::uuid[]) AND invoice_id = $2 AND deleted_at IS NULL`,
      [invItemIds, input.invoiceId]
    );
    if (invItemsRes.rows.length !== invItemIds.length) {
      throw new CreditNoteValidationError(
        "One or more invoice_item_id values do not belong to the linked invoice",
        400
      );
    }

    const exclClause = input.excludeCreditNoteId ? "AND cn.id <> $2" : "";
    const creditedParams: unknown[] = [invItemIds];
    if (input.excludeCreditNoteId) creditedParams.push(input.excludeCreditNoteId);

    const creditedRes = await client.query<{
      invoice_item_id: string;
      credited_qty: string;
    }>(
      `SELECT cni.invoice_item_id,
              COALESCE(SUM(cni.quantity), 0)::numeric(12,3)::text AS credited_qty
       FROM accounting_credit_note_items cni
       INNER JOIN accounting_credit_notes cn ON cn.id = cni.credit_note_id
       WHERE cni.invoice_item_id = ANY($1::uuid[])
         AND cni.deleted_at IS NULL
         AND cn.deleted_at IS NULL
         AND cn.status <> 'cancelled'
         ${exclClause}
       GROUP BY cni.invoice_item_id`,
      creditedParams
    );
    const creditedMap = new Map(
      creditedRes.rows.map((r) => [r.invoice_item_id, toMilliQty(r.credited_qty)])
    );

    for (const invItem of invItemsRes.rows) {
      const soldMilli = toMilliQty(invItem.quantity);
      const alreadyCreditedMilli = creditedMap.get(invItem.id) ?? 0;
      const requestedMilli = reqByInvItem.get(invItem.id) ?? 0;
      const availableMilli = Math.max(0, soldMilli - alreadyCreditedMilli);
      if (requestedMilli > availableMilli) {
        throw new CreditNoteValidationError(
          `Credit quantity (${fromMilliQty(requestedMilli)}) exceeds remaining creditable quantity (${fromMilliQty(availableMilli)}) for "${invItem.description}"`,
          400
        );
      }
    }
  }

  const totalExcl = input.excludeCreditNoteId ? "AND id <> $3" : "";
  const totalParams: unknown[] = [input.invoiceId, input.userId];
  if (input.excludeCreditNoteId) totalParams.push(input.excludeCreditNoteId);

  const otherTotalsRes = await client.query<{ other_total: string }>(
    `SELECT COALESCE(SUM(total), 0)::numeric(12,2)::text AS other_total
     FROM accounting_credit_notes
     WHERE invoice_id = $1
       AND user_id = $2
       AND deleted_at IS NULL
       AND status <> 'cancelled'
       ${totalExcl}`,
    totalParams
  );
  const otherTotalPaise = toPaise(otherTotalsRes.rows[0]?.other_total ?? "0");
  const invTotalPaise = toPaise(inv.total);

  if (input.newTotalPaise + otherTotalPaise > invTotalPaise) {
    const remainingPaise = Math.max(0, invTotalPaise - otherTotalPaise);
    throw new CreditNoteValidationError(
      `Credit note total (₹${fromPaise(input.newTotalPaise)}) exceeds remaining creditable amount (₹${fromPaise(remainingPaise)}) on invoice ${inv.invoice_number}`,
      400
    );
  }

  return {
    invoiceNumber: inv.invoice_number,
    placeOfSupply: inv.place_of_supply,
    isInterState: inv.is_inter_state,
  };
}

export async function syncCreditNotePostingsAndStock(
  client: PoolClient,
  input: {
    userId: string;
    creditNoteId: string;
    createdBy: string;
    extraAffectedItemIds?: Iterable<string>;
  }
): Promise<string | null> {
  const { userId, creditNoteId, createdBy } = input;

  const cnRes = await client.query<{
    id: string;
    credit_note_number: string;
    contact_id: string;
    customer_name: string;
    status: string;
    credit_note_date: string;
    discount: string;
    discount_type: "flat" | "percent";
    is_inter_state: boolean;
    deleted_at: string | null;
  }>(
    `SELECT cn.id, cn.credit_note_number, cn.contact_id,
            c.name AS customer_name, cn.status,
            cn.credit_note_date::text AS credit_note_date,
            cn.discount::text AS discount, cn.discount_type,
            cn.is_inter_state, cn.deleted_at
     FROM accounting_credit_notes cn
     INNER JOIN accounting_contacts c ON c.id = cn.contact_id
     WHERE cn.id = $1 AND cn.user_id = $2`,
    [creditNoteId, userId]
  );
  const cn = cnRes.rows[0];
  if (!cn) return null;

  const isActive = !cn.deleted_at && (cn.status === "open" || cn.status === "closed");

  let postedEntryId: string | null = null;
  if (isActive) {
    const itemsRes = await client.query<{
      item_id: string | null;
      description: string;
      quantity: string;
      unit_price: string;
      gst_rate: string;
      hsn_code: string | null;
    }>(
      `SELECT item_id, description,
              quantity::numeric(12,3)::text AS quantity,
              unit_price::numeric(12,2)::text AS unit_price,
              gst_rate::numeric(5,2)::text AS gst_rate,
              hsn_code
       FROM accounting_credit_note_items
       WHERE credit_note_id = $1 AND deleted_at IS NULL
       ORDER BY created_at ASC`,
      [creditNoteId]
    );
    const computed = computeInvoicePaise({
      items: itemsRes.rows.map((l) => ({
        item_id: l.item_id,
        description: l.description,
        quantity: Number(l.quantity),
        unit_price: Number(l.unit_price),
        gst_rate: Number(l.gst_rate),
        hsn_code: l.hsn_code,
      })),
      discount: Number(cn.discount),
      discount_type: cn.discount_type,
      is_inter_state: cn.is_inter_state,
    });

    const posting = buildCreditNotePosting({
      creditNoteNumber: cn.credit_note_number,
      creditNoteDate: cn.credit_note_date,
      contactId: cn.contact_id,
      customerName: cn.customer_name,
      computed,
      createdBy,
    });
    postedEntryId = await repostSource(client, {
      userId,
      sourceType: "credit_note",
      sourceId: creditNoteId,
      reversalDate: cn.credit_note_date,
      newPosting: posting,
    });
  } else {
    await repostSource(client, {
      userId,
      sourceType: "credit_note",
      sourceId: creditNoteId,
      reversalDate: cn.credit_note_date,
      newPosting: null,
    });
  }

  await client.query(
    `UPDATE accounting_credit_notes
     SET posted_entry_id = $1, updated_at = NOW()
     WHERE id = $2 AND user_id = $3`,
    [postedEntryId, creditNoteId, userId]
  );

  const affectedItems = new Set<string>(input.extraAffectedItemIds ?? []);
  const totalReturnValuePaise = await applyCreditNoteStock(client, {
    userId,
    creditNoteId,
    affectedItemsOut: affectedItems,
  });

  await repostSource(client, {
    userId,
    sourceType: "stock_return",
    sourceId: creditNoteId,
    reversalDate: cn.credit_note_date,
    newPosting:
      isActive && totalReturnValuePaise > 0
        ? {
            entryDate: cn.credit_note_date,
            voucherType: "journal",
            narration: `Stock returned: Credit note ${cn.credit_note_number}`,
            createdBy,
            lines: [
              { systemKey: SYSTEM_KEYS.INVENTORY, debitPaise: totalReturnValuePaise },
              { systemKey: SYSTEM_KEYS.COGS, creditPaise: totalReturnValuePaise },
            ],
          }
        : null,
  });

  await recostItems(client, {
    userId,
    itemIds: affectedItems,
    createdBy,
  });

  return postedEntryId;
}
