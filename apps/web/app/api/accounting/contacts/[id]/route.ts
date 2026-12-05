import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  optionalGstinSchema,
  optionalTrimmedString,
  requireAuthUser,
  round2,
  serializeContact,
  uuidSchema,
} from "@/lib/accounting/helpers";

const updateContactSchema = z
  .object({
    type: z.enum(["customer", "vendor", "both"]).optional(),
    name: z.string().trim().min(1).max(200).optional(),
    email: z
      .string()
      .trim()
      .transform((v) => (v === "" ? null : v))
      .nullable()
      .optional()
      .refine(
        (v) => v === undefined || v === null || z.string().email().safeParse(v).success,
        { message: "Invalid email address" }
      ),
    phone: optionalTrimmedString,
    gstin: optionalGstinSchema,
    pan: optionalTrimmedString,
    billing_address: optionalTrimmedString,
    shipping_address: optionalTrimmedString,
    opening_balance: z.number().finite().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid contact id");

  const res = await query(
    `SELECT * FROM accounting_contacts WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
    [id, userId]
  );
  if (!res.rows[0]) return notFound("Contact");

  return NextResponse.json({
    success: true,
    contact: serializeContact(res.rows[0]),
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid contact id");

  const body = await request.json().catch(() => null);
  const parsed = updateContactSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid contact update");
  }

  const d = parsed.data;
  const sets: string[] = [];
  const params: unknown[] = [id, userId];

  const pushField = (col: string, val: unknown) => {
    params.push(val);
    sets.push(`${col} = $${params.length}`);
  };

  if (d.type !== undefined) pushField("type", d.type);
  if (d.name !== undefined) pushField("name", d.name);
  if (d.email !== undefined) pushField("email", d.email);
  if (d.phone !== undefined) pushField("phone", d.phone);
  if (d.gstin !== undefined) pushField("gstin", d.gstin);
  if (d.pan !== undefined) pushField("pan", d.pan);
  if (d.billing_address !== undefined) pushField("billing_address", d.billing_address);
  if (d.shipping_address !== undefined) pushField("shipping_address", d.shipping_address);
  if (d.opening_balance !== undefined) pushField("opening_balance", round2(d.opening_balance));

  sets.push("updated_at = NOW()");

  const res = await query(
    `UPDATE accounting_contacts
     SET ${sets.join(", ")}
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    params
  );

  if (!res.rows[0]) return notFound("Contact");

  return NextResponse.json({
    success: true,
    contact: serializeContact(res.rows[0]),
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid contact id");

  const res = await query(
    `UPDATE accounting_contacts
     SET deleted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING id`,
    [id, userId]
  );

  if (!res.rows[0]) return notFound("Contact");

  return NextResponse.json({ success: true });
}
