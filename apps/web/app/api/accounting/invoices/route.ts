import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  INVOICE_STATUSES,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  serializeInvoice,
  uuidSchema } from "@/lib/accounting/helpers";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import {
  syncSalesOrderAutoCloseInTx,
  validateInvoiceAgainstSalesOrderInTx,
} from "@/lib/accounting/orders";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { ValuationLockError } from "@/lib/accounting/valuation";
import { buildAuditContext } from "@/lib/accounting/audit";

const invoiceLineSchema = z.object({
  item_id: z.string().uuid().nullable().optional(),
  sales_order_item_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1, "Item description is required").max(500),
  quantity: z.number().finite().positive("Quantity must be greater than 0"),
  unit_price: z.number().finite().min(0, "Unit price cannot be negative"),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: optionalTrimmedString,
});

const createInvoiceSchema = z.object({
  contact_id: z.string().uuid("Valid contact_id is required"),
  status: z.enum(["draft", "sent"]).optional().default("draft"),
  issue_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "issue_date must be YYYY-MM-DD")
    .optional(),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "due_date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  discount: z.number().finite().min(0).optional().default(0),
  discount_type: z.enum(["flat", "percent"]).optional().default("flat"),
  is_inter_state: z.boolean().optional().default(false),
  place_of_supply: optionalTrimmedString,
  notes: optionalTrimmedString,
  terms: optionalTrimmedString,
  sales_order_id: z.string().uuid().nullable().optional(),
  items: z
    .array(invoiceLineSchema)
    .min(1, "Invoice must have at least one line item"),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const status = url.searchParams.get("status")?.trim() || "";
  const contactId = url.searchParams.get("contact_id")?.trim() || "";
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const search = url.searchParams.get("search")?.trim() || "";

  const conditions = ["i.user_id = $1", "i.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (status && (INVOICE_STATUSES as readonly string[]).includes(status)) {
    params.push(status);
    conditions.push(`i.status = $${params.length}`);
  }

  if (contactId) {
    if (!uuidSchema.safeParse(contactId).success) {
      return badRequest("Invalid contact_id filter");
    }
    params.push(contactId);
    conditions.push(`i.contact_id = $${params.length}`);
  }

  if (from) {
    params.push(from);
    conditions.push(`i.issue_date >= $${params.length}::date`);
  }

  if (to) {
    params.push(to);
    conditions.push(`i.issue_date <= $${params.length}::date`);
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(i.invoice_number ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_invoices i
       LEFT JOIN accounting_contacts c ON c.id = i.contact_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT i.*, c.name AS contact_name
       FROM accounting_invoices i
       LEFT JOIN accounting_contacts c ON c.id = i.contact_id
       WHERE ${where}
       ORDER BY i.issue_date DESC, i.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    invoices: listRes.rows.map(serializeInvoice),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid invoice data");
  }

  const d = parsed.data;

  try {
    const auditCtx = await buildAuditContext(request);
    const txResult = await withTransaction(async (client) => {
      if (d.sales_order_id) {
        const val = await validateInvoiceAgainstSalesOrderInTx(client, {
          userId,
          salesOrderId: d.sales_order_id,
          lines: d.items,
        });
        if (!val.ok) return { error: val.error, status: val.status };
      }
      const res = await createInvoiceInTx(client, {
        userId,
        data: d,
        salesOrderId: d.sales_order_id ?? null,
        audit: auditCtx,
      });
      if (!("error" in res) && d.sales_order_id) {
        await syncSalesOrderAutoCloseInTx(client, {
          userId,
          salesOrderId: d.sales_order_id,
          triggerInvoiceId: res.invoice.id,
          audit: auditCtx,
        });
      }
      return res;
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json(
      {
        success: true,
        invoice: txResult.invoice,
        items: txResult.items,
        warnings: txResult.warnings,
      },
      { status: 201 }
    );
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
