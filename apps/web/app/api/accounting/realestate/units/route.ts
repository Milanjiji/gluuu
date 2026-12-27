import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createUnitSchema = z.object({
  unitCode: z.string().trim().min(1, "Unit code is required").max(40),
  propertyName: z.string().trim().min(1, "Property / Building name is required").max(160),
  unitType: z.enum(["Commercial", "Residential", "Warehouse", "Co-Working"]).default("Commercial"),
  monthlyRent: z.number().min(0).max(100000000),
  maintenanceCharge: z.number().min(0).max(10000000).default(0),
  securityDeposit: z.number().min(0).max(100000000).default(0),
  gstRate: z.number().min(0).max(28).default(18),
});

const patchUnitSchema = z.object({
  id: uuidSchema,
  monthlyRent: z.number().min(0).max(100000000).optional(),
  maintenanceCharge: z.number().min(0).max(10000000).optional(),
  gstRate: z.number().min(0).max(28).optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT * FROM accounting_rental_units WHERE user_id = $1 ORDER BY property_name ASC, unit_code ASC`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    units: res.rows.map((u) => ({
      ...u,
      monthly_rent: Number(u.monthly_rent),
      maintenance_charge: Number(u.maintenance_charge),
      security_deposit: Number(u.security_deposit),
      gst_rate: Number(u.gst_rate),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createUnitSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid unit payload");
  }

  const d = parsed.data;
  try {
    const ins = await query(
      `INSERT INTO accounting_rental_units
         (user_id, unit_code, property_name, unit_type, monthly_rent, maintenance_charge, security_deposit, gst_rate)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        authResult.businessId,
        d.unitCode.toUpperCase(),
        d.propertyName,
        d.unitType,
        d.monthlyRent,
        d.maintenanceCharge,
        d.securityDeposit,
        d.gstRate,
      ]
    );
    return NextResponse.json({ success: true, unit: ins.rows[0] }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return badRequest(`Unit ${d.unitCode.toUpperCase()} already exists`);
    }
    throw err;
  }
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchUnitSchema.safeParse(body);
  if (!parsed.success) return badRequest("Invalid unit update");

  const d = parsed.data;
  const res = await query(
    `UPDATE accounting_rental_units
     SET monthly_rent = COALESCE($1, monthly_rent),
         maintenance_charge = COALESCE($2, maintenance_charge),
         gst_rate = COALESCE($3, gst_rate),
         updated_at = NOW()
     WHERE id = $4 AND user_id = $5
     RETURNING *`,
    [d.monthlyRent ?? null, d.maintenanceCharge ?? null, d.gstRate ?? null, d.id, authResult.businessId]
  );
  if (res.rows.length === 0) return notFound("Unit not found");
  return NextResponse.json({ success: true, unit: res.rows[0] });
}
