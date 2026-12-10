import type { PoolClient } from "pg";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import {
  buildVendorCreditPosting,
  repostSource,
  type VendorCreditPostingLineMeta,
} from "@/lib/accounting/postings";
import {
  applyVendorCreditStock,
  fromMilliQty,
  toMilliQty,
  type StockWarning,
} from "@/lib/accounting/stock";
import { recostItems } from "@/lib/accounting/valuation";

export class VendorCreditValidationError extends Error {
  public readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.name = "VendorCreditValidationError";
    this.status = status;
  }
}

export async function validateLinkedBillCreditLimits(
  client: PoolClient,
  input: {
    userId: string;
    billId: string;
    contactId: string;
    excludeVendorCreditId?: string;
    lines: Array<{
      bill_item_id?: string | null;
      quantity: number | string;
    }>;
    newTotalPaise: number;
  }
): Promise<{
  billNumber: string;
  internalNumber: string;
  placeOfSupply: string | null;
  isInterState: boolean;
}> {
  const billRes = await client.query<{
    id: string;
    bill_number: string;
    internal_number: string;
    contact_id: string;
    status: string;
    place_of_supply: string | null;
    is_inter_state: boolean;
    total: string;
  }>(
    `SELECT id, bill_number, internal_number, contact_id, status, place_of_supply,
            is_inter_state, total::text AS total
     FROM accounting_bills
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [input.billId, input.userId]
  );
  const bill = billRes.rows[0];
  if (!bill) {
    throw new VendorCreditValidationError("Linked bill not found", 404);
  }
  if (bill.status === "draft" || bill.status === "cancelled") {
    throw new VendorCreditValidationError(
      `Cannot create a vendor credit for a ${bill.status} bill`,
      400
    );
  }
  if (bill.contact_id !== input.contactId) {
    throw new VendorCreditValidationError(
      "Vendor credit vendor must match linked bill vendor",
      400
    );
  }

  const reqByBillItem = new Map<string, number>();
  for (const l of input.lines) {
    if (!l.bill_item_id) continue;
    const prev = reqByBillItem.get(l.bill_item_id) ?? 0;
    reqByBillItem.set(l.bill_item_id, prev + toMilliQty(l.quantity));
  }

  if (reqByBillItem.size > 0) {
    const billItemIds = Array.from(reqByBillItem.keys());
    const billItemsRes = await client.query<{
      id: string;
      description: string;
      quantity: string;
    }>(
      `SELECT id, description, quantity::numeric(12,3)::text AS quantity
       FROM accounting_bill_items
       WHERE id = ANY($1::uuid[]) AND bill_id = $2 AND deleted_at IS NULL`,
      [billItemIds, input.billId]
    );
    if (billItemsRes.rows.length !== billItemIds.length) {
      throw new VendorCreditValidationError(
        "One or more bill_item_id values do not belong to the linked bill",
        400
      );
    }

    const exclClause = input.excludeVendorCreditId ? "AND vc.id <> $2" : "";
    const creditedParams: unknown[] = [billItemIds];
    if (input.excludeVendorCreditId) {
      creditedParams.push(input.excludeVendorCreditId);
    }

    const creditedRes = await client.query<{
      bill_item_id: string;
      credited_qty: string;
    }>(
      `SELECT vci.bill_item_id,
              COALESCE(SUM(vci.quantity), 0)::numeric(12,3)::text AS credited_qty
       FROM accounting_vendor_credit_items vci
       INNER JOIN accounting_vendor_credits vc ON vc.id = vci.vendor_credit_id
       WHERE vci.bill_item_id = ANY($1::uuid[])
         AND vci.deleted_at IS NULL
         AND vc.deleted_at IS NULL
         AND vc.status <> 'cancelled'
         ${exclClause}
       GROUP BY vci.bill_item_id`,
      creditedParams
    );
    const creditedMap = new Map(
      creditedRes.rows.map((r) => [r.bill_item_id, toMilliQty(r.credited_qty)])
    );

    for (const billItem of billItemsRes.rows) {
      const boughtMilli = toMilliQty(billItem.quantity);
      const alreadyCreditedMilli = creditedMap.get(billItem.id) ?? 0;
      const requestedMilli = reqByBillItem.get(billItem.id) ?? 0;
      const availableMilli = Math.max(0, boughtMilli - alreadyCreditedMilli);
      if (requestedMilli > availableMilli) {
        throw new VendorCreditValidationError(
          `Credit quantity (${fromMilliQty(requestedMilli)}) exceeds remaining creditable quantity (${fromMilliQty(availableMilli)}) for "${billItem.description}"`,
          400
        );
      }
    }
  }

  const totalExcl = input.excludeVendorCreditId ? "AND id <> $3" : "";
  const totalParams: unknown[] = [input.billId, input.userId];
  if (input.excludeVendorCreditId) totalParams.push(input.excludeVendorCreditId);

  const otherTotalsRes = await client.query<{ other_total: string }>(
    `SELECT COALESCE(SUM(total), 0)::numeric(12,2)::text AS other_total
     FROM accounting_vendor_credits
     WHERE bill_id = $1
       AND user_id = $2
       AND deleted_at IS NULL
       AND status <> 'cancelled'
       ${totalExcl}`,
    totalParams
  );
  const otherTotalPaise = toPaise(otherTotalsRes.rows[0]?.other_total ?? "0");
  const billTotalPaise = toPaise(bill.total);

  if (input.newTotalPaise + otherTotalPaise > billTotalPaise) {
    const remainingPaise = Math.max(0, billTotalPaise - otherTotalPaise);
    throw new VendorCreditValidationError(
      `Vendor credit total (₹${fromPaise(input.newTotalPaise)}) exceeds remaining creditable amount (₹${fromPaise(remainingPaise)}) on bill ${bill.bill_number}`,
      400
    );
  }

  return {
    billNumber: bill.bill_number,
    internalNumber: bill.internal_number,
    placeOfSupply: bill.place_of_supply,
    isInterState: bill.is_inter_state,
  };
}

export async function syncVendorCreditPostingsAndStock(
  client: PoolClient,
  input: {
    userId: string;
    vendorCreditId: string;
    createdBy: string;
    extraAffectedItemIds?: Iterable<string>;
  }
): Promise<{ postedEntryId: string | null; warnings: StockWarning[] }> {
  const { userId, vendorCreditId, createdBy } = input;

  const vcRes = await client.query<{
    id: string;
    vendor_credit_number: string;
    contact_id: string;
    vendor_name: string;
    status: string;
    vendor_credit_date: string;
    discount: string;
    discount_type: "flat" | "percent";
    is_inter_state: boolean;
    deleted_at: string | null;
  }>(
    `SELECT vc.id, vc.vendor_credit_number, vc.contact_id,
            c.name AS vendor_name, vc.status,
            vc.vendor_credit_date::text AS vendor_credit_date,
            vc.discount::text AS discount, vc.discount_type,
            vc.is_inter_state, vc.deleted_at
     FROM accounting_vendor_credits vc
     INNER JOIN accounting_contacts c ON c.id = vc.contact_id
     WHERE vc.id = $1 AND vc.user_id = $2`,
    [vendorCreditId, userId]
  );
  const vc = vcRes.rows[0];
  if (!vc) return { postedEntryId: null, warnings: [] };

  const isActive =
    !vc.deleted_at && (vc.status === "open" || vc.status === "closed");

  let postedEntryId: string | null = null;
  if (isActive) {
    const itemsRes = await client.query<{
      item_id: string | null;
      expense_account_id: string | null;
      description: string;
      quantity: string;
      unit_price: string;
      gst_rate: string;
      hsn_code: string | null;
      itc_eligible: boolean;
      return_to_stock: boolean;
      track_stock: boolean | null;
    }>(
      `SELECT l.item_id, l.expense_account_id, l.description,
              l.quantity::numeric(12,3)::text AS quantity,
              l.unit_price::numeric(12,2)::text AS unit_price,
              l.gst_rate::numeric(5,2)::text AS gst_rate,
              l.hsn_code, l.itc_eligible, l.return_to_stock,
              i.track_stock
       FROM accounting_vendor_credit_items l
       LEFT JOIN accounting_items i ON i.id = l.item_id AND i.user_id = $2
       WHERE l.vendor_credit_id = $1 AND l.deleted_at IS NULL
       ORDER BY l.created_at ASC`,
      [vendorCreditId, userId]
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
      discount: Number(vc.discount),
      discount_type: vc.discount_type,
      is_inter_state: vc.is_inter_state,
    });

    const lineMeta: VendorCreditPostingLineMeta[] = itemsRes.rows.map((l) => ({
      trackStock: Boolean(l.item_id && l.track_stock),
      returnToStock: Boolean(l.return_to_stock),
      expenseAccountId: l.expense_account_id,
      itcEligible: Boolean(l.itc_eligible),
    }));

    const posting = buildVendorCreditPosting({
      vendorCreditNumber: vc.vendor_credit_number,
      vendorCreditDate: vc.vendor_credit_date,
      contactId: vc.contact_id,
      vendorName: vc.vendor_name,
      computed,
      lineMeta,
      createdBy,
    });
    postedEntryId = await repostSource(client, {
      userId,
      sourceType: "vendor_credit",
      sourceId: vendorCreditId,
      reversalDate: vc.vendor_credit_date,
      newPosting: posting,
    });
  } else {
    await repostSource(client, {
      userId,
      sourceType: "vendor_credit",
      sourceId: vendorCreditId,
      reversalDate: vc.vendor_credit_date,
      newPosting: null,
    });
  }

  await client.query(
    `UPDATE accounting_vendor_credits
     SET posted_entry_id = $1, updated_at = NOW()
     WHERE id = $2 AND user_id = $3`,
    [postedEntryId, vendorCreditId, userId]
  );

  const affectedItems = new Set<string>(input.extraAffectedItemIds ?? []);
  const warnings = await applyVendorCreditStock(client, {
    userId,
    vendorCreditId,
    affectedItemsOut: affectedItems,
  });

  await recostItems(client, {
    userId,
    itemIds: affectedItems,
    createdBy,
  });

  return { postedEntryId, warnings };
}
