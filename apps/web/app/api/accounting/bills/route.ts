import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import {
  badRequest,
  BILL_STATUSES,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  serializeBill,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { isAfterTomorrow } from "@/lib/accounting/postings";
import { localTodayIso } from "@/lib/accounting/stock";
import { ValuationLockError } from "@/lib/accounting/valuation";
import { createBillInTx } from "@/lib/accounting/bills";
import {
  syncPurchaseOrderAutoCloseInTx,
  validateBillAgainstPurchaseOrderInTx,
} from "@/lib/accounting/orders";
import { buildAuditContext, recordBlockedAttempt } from "@/lib/accounting/audit";

const billLineSchema = z.object({
  item_id: z.string().uuid().nullable().optional(),
  expense_account_id: z.string().uuid().nullable().optional(),
  purchase_order_item_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1, "Line description is required").max(500),
  quantity: z.number().finite().positive("Quantity must be greater than 0"),
  unit_price: z.number().finite().min(0, "Unit price cannot be negative"),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: optionalTrimmedString,
  itc_eligible: z.boolean().optional().default(true),
});

const createBillSchema = z.object({
  contact_id: z.string().uuid("Valid vendor contact_id is required"),
  bill_number: z.string().trim().min(1, "Vendor bill number is required").max(100),
  status: z.enum(["draft", "open"]).optional().default("draft"),
  bill_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "bill_date must be YYYY-MM-DD")
    .optional(),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "due_date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  discount: z.number().finite().min(0).optional().default(0),
  discount_type: z.enum(["flat", "percent"]).optional().default("flat"),
  is_inter_state: z.boolean().optional(),
  place_of_supply: optionalTrimmedString,
  notes: optionalTrimmedString,
  purchase_order_id: z.string().uuid().nullable().optional(),
  items: z.array(billLineSchema).min(1, "Bill must have at least one line item"),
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
  const contactId =
    url.searchParams.get("contactId")?.trim() ||
    url.searchParams.get("contact_id")?.trim() ||
    "";
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const q = url.searchParams.get("q")?.trim() || "";

  const conditions = ["b.user_id = $1", "b.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (status && status !== "all") {
    if (status === "overdue") {
      const today = localTodayIso();
      params.push(today);
      conditions.push(
        `b.status IN ('open', 'partially_paid') AND b.due_date IS NOT NULL AND b.due_date < $${params.length}::date`
      );
    } else if ((BILL_STATUSES as readonly string[]).includes(status)) {
      params.push(status);
      conditions.push(`b.status = $${params.length}`);
    } else {
      return badRequest("Invalid status filter");
    }
  }

  if (contactId) {
    if (!uuidSchema.safeParse(contactId).success) {
      return badRequest("Invalid contactId filter");
    }
    params.push(contactId);
    conditions.push(`b.contact_id = $${params.length}`);
  }

  if (from) {
    params.push(from);
    conditions.push(`b.bill_date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`b.bill_date <= $${params.length}::date`);
  }
  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conditions.push(
      `(b.bill_number ILIKE $${idx} OR b.internal_number ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_bills b
       LEFT JOIN accounting_contacts c ON c.id = b.contact_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT b.*, c.name AS contact_name, c.gstin AS contact_gstin
       FROM accounting_bills b
       LEFT JOIN accounting_contacts c ON c.id = b.contact_id
       WHERE ${where}
       ORDER BY b.bill_date DESC, b.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    bills: listRes.rows.map(serializeBill),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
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
  const parsed = createBillSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid bill data");
  }

  const d = parsed.data;
  const billDate = d.bill_date || localTodayIso();
  if (isAfterTomorrow(billDate)) {
    return badRequest("Bill date cannot be in the future (after tomorrow)");
  }

  try {
    const auditCtx = await buildAuditContext(request);
    const txResult = await withTransaction(async (client) => {
      if (d.purchase_order_id) {
        const val = await validateBillAgainstPurchaseOrderInTx(client, {
          userId,
          purchaseOrderId: d.purchase_order_id,
          lines: d.items,
        });
        if (!val.ok) return { error: val.error, status: val.status };
      }
      const res = await createBillInTx(client, {
        userId,
        data: d,
        purchaseOrderId: d.purchase_order_id ?? null,
        audit: auditCtx,
      });
      if (!("error" in res) && d.purchase_order_id) {
        await syncPurchaseOrderAutoCloseInTx(client, {
          userId,
          purchaseOrderId: d.purchase_order_id,
          triggerBillId: res.bill.id,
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
        bill: txResult.bill,
        items: txResult.items,
        warnings: [],
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'bill', entityLabel: null, reason: 'Blocked save in locked period (bill)' });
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
