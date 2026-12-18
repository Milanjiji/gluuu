import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  serializeInvoice,
  serializeInvoiceItem,
  uuidSchema } from "@/lib/accounting/helpers";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import {
  buildInvoicePosting,
  recalculateInvoicePaymentStatePaise,
  repostSource,
} from "@/lib/accounting/postings";
import { applyInvoiceStock } from "@/lib/accounting/stock";
import { recostItems, ValuationLockError } from "@/lib/accounting/valuation";
import { revertLinkedEstimateOnInvoiceCancelOrDelete } from "@/lib/accounting/invoices";
import { syncSalesOrderAutoReopenInTx } from "@/lib/accounting/orders";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";

const invoiceLineSchema = z.object({
  item_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1).max(500),
  quantity: z.number().finite().positive(),
  unit_price: z.number().finite().min(0),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: optionalTrimmedString,
});

const updateInvoiceSchema = z
  .object({
    contact_id: z.string().uuid().optional(),
    issue_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "issue_date must be YYYY-MM-DD")
      .optional(),
    due_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "due_date must be YYYY-MM-DD")
      .nullable()
      .optional(),
    discount: z.number().finite().min(0).optional(),
    discount_type: z.enum(["flat", "percent"]).optional(),
    is_inter_state: z.boolean().optional(),
    place_of_supply: optionalTrimmedString,
    notes: optionalTrimmedString,
    terms: optionalTrimmedString,
    items: z.array(invoiceLineSchema).min(1).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid invoice id");

  const [invRes, itemsRes, cogsRes, lastRemRes] = await Promise.all([
    query(
      `SELECT i.*, c.name AS contact_name, c.gstin AS contact_gstin,
              e.estimate_number AS estimate_number,
              so.order_number AS sales_order_number,
              rp.name AS recurring_profile_name
       FROM accounting_invoices i
       LEFT JOIN accounting_contacts c ON c.id = i.contact_id
       LEFT JOIN accounting_estimates e ON e.id = i.estimate_id AND e.deleted_at IS NULL
       LEFT JOIN accounting_sales_orders so ON so.id = i.sales_order_id AND so.deleted_at IS NULL
       LEFT JOIN accounting_recurring_profiles rp ON rp.id = i.recurring_profile_id AND rp.deleted_at IS NULL
       WHERE i.id = $1 AND i.user_id = $2 AND i.deleted_at IS NULL
       LIMIT 1`,
      [id, userId]
    ),
    query(
      `SELECT * FROM accounting_invoice_items
       WHERE invoice_id = $1 AND deleted_at IS NULL
       ORDER BY created_at ASC`,
      [id]
    ),
    query<{
      id: string;
      entry_number: string;
      entry_date: string;
      narration: string;
      total_paise: string;
    }>(
      `SELECT e.id,
              e.entry_number::text AS entry_number,
              e.entry_date::text AS entry_date,
              e.narration,
              COALESCE(SUM(l.debit_paise), 0)::bigint::text AS total_paise
       FROM accounting_ledger_entries e
       INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id
       WHERE e.user_id = $1
         AND e.source_type = 'cogs'
         AND e.source_id = $2
         AND e.reversed_by_entry_id IS NULL
       GROUP BY e.id, e.entry_number, e.entry_date, e.narration
       LIMIT 1`,
      [userId, id]
    ),
    query<{ created_at: string }>(
      `SELECT created_at::text AS created_at
       FROM accounting_reminder_logs
       WHERE user_id = $1
         AND $2::uuid = ANY(invoice_ids)
         AND status IN ('sent', 'opened')
       ORDER BY created_at DESC
       LIMIT 1`,
      [userId, id]
    ),
  ]);

  if (!invRes.rows[0]) return notFound("Invoice");

  const cogsRow = cogsRes.rows[0] ?? null;

  return NextResponse.json({
    success: true,
    invoice: {
      ...serializeInvoice(invRes.rows[0]),
      last_reminded_at: lastRemRes.rows[0]?.created_at ?? null,
    },
    items: itemsRes.rows.map(serializeInvoiceItem),
    cogs_entry: cogsRow
      ? {
          id: cogsRow.id,
          entry_number: Number(cogsRow.entry_number),
          entry_date: cogsRow.entry_date,
          narration: cogsRow.narration,
          amount_paise: Number(cogsRow.total_paise),
        }
      : null,
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid invoice id");

  const body = await request.json().catch(() => null);
  const parsed = updateInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid invoice update");
  }

  const d = parsed.data;

  try {
    const txResult = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        invoice_number: string;
        contact_id: string;
        status: string;
        issue_date: string;
        discount: string | number;
        discount_type: "flat" | "percent";
        is_inter_state: boolean;
        amount_paid: string | number;
      }>(
        `SELECT id, invoice_number, contact_id, status, issue_date::text AS issue_date,
                discount, discount_type, is_inter_state, amount_paid
         FROM accounting_invoices
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const existing = existingRes.rows[0];
      if (!existing) {
        return { error: "Invoice not found", status: 404 as const };
      }

      const effectiveContactId = d.contact_id ?? existing.contact_id;
      const contactRes = await client.query<{
        id: string;
        name: string;
        gstin: string | null;
      }>(
        `SELECT id, name, gstin FROM accounting_contacts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [effectiveContactId, userId]
      );
      const contact = contactRes.rows[0];
      if (!contact) {
        return { error: "Contact not found", status: 404 as const };
      }

      const effectiveDiscount =
        d.discount !== undefined
          ? d.discount
          : fromPaiseNumber(toPaise(existing.discount as string | number));
      const effectiveDiscountType =
        d.discount_type !== undefined ? d.discount_type : existing.discount_type;
      const effectiveIsInterState =
        d.is_inter_state !== undefined
          ? d.is_inter_state
          : Boolean(existing.is_inter_state);
      const effectiveIssueDate =
        d.issue_date ?? existing.issue_date.slice(0, 10);

      const currLinesRes = await client.query<{
        item_id: string | null;
        description: string;
        quantity: string | number;
        unit_price: string | number;
        gst_rate: string | number;
        hsn_code: string | null;
      }>(
        `SELECT item_id, description, quantity, unit_price, gst_rate, hsn_code
         FROM accounting_invoice_items
         WHERE invoice_id = $1 AND deleted_at IS NULL
         ORDER BY created_at ASC`,
        [id]
      );

      const itemsToCompute = d.items
        ? d.items
        : currLinesRes.rows.map((r) => ({
            item_id: r.item_id,
            description: r.description,
            quantity: Number(r.quantity),
            unit_price: fromPaiseNumber(toPaise(r.unit_price)),
            gst_rate: fromPaiseNumber(toPaise(r.gst_rate)),
            hsn_code: r.hsn_code,
          }));

      const computed = computeInvoicePaise({
        items: itemsToCompute,
        discount: effectiveDiscount,
        discount_type: effectiveDiscountType,
        is_inter_state: effectiveIsInterState,
      });

      const paidRes = await client.query<{ total_paid: string | number }>(
        `SELECT COALESCE(SUM(amount), 0) AS total_paid
         FROM accounting_payments
         WHERE invoice_id = $1 AND user_id = $2 AND direction = 'received' AND deleted_at IS NULL`,
        [id, userId]
      );
      const paidPaise = toPaise(paidRes.rows[0]?.total_paid ?? "0");
      if (computed.total_paise < paidPaise) {
        return {
          error: `Invoice total cannot be less than amount already paid (₹${fromPaise(paidPaise)})`,
          status: 400 as const,
        };
      }

      const sets: string[] = [];
      const params: unknown[] = [id, userId];
      const pushField = (col: string, val: unknown) => {
        params.push(val);
        sets.push(`${col} = $${params.length}`);
      };

      if (d.contact_id !== undefined) {
        pushField("contact_id", d.contact_id);
        pushField("customer_gstin_snapshot", contact.gstin ?? null);
      }
      if (d.issue_date !== undefined) pushField("issue_date", d.issue_date);
      if (d.due_date !== undefined) pushField("due_date", d.due_date);
      if (d.place_of_supply !== undefined) pushField("place_of_supply", d.place_of_supply);
      if (d.notes !== undefined) pushField("notes", d.notes);
      if (d.terms !== undefined) pushField("terms", d.terms);

      pushField("is_inter_state", effectiveIsInterState);
      pushField("subtotal", computed.subtotal);
      pushField("discount", computed.discount);
      pushField("discount_type", effectiveDiscountType);
      pushField("tax_total", computed.tax_total);
      pushField("total", computed.total);

      const itemIds = Array.from(
        new Set(computed.items.map((i) => i.item_id).filter(Boolean) as string[])
      );
      const itemHsnMap = new Map<string, string | null>();
      if (itemIds.length > 0) {
        const itemsRes = await client.query<{ id: string; hsn_code: string | null }>(
          `SELECT id, hsn_code FROM accounting_items
           WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
          [itemIds, userId]
        );
        if (itemsRes.rows.length !== itemIds.length) {
          return { error: "One or more referenced items not found", status: 400 as const };
        }
        for (const r of itemsRes.rows) {
          itemHsnMap.set(r.id, r.hsn_code);
        }
      }

      await client.query(
        `UPDATE accounting_invoice_items
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE invoice_id = $1 AND deleted_at IS NULL`,
        [id]
      );

      await revertLinkedEstimateOnInvoiceCancelOrDelete(client, {
        userId,
        invoiceId: id,
      });

      for (const line of computed.items) {
        const hsn =
          line.hsn_code ??
          (line.item_id ? itemHsnMap.get(line.item_id) ?? null : null);
        await client.query(
          `INSERT INTO accounting_invoice_items (
             invoice_id, item_id, description, quantity, unit_price,
             gst_rate, line_total, tax_amount,
             taxable_value, cgst_amount, sgst_amount, igst_amount, hsn_code
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
          [
            id,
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
          ]
        );
      }

      if (existing.status !== "draft" && existing.status !== "cancelled") {
        const posting = buildInvoicePosting({
          invoiceNumber: existing.invoice_number,
          issueDate: effectiveIssueDate,
          contactId: effectiveContactId,
          customerName: contact.name,
          computed,
          createdBy: actorId,
        });
        const newEntryId = await repostSource(client, {
          userId,
          sourceType: "invoice",
          sourceId: id,
          newPosting: posting,
          reversalDate: effectiveIssueDate,
        });
        pushField("posted_entry_id", newEntryId);
      }

      sets.push("updated_at = NOW()");

      await client.query(
        `UPDATE accounting_invoices
         SET ${sets.join(", ")}
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        params
      );

      await recalculateInvoicePaymentStatePaise(client, userId, id);

      const affectedItems = new Set<string>();
      const warnings = await applyInvoiceStock(client, {
        userId,
        invoiceId: id,
        affectedItemsOut: affectedItems,
      });
      await recostItems(client, { userId, itemIds: affectedItems, createdBy: actorId });

      const [updatedInv, updatedItems] = await Promise.all([
        client.query(
          `SELECT * FROM accounting_invoices WHERE id = $1 AND user_id = $2 LIMIT 1`,
          [id, userId]
        ),
        client.query(
          `SELECT * FROM accounting_invoice_items
           WHERE invoice_id = $1 AND deleted_at IS NULL
           ORDER BY created_at ASC`,
          [id]
        ),
      ]);

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "invoice.update", entityType: "invoice", entityId: id, entityLabel: existing.invoice_number, before: { ...existing, lines: currLinesRes.rows }, after: { ...updatedInv.rows[0], lines: updatedItems.rows }, related: { contact_id: effectiveContactId } });
      return {
        invoice: serializeInvoice(updatedInv.rows[0]),
        items: updatedItems.rows.map(serializeInvoiceItem),
        warnings,
      };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json({
      success: true,
      invoice: txResult.invoice,
      items: txResult.items,
      warnings: txResult.warnings,
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerImbalanceError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.statusCode }
      );
    }
    throw err;
  }
}

export async function DELETE(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid invoice id");

  try {
    const txResult = await withTransaction(async (client) => {
      const invRes = await client.query<{
        id: string;
        issue_date: string;
        sales_order_id: string | null;
      }>(
        `SELECT *, issue_date::text AS issue_date
         FROM accounting_invoices
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const inv = invRes.rows[0];
      if (!inv) return { status: 404 as const, error: "Invoice not found" };

      const payCheck = await client.query<{ id: string }>(
        `SELECT id FROM accounting_payments
         WHERE invoice_id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [id, userId]
      );
      if (payCheck.rows[0]) {
        return {
          status: 400 as const,
          error: "Delete or unlink the payments first.",
        };
      }

      await repostSource(client, {
        userId,
        sourceType: "invoice",
        sourceId: id,
        newPosting: null,
        reversalDate: inv.issue_date.slice(0, 10),
      });

      await client.query(
        `UPDATE accounting_invoices
         SET deleted_at = NOW(), posted_entry_id = NULL, updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        [id, userId]
      );

      await client.query(
        `UPDATE accounting_invoice_items
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE invoice_id = $1 AND deleted_at IS NULL`,
        [id]
      );

      await revertLinkedEstimateOnInvoiceCancelOrDelete(client, {
        userId,
        invoiceId: id,
      });

      const auditCtx = await buildAuditContext(request);
      if (inv.sales_order_id) {
        await syncSalesOrderAutoReopenInTx(client, {
          userId,
          salesOrderId: inv.sales_order_id,
          triggerInvoiceId: id,
          audit: auditCtx,
        });
      }

      const affectedItems = new Set<string>();
      await applyInvoiceStock(client, {
        userId,
        invoiceId: id,
        affectedItemsOut: affectedItems,
      });
      await recostItems(client, { userId, itemIds: affectedItems, createdBy: actorId });
      await recordAudit(client, { userId, actor: auditCtx, action: "invoice.delete", entityType: "invoice", entityId: id, entityLabel: id, before: { ...inv }, summary: `Invoice ${id} deleted` });
      return { ok: true as const };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.statusCode }
      );
    }
    throw err;
  }
}
