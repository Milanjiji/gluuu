import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  optionalGstinSchema,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  round2,
  serializeContact,
} from "@/lib/accounting/helpers";

const createContactSchema = z.object({
  type: z.enum(["customer", "vendor", "both"]),
  name: z.string().trim().min(1, "Name is required").max(200),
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
  opening_balance: z.number().finite().optional().default(0),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const typeParam = url.searchParams.get("type")?.trim() || "";
  const search = url.searchParams.get("search")?.trim() || "";

  const conditions = ["user_id = $1", "deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (typeParam && ["customer", "vendor", "both"].includes(typeParam)) {
    params.push(typeParam);
    conditions.push(`type = $${params.length}`);
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(name ILIKE $${idx} OR COALESCE(email, '') ILIKE $${idx} OR COALESCE(phone, '') ILIKE $${idx} OR COALESCE(gstin, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total FROM accounting_contacts WHERE ${where}`,
      params
    ),
    query(
      `SELECT * FROM accounting_contacts
       WHERE ${where}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    contacts: listRes.rows.map(serializeContact),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createContactSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid contact data");
  }

  const d = parsed.data;
  const res = await query(
    `INSERT INTO accounting_contacts (
       user_id, type, name, email, phone, gstin, pan,
       billing_address, shipping_address, opening_balance
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [
      userId,
      d.type,
      d.name,
      d.email ?? null,
      d.phone ?? null,
      d.gstin ?? null,
      d.pan ?? null,
      d.billing_address ?? null,
      d.shipping_address ?? null,
      round2(d.opening_balance),
    ]
  );

  return NextResponse.json(
    { success: true, contact: serializeContact(res.rows[0]) },
    { status: 201 }
  );
}
