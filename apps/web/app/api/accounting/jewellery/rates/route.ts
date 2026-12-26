import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const ratesSchema = z.object({
  gold24k: z.number().min(0).max(1000000).nullable().optional(),
  gold22k: z.number().min(0).max(1000000).nullable().optional(),
  gold18k: z.number().min(0).max(1000000).nullable().optional(),
  silverGram: z.number().min(0).max(1000000).nullable().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query<{
    gold_rate_24k: string | number | null;
    gold_rate_22k: string | number | null;
    gold_rate_18k: string | number | null;
    silver_rate_gram: string | number | null;
  }>(
    `SELECT gold_rate_24k, gold_rate_22k, gold_rate_18k, silver_rate_gram
     FROM accounting_settings
     WHERE user_id = $1
     LIMIT 1`,
    [authResult.businessId]
  );
  const r = res.rows[0];
  return NextResponse.json({
    success: true,
    rates: {
      gold24k: r?.gold_rate_24k !== null && r?.gold_rate_24k !== undefined ? Number(r.gold_rate_24k) : null,
      gold22k: r?.gold_rate_22k !== null && r?.gold_rate_22k !== undefined ? Number(r.gold_rate_22k) : null,
      gold18k: r?.gold_rate_18k !== null && r?.gold_rate_18k !== undefined ? Number(r.gold_rate_18k) : null,
      silverGram: r?.silver_rate_gram !== null && r?.silver_rate_gram !== undefined ? Number(r.silver_rate_gram) : null,
    },
  });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = ratesSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest("Invalid metal rates payload");
  }

  const d = parsed.data;
  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO accounting_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [businessId]
    );
    await client.query(
      `UPDATE accounting_settings
       SET gold_rate_24k = $1,
           gold_rate_22k = $2,
           gold_rate_18k = $3,
           silver_rate_gram = $4,
           updated_at = now()
       WHERE user_id = $5`,
      [
        d.gold24k ?? null,
        d.gold22k ?? null,
        d.gold18k ?? null,
        d.silverGram ?? null,
        businessId,
      ]
    );

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "jewellery.rates_update",
      entityType: "settings",
      entityId: businessId,
      summary: `Updated metal rates (24K: ${d.gold24k ?? "—"}, 22K: ${d.gold22k ?? "—"}, 18K: ${d.gold18k ?? "—"}, Silver: ${d.silverGram ?? "—"})`,
    });
  });

  return NextResponse.json({ success: true });
}
