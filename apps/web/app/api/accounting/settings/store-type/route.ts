import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const storeTypeSchema = z.object({
  storeType: z.enum([
    "general",
    "apparel",
    "grocery",
    "electronics",
    "hardware",
    "jewellery",
    "bookstore",
    "restaurant",
    "bakery",
    "catering",
    "hotel",
    "pharmacy",
    "clinic",
    "services",
    "garage",
    "realestate",
    "wholesale",
    "exim",
    "logistics",
    "manufacturing",
    "education",
  ]),
});

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return badRequest("Invalid JSON payload");
  }

  const parsed = storeTypeSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid store type");
  }

  const { businessId } = authResult;
  const auditCtx = await buildAuditContext(request, "web", authResult);
  const { storeType } = parsed.data;

  await withTransaction(async (client) => {
    const existing = await client.query<{ business_sector: string | null }>(
      `SELECT business_sector FROM accounting_settings WHERE user_id = $1 LIMIT 1`,
      [businessId]
    );
    const prevSector = existing.rows[0]?.business_sector ?? "general";

    if (existing.rows.length > 0) {
      await client.query(
        `UPDATE accounting_settings
         SET business_sector = $1,
             updated_at = NOW()
         WHERE user_id = $2`,
        [storeType, businessId]
      );
    } else {
      await client.query(
        `INSERT INTO accounting_settings (user_id, business_sector)
         VALUES ($1, $2)`,
        [businessId, storeType]
      );
    }

    await recordAudit(client, {
      userId: businessId,
      actor: auditCtx,
      action: "settings.store_type_update",
      entityType: "settings",
      entityId: businessId,
      summary: `Switched store type to ${storeType}`,
      before: { business_sector: prevSector },
      after: { business_sector: storeType },
    });
  });

  return NextResponse.json({ success: true, storeType });
}
