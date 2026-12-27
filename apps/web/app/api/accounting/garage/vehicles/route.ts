import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createVehicleSchema = z.object({
  regNumber: z.string().trim().min(2, "Registration number is required").max(40),
  makeModel: z.string().trim().min(1, "Make & model is required").max(120),
  fuelType: z.string().trim().max(24).default("Petrol"),
  ownerName: z.string().trim().min(1, "Owner name is required").max(160),
  ownerPhone: z.string().trim().max(40).nullable().optional(),
  chassisNo: z.string().trim().max(80).nullable().optional(),
});

const patchVehicleSchema = z.object({
  id: uuidSchema,
  makeModel: z.string().trim().min(1).max(120).optional(),
  ownerName: z.string().trim().min(1).max(160).optional(),
  ownerPhone: z.string().trim().max(40).nullable().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT * FROM accounting_garage_vehicles WHERE user_id = $1 ORDER BY created_at DESC LIMIT 200`,
    [authResult.businessId]
  );

  return NextResponse.json({ success: true, vehicles: res.rows });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createVehicleSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid vehicle payload");
  }

  const d = parsed.data;
  try {
    const ins = await query(
      `INSERT INTO accounting_garage_vehicles
         (user_id, reg_number, make_model, fuel_type, owner_name, owner_phone, chassis_no)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        authResult.businessId,
        d.regNumber.toUpperCase(),
        d.makeModel,
        d.fuelType,
        d.ownerName,
        d.ownerPhone ?? null,
        d.chassisNo ?? null,
      ]
    );
    return NextResponse.json({ success: true, vehicle: ins.rows[0] }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("unique") || msg.includes("duplicate")) {
      return badRequest(`Vehicle ${d.regNumber.toUpperCase()} is already registered`);
    }
    throw err;
  }
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchVehicleSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid vehicle update");
  }

  const d = parsed.data;
  const res = await query(
    `UPDATE accounting_garage_vehicles
     SET make_model = COALESCE($1, make_model),
         owner_name = COALESCE($2, owner_name),
         owner_phone = COALESCE($3, owner_phone),
         updated_at = NOW()
     WHERE id = $4 AND user_id = $5
     RETURNING *`,
    [
      d.makeModel ?? null,
      d.ownerName ?? null,
      d.ownerPhone === undefined ? null : d.ownerPhone,
      d.id,
      authResult.businessId,
    ]
  );
  if (res.rows.length === 0) return notFound("Vehicle not found");
  return NextResponse.json({ success: true, vehicle: res.rows[0] });
}
