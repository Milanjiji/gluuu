import type { PoolClient } from "pg";
import { serializeInvoice, serializeInvoiceItem } from "@/lib/accounting/helpers";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { mapEstimateToCreateInvoiceInput } from "@/lib/accounting/estimates";
import { fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { buildInvoicePosting, postEntry } from "@/lib/accounting/postings";
import { applyInvoiceStock, type StockWarning } from "@/lib/accounting/stock";
import { recostItems } from "@/lib/accounting/valuation";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import { repostSource } from "@/lib/accounting/postings";
import { syncSalesOrderAutoReopenInTx } from "@/lib/accounting/orders";

export interface CreateInvoiceTxInput {
  contact_id: string;
  status: "draft" | "sent";
  issue_date?: string;
  due_date?: string | null;
  discount: number;
  discount_type: "flat" | "percent";
  is_inter_state: boolean;
  place_of_supply?: string | null;
  notes?: string | null;
  terms?: string | null;
  items: Array<{
    item_id?: string | null;
    sales_order_item_id?: string | null;
    description: string;
    quantity: number;
    unit_price: number;
    gst_rate: number;
    hsn_code?: string | null;
  }>;
}

export type CreateInvoiceTxResult =
  | {
      invoice: ReturnType<typeof serializeInvoice> & { id: string };
      items: Record<string, unknown>[];
      warnings: StockWarning[];
    }
  | { error: string; status: 400 | 404 };

export async function createInvoiceInTx(
  client: PoolClient,
  params: {
    userId: string;
    data: CreateInvoiceTxInput;
    estimateId?: string | null;
    salesOrderId?: string | null;
    recurringProfileId?: string | null;
    source?: "web" | "pos" | "store" | "recurring" | "api";
    posSessionId?: string | null;
    idempotencyKey?: string | null;
    customerGstinSnapshotOverride?: string | null;
    afterWriteHook?: (client: PoolClient, invoiceId: string) => Promise<void>;
    audit?: AuditContext | null;
  }
): Promise<CreateInvoiceTxResult> {
  const {
    userId,
    data: d,
    estimateId = null,
    salesOrderId = null,
    recurringProfileId = null,
    source = recurringProfileId ? "recurring" : "web",
    posSessionId = null,
    idempotencyKey = null,
    customerGstinSnapshotOverride,
    afterWriteHook,
    audit = null,
  } = params;

  const computed = computeInvoicePaise({
    items: d.items,
    discount: d.discount,
    discount_type: d.discount_type,
    is_inter_state: d.is_inter_state,
  });

  const contactRes = await client.query<{
    id: string;
    name: string;
    gstin: string | null;
    is_active: boolean;
  }>(
    `SELECT id, name, gstin, is_active FROM accounting_contacts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [d.contact_id, userId]
  );
  const contact = contactRes.rows[0];
  if (!contact) {
    return { error: "Contact not found", status: 404 };
  }
  if (!contact.is_active) {
    return { error: "Selected customer is inactive", status: 400 };
  }

  const itemIds = Array.from(
    new Set(computed.items.map((i) => i.item_id).filter(Boolean) as string[])
  );
  const itemHsnMap = new Map<string, string | null>();
  if (itemIds.length > 0) {
    const itemsRes = await client.query<{
      id: string;
      hsn_code: string | null;
      is_active: boolean;
    }>(
      `SELECT id, hsn_code, is_active FROM accounting_items
       WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
      [itemIds, userId]
    );
    if (itemsRes.rows.length !== itemIds.length) {
      return { error: "One or more referenced items not found", status: 400 };
    }
    for (const r of itemsRes.rows) {
      if (!r.is_active) {
        return { error: "One or more referenced items are inactive", status: 400 };
      }
      itemHsnMap.set(r.id, r.hsn_code);
    }
  }

  await client.query(
    `INSERT INTO accounting_settings (user_id)
     VALUES ($1)
     ON CONFLICT (user_id) DO NOTHING`,
    [userId]
  );

  const settingsRes = await client.query<{
    invoice_prefix: string;
    invoice_next_number: number;
    business_state: string | null;
  }>(
    `SELECT invoice_prefix, invoice_next_number, business_state
     FROM accounting_settings
     WHERE user_id = $1
     FOR UPDATE`,
    [userId]
  );

  const settings = settingsRes.rows[0];
  const invoiceNumber = `${settings.invoice_prefix}${settings.invoice_next_number}`;
  const now = new Date();
  const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
  const issueDate = d.issue_date || localToday;
  const placeOfSupply = d.place_of_supply ?? settings.business_state ?? null;
  const gstinSnapshot =
    customerGstinSnapshotOverride !== undefined
      ? customerGstinSnapshotOverride
      : (contact.gstin ?? null);

  await client.query(
    `UPDATE accounting_settings
     SET invoice_next_number = invoice_next_number + 1, updated_at = NOW()
     WHERE user_id = $1`,
    [userId]
  );

  const invRes = await client.query<{ id: string; [key: string]: unknown }>(
    `INSERT INTO accounting_invoices (
       user_id, contact_id, invoice_number, status, issue_date, due_date,
       subtotal, discount, discount_type, tax_total, total, amount_paid,
       is_inter_state, place_of_supply, customer_gstin_snapshot, notes, terms,
       estimate_id, recurring_profile_id, sales_order_id,
       source, pos_session_id, idempotency_key
     )
     VALUES (
       $1, $2, $3, $4, $5::date, $6::date,
       $7, $8, $9, $10, $11, 0,
       $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22
     )
     RETURNING *`,
    [
      userId,
      d.contact_id,
      invoiceNumber,
      d.status,
      issueDate,
      d.due_date ?? null,
      computed.subtotal,
      computed.discount,
      d.discount_type,
      computed.tax_total,
      computed.total,
      d.is_inter_state,
      placeOfSupply,
      gstinSnapshot,
      d.notes ?? null,
      d.terms ?? null,
      estimateId,
      recurringProfileId,
      salesOrderId,
      source,
      posSessionId,
      idempotencyKey,
    ]
  );

  const invoice = invRes.rows[0];
  const insertedItems: Record<string, unknown>[] = [];

  for (let i = 0; i < computed.items.length; i += 1) {
    const line = computed.items[i];
    const salesOrderItemId = d.items[i]?.sales_order_item_id ?? null;
    const hsn =
      line.hsn_code ?? (line.item_id ? itemHsnMap.get(line.item_id) ?? null : null);
    const lineRes = await client.query(
      `INSERT INTO accounting_invoice_items (
         invoice_id, item_id, description, quantity, unit_price,
         gst_rate, line_total, tax_amount,
         taxable_value, cgst_amount, sgst_amount, igst_amount, hsn_code,
         sales_order_item_id
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [
        invoice.id,
        line.item_id,
        line.description,
        line.quantity,
        line.unit_price,
        line.gst_rate,
        line.line_total,
        line.tax_amount,
        line.taxable_value,
        line.cgst_amount,
        line.sgst_amount,
        line.igst_amount,
        hsn,
        salesOrderItemId,
      ]
    );
    insertedItems.push(serializeInvoiceItem(lineRes.rows[0]));
  }

  if (d.status !== "draft") {
    const posting = buildInvoicePosting({
      invoiceNumber,
      issueDate,
      contactId: d.contact_id,
      customerName: contact.name,
      computed,
      createdBy: audit ? audit.actorUserId : userId,
    });
    if (posting) {
      const entryId = await postEntry(client, {
        ...posting,
        userId,
        sourceType: "invoice",
        sourceId: invoice.id,
      });
      await client.query(
        `UPDATE accounting_invoices SET posted_entry_id = $1 WHERE id = $2`,
        [entryId, invoice.id]
      );
      invoice.posted_entry_id = entryId;
    }
  }

  const affectedItems = new Set<string>();
  const warnings = await applyInvoiceStock(client, {
    userId,
    invoiceId: invoice.id,
    affectedItemsOut: affectedItems,
  });
  await recostItems(client, { userId, itemIds: affectedItems, createdBy: audit ? audit.actorUserId : userId });

  const ledgerEntryIds: string[] = [];
  if ((invoice as { posted_entry_id?: string }).posted_entry_id) ledgerEntryIds.push((invoice as { posted_entry_id?: string }).posted_entry_id as string);
  await recordAudit(client, {
    userId, actor: audit, source: audit?.source ?? (recurringProfileId ? "recurring" : undefined),
    action: "invoice.create", entityType: "invoice", entityId: invoice.id, entityLabel: invoiceNumber,
    summary: `Invoice ${invoiceNumber} created for ${contact.name}`,
    after: { ...invoice, lines: insertedItems },
    related: { ledger_entry_ids: ledgerEntryIds, contact_id: d.contact_id, ...(recurringProfileId ? { recurring_profile_id: recurringProfileId } : {}), ...(estimateId ? { estimate_id: estimateId } : {}), ...(salesOrderId ? { sales_order_id: salesOrderId } : {}) },
  });

  if (afterWriteHook) {
    await afterWriteHook(client, invoice.id);
  }

  return {
    invoice: { ...serializeInvoice(invoice), id: invoice.id },
    items: insertedItems,
    warnings,
  };
}

/**
 * When a linked invoice is deleted or cancelled, revert any converted estimate
 * back to 'accepted' and clear converted_invoice_id so it becomes editable again.
 */
export async function revertLinkedEstimateOnInvoiceCancelOrDelete(
  client: PoolClient,
  params: { userId: string; invoiceId: string }
): Promise<void> {
  await client.query(
    `UPDATE accounting_estimates
     SET status = 'accepted',
         converted_invoice_id = NULL,
         updated_at = NOW()
     WHERE converted_invoice_id = $1
       AND user_id = $2
       AND status = 'invoiced'
       AND deleted_at IS NULL`,
    [params.invoiceId, params.userId]
  );
}

export async function convertEstimateInTx(
  client: PoolClient,
  params: {
    userId: string;
    estimateId: string;
    options?: {
      issue_date?: string;
      due_date?: string | null;
      status?: "draft" | "sent";
    };
    afterWriteHook?: (client: PoolClient, invoiceId: string) => Promise<void>;
    audit?: AuditContext | null;
  }
): Promise<
  | {
      invoice: ReturnType<typeof serializeInvoice> & { id: string };
      items: Record<string, unknown>[];
      warnings: StockWarning[];
    }
  | { error: string; status: 400 | 404 }
> {
  const { userId, estimateId, options = {}, afterWriteHook, audit = null } = params;

  const estRes = await client.query<{
    id: string;
    contact_id: string;
    status: string;
    discount: string | number;
    discount_type: "flat" | "percent";
    is_inter_state: boolean;
    place_of_supply: string | null;
    customer_gstin_snapshot: string | null;
    notes: string | null;
    terms: string | null;
  }>(
    `SELECT id, contact_id, status, discount, discount_type, is_inter_state,
            place_of_supply, customer_gstin_snapshot, notes, terms
     FROM accounting_estimates
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [estimateId, userId]
  );
  const est = estRes.rows[0];
  if (!est) return { error: "Estimate not found", status: 404 };

  if (est.status === "invoiced") {
    return {
      error: "This estimate has been converted to an invoice.",
      status: 400,
    };
  }

  if (est.status !== "accepted" && est.status !== "sent") {
    return {
      error: "Only sent or accepted estimates can be converted to an invoice.",
      status: 400,
    };
  }

  const itemsRes = await client.query<{
    item_id: string | null;
    description: string;
    hsn_code: string | null;
    quantity: string | number;
    unit_price: string | number;
    gst_rate: string | number;
  }>(
    `SELECT item_id, description, hsn_code, quantity, unit_price, gst_rate
     FROM accounting_estimate_items
     WHERE estimate_id = $1 AND deleted_at IS NULL
     ORDER BY sort_order ASC, created_at ASC`,
    [estimateId]
  );

  if (itemsRes.rows.length === 0) {
    return { error: "Estimate has no line items", status: 400 };
  }

  const invoiceInput = mapEstimateToCreateInvoiceInput(
    {
      contact_id: est.contact_id,
      discount: fromPaiseNumber(toPaise(est.discount)),
      discount_type: est.discount_type,
      is_inter_state: Boolean(est.is_inter_state),
      place_of_supply: est.place_of_supply,
      notes: est.notes,
      terms: est.terms,
    },
    itemsRes.rows.map((r) => ({
      item_id: r.item_id,
      description: r.description,
      hsn_code: r.hsn_code,
      quantity: Number(r.quantity),
      unit_price: fromPaiseNumber(toPaise(r.unit_price)),
      gst_rate: fromPaiseNumber(toPaise(r.gst_rate)),
    })),
    {
      issueDate: options.issue_date,
      dueDate: options.due_date ?? null,
      status: options.status ?? "draft",
    }
  );

  const created = await createInvoiceInTx(client, {
    userId,
    data: invoiceInput,
    estimateId,
    customerGstinSnapshotOverride: est.customer_gstin_snapshot,
    audit,
  });

  if ("error" in created) {
    return created;
  }

  await client.query(
    `UPDATE accounting_estimates
     SET status = 'invoiced',
         converted_invoice_id = $3,
         updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
    [estimateId, userId, created.invoice.id]
  );

  await recordAudit(client, {
    userId, actor: audit,
    action: "estimate.convert", entityType: "estimate", entityId: estimateId,
    entityLabel: estimateId, before: { status: est.status },
    after: { status: "invoiced", converted_invoice_id: created.invoice.id },
    summary: `Estimate converted to invoice ${created.invoice.id}`,
    related: { invoice_id: created.invoice.id },
  });

  if (afterWriteHook) {
    await afterWriteHook(client, created.invoice.id);
  }

  return created;
}

export async function cancelInvoiceInTx(
  client: PoolClient,
  params: {
    userId: string;
    invoiceId: string;
    audit?: AuditContext | null;
  }
): Promise<
  | { invoice: ReturnType<typeof serializeInvoice> & { id: string } }
  | { error: string; status: 400 | 404 }
> {
  const { userId, invoiceId, audit = null } = params;

  const invRes = await client.query<{
    id: string;
    invoice_number: string;
    status: string;
    issue_date: string;
    sales_order_id: string | null;
  }>(
    `SELECT id, invoice_number, status, issue_date::text AS issue_date, sales_order_id
     FROM accounting_invoices
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [invoiceId, userId]
  );
  const inv = invRes.rows[0];
  if (!inv) {
    return { error: "Invoice not found", status: 404 };
  }
  if (inv.status === "cancelled") {
    const cur = await client.query(
      `SELECT * FROM accounting_invoices WHERE id = $1 AND user_id = $2`,
      [invoiceId, userId]
    );
    return { invoice: { ...serializeInvoice(cur.rows[0]), id: invoiceId } };
  }
  if (inv.status === "draft") {
    return { error: "Cannot cancel a draft invoice", status: 400 };
  }

  const payCheck = await client.query<{ id: string }>(
    `SELECT id FROM accounting_payments
     WHERE invoice_id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [invoiceId, userId]
  );
  if (payCheck.rows[0]) {
    return { error: "Delete or unlink the payments first.", status: 400 };
  }

  const issueDate = inv.issue_date.slice(0, 10);
  await repostSource(client, {
    userId,
    sourceType: "invoice",
    sourceId: invoiceId,
    newPosting: null,
    reversalDate: issueDate,
  });

  const updated = await client.query(
    `UPDATE accounting_invoices
     SET status = 'cancelled', posted_entry_id = NULL, updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    [invoiceId, userId]
  );

  await revertLinkedEstimateOnInvoiceCancelOrDelete(client, {
    userId,
    invoiceId,
  });
  if (inv.sales_order_id) {
    await syncSalesOrderAutoReopenInTx(client, {
      userId,
      salesOrderId: inv.sales_order_id,
      triggerInvoiceId: invoiceId,
      audit,
    });
  }

  const affectedItems = new Set<string>();
  await applyInvoiceStock(client, {
    userId,
    invoiceId,
    affectedItemsOut: affectedItems,
  });
  await recostItems(client, {
    userId,
    itemIds: affectedItems,
    createdBy: audit?.actorUserId ?? userId,
  });

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "invoice.status_change",
    entityType: "invoice",
    entityId: invoiceId,
    entityLabel: inv.invoice_number,
    before: { status: inv.status },
    after: { status: "cancelled" },
    summary: `Invoice ${inv.invoice_number} status changed to cancelled`,
  });

  return { invoice: { ...serializeInvoice(updated.rows[0]), id: invoiceId } };
}
