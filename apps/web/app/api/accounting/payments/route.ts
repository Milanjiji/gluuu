import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  optionalTrimmedString,
  parsePagination,
  PAYMENT_METHODS,
  requireAuthUser,
  serializePayment,
  uuidSchema } from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { buildAuditContext } from "@/lib/accounting/audit";

const createPaymentSchema = z.object({
  direction: z.enum(["received", "paid"]),
  contact_id: z.string().uuid().nullable().optional(),
  invoice_id: z.string().uuid().nullable().optional(),
  bill_id: z.string().uuid().nullable().optional(),
  credit_note_id: z.string().uuid().nullable().optional(),
  vendor_credit_id: z.string().uuid().nullable().optional(),
  amount: z.union([z.number().finite().positive(), z.string().trim().min(1)]),
  payment_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "payment_date must be YYYY-MM-DD")
    .optional(),
  method: z.enum(PAYMENT_METHODS).optional().default("upi"),
  bank_account_id: z.string().uuid().nullable().optional(),
  reference: optionalTrimmedString,
  notes: optionalTrimmedString,
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const direction = url.searchParams.get("direction")?.trim() || "";
  const contactId = url.searchParams.get("contact_id")?.trim() || "";
  const search = url.searchParams.get("search")?.trim() || "";

  const conditions = ["p.user_id = $1", "p.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (direction && ["received", "paid"].includes(direction)) {
    params.push(direction);
    conditions.push(`p.direction = $${params.length}`);
  }

  if (contactId) {
    if (!uuidSchema.safeParse(contactId).success) {
      return badRequest("Invalid contact_id filter");
    }
    params.push(contactId);
    conditions.push(`p.contact_id = $${params.length}`);
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(COALESCE(p.reference, '') ILIKE $${idx} OR COALESCE(p.notes, '') ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_payments p
       LEFT JOIN accounting_contacts c ON c.id = p.contact_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT p.*, c.name AS contact_name, b.bill_number,
              cn.credit_note_number, vc.vendor_credit_number
       FROM accounting_payments p
       LEFT JOIN accounting_contacts c ON c.id = p.contact_id
       LEFT JOIN accounting_bills b ON b.id = p.bill_id
       LEFT JOIN accounting_credit_notes cn ON cn.id = p.credit_note_id
       LEFT JOIN accounting_vendor_credits vc ON vc.id = p.vendor_credit_id
       WHERE ${where}
       ORDER BY p.payment_date DESC, p.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    payments: listRes.rows.map(serializePayment),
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
  const parsed = createPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid payment data");
  }

  const d = parsed.data;

  try {
    const auditCtx = await buildAuditContext(request);
    const txResult = await withTransaction((client) =>
      createPaymentInTx(client, { userId, data: d, audit: auditCtx })
    );

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json(
      { success: true, payment: txResult.payment },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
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
