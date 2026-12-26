import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const updateLimitSchema = z.object({
  customerId: uuidSchema,
  creditLimit: z.number().min(0).max(10000000).nullable(),
});

const settleKhataSchema = z.object({
  customerId: uuidSchema,
  method: z.enum(["cash", "upi", "bank_transfer"]).default("cash"),
  amount: z.number().positive().max(10000000).optional(),
  note: z.string().trim().max(200).nullable().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query<{
    id: string;
    name: string;
    phone: string | null;
    khata_credit_limit: string | number | null;
    unpaid_amount: string | number;
    unpaid_bills_count: string | number;
    last_bill_date: string | null;
  }>(
    `SELECT c.id,
            c.name,
            c.phone,
            c.khata_credit_limit,
            COALESCE(SUM(GREATEST(0, i.total - i.amount_paid - i.credits_applied)), 0)::numeric AS unpaid_amount,
            COUNT(i.id)::int AS unpaid_bills_count,
            MAX(i.issue_date)::text AS last_bill_date
     FROM accounting_contacts c
     LEFT JOIN accounting_invoices i
       ON i.contact_id = c.id
      AND i.user_id = c.user_id
      AND i.deleted_at IS NULL
      AND i.status IN ('sent', 'partially_paid')
      AND (i.total - i.amount_paid - i.credits_applied) > 0
     WHERE c.user_id = $1
       AND c.deleted_at IS NULL
       AND c.is_active = true
       AND c.is_walk_in = false
       AND c.type IN ('customer', 'both')
     GROUP BY c.id, c.name, c.phone, c.khata_credit_limit
     ORDER BY unpaid_amount DESC, c.name ASC`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    customers: res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      khata_credit_limit: r.khata_credit_limit !== null ? Number(r.khata_credit_limit) : null,
      unpaid_amount: Number(r.unpaid_amount),
      unpaid_bills_count: Number(r.unpaid_bills_count),
      last_bill_date: r.last_bill_date,
    })),
  });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = updateLimitSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid credit limit");
  }

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const updated = await withTransaction(async (client) => {
    const res = await client.query<{ id: string; name: string }>(
      `UPDATE accounting_contacts
       SET khata_credit_limit = $1, updated_at = now()
       WHERE id = $2 AND user_id = $3 AND deleted_at IS NULL
       RETURNING id, name`,
      [parsed.data.creditLimit, parsed.data.customerId, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "grocery.khata_limit_update",
      entityType: "contact",
      entityId: res.rows[0].id,
      entityLabel: res.rows[0].name,
      summary: `Set Khata credit limit for ${res.rows[0].name} to ${
        parsed.data.creditLimit === null ? "unlimited" : `₹${parsed.data.creditLimit}`
      }`,
    });
    return res.rows[0];
  });

  if (!updated) return notFound("Customer");
  return NextResponse.json({ success: true });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = settleKhataSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid settlement payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const settled = await withTransaction(async (client) => {
    const invRes = await client.query<{
      id: string;
      invoice_number: string;
      due: string | number;
    }>(
      `SELECT id, invoice_number,
              GREATEST(0, total - amount_paid - credits_applied)::numeric AS due
       FROM accounting_invoices
       WHERE user_id = $1
         AND contact_id = $2
         AND deleted_at IS NULL
         AND status IN ('sent', 'partially_paid')
         AND (total - amount_paid - credits_applied) > 0
       ORDER BY issue_date ASC, created_at ASC
       FOR UPDATE`,
      [businessId, d.customerId]
    );

    if (invRes.rows.length === 0) {
      return { settledCount: 0, settledTotal: 0 };
    }

    let remaining =
      d.amount !== undefined
        ? d.amount
        : invRes.rows.reduce((sum, r) => sum + Number(r.due), 0);
    let settledCount = 0;
    let settledTotal = 0;

    for (const inv of invRes.rows) {
      if (remaining <= 0.005) break;
      const due = Number(inv.due);
      const payAmt = Number(Math.min(due, remaining).toFixed(2));
      if (payAmt <= 0) continue;

      const payRes = await createPaymentInTx(client, {
        userId: businessId,
        audit: auditCtx,
        data: {
          direction: "received",
          contact_id: d.customerId,
          invoice_id: inv.id,
          amount: payAmt,
          method: d.method,
          notes: d.note || "Kirana Monthly Khata settlement",
        },
      });
      if ("error" in payRes) {
        throw new Error(payRes.error);
      }
      remaining = Number((remaining - payAmt).toFixed(2));
      settledCount += 1;
      settledTotal = Number((settledTotal + payAmt).toFixed(2));
    }

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "grocery.khata_settle",
      entityType: "contact",
      entityId: d.customerId,
      summary: `Settled ₹${settledTotal.toFixed(2)} across ${settledCount} Khata bill(s) via ${d.method}`,
    });

    return { settledCount, settledTotal };
  });

  return NextResponse.json({ success: true, ...settled });
}
