import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createVoucherSchema = z.object({
  code: z.string().trim().min(3).max(40),
  amount: z.number().positive().max(1000000),
  recipientName: z.string().trim().max(120).nullable().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT * FROM accounting_bookstore_vouchers
     WHERE user_id = $1
     ORDER BY is_active DESC, created_at DESC
     LIMIT 100`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    vouchers: res.rows.map((r) => ({
      ...r,
      initial_amount: Number(r.initial_amount),
      remaining_balance: Number(r.remaining_balance),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createVoucherSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid voucher payload");
  }

  const d = parsed.data;
  const cleanCode = d.code.trim().toUpperCase();
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const voucher = await withTransaction(async (client) => {
      const ins = await client.query(
        `INSERT INTO accounting_bookstore_vouchers
           (user_id, code, initial_amount, remaining_balance, recipient_name)
         VALUES ($1, $2, $3, $3, $4)
         RETURNING *`,
        [businessId, cleanCode, d.amount, d.recipientName || null]
      );

      await recordAudit(client, {
        userId: businessId,
        actor: auditCtx,
        action: "bookstore.voucher_create",
        entityType: "gift_voucher",
        entityId: ins.rows[0].id,
        entityLabel: cleanCode,
        summary: `Issued gift voucher ${cleanCode} (₹${d.amount})`,
      });

      return {
        ...ins.rows[0],
        initial_amount: Number(ins.rows[0].initial_amount),
        remaining_balance: Number(ins.rows[0].remaining_balance),
      };
    });

    return NextResponse.json({ success: true, voucher }, { status: 201 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("idx_bookstore_vouchers_code") || msg.includes("duplicate key")) {
      return NextResponse.json(
        { success: false, error: `Voucher code "${cleanCode}" already exists.` },
        { status: 409 }
      );
    }
    throw err;
  }
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const id = url.searchParams.get("id") || "";
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid voucher id");

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const deleted = await withTransaction(async (client) => {
    const res = await client.query(
      `DELETE FROM accounting_bookstore_vouchers WHERE id = $1 AND user_id = $2 RETURNING id, code`,
      [id, businessId]
    );
    if (!res.rows[0]) return null;

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "bookstore.voucher_delete",
      entityType: "gift_voucher",
      entityId: id,
      entityLabel: res.rows[0].code,
      summary: `Deleted gift voucher ${res.rows[0].code}`,
    });
    return res.rows[0];
  });

  if (!deleted) return notFound("Voucher");
  return NextResponse.json({ success: true });
}
