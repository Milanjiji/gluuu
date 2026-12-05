import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  round2,
  serializeItem,
} from "@/lib/accounting/helpers";

const createItemSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200),
  description: optionalTrimmedString,
  type: z.enum(["product", "service"]),
  unit: z.string().trim().min(1).max(30).optional().default("pcs"),
  sale_price: z.number().finite().min(0).optional().default(0),
  purchase_price: z.number().finite().min(0).nullable().optional(),
  gst_rate: z.number().finite().min(0).max(100).optional().default(18),
  hsn_code: optionalTrimmedString,
  track_stock: z.boolean().optional().default(false),
  stock_qty: z.number().finite().optional().default(0),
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

  if (typeParam && ["product", "service"].includes(typeParam)) {
    params.push(typeParam);
    conditions.push(`type = $${params.length}`);
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(name ILIKE $${idx} OR COALESCE(description, '') ILIKE $${idx} OR COALESCE(hsn_code, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total FROM accounting_items WHERE ${where}`,
      params
    ),
    query(
      `SELECT * FROM accounting_items
       WHERE ${where}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    items: listRes.rows.map(serializeItem),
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
  const parsed = createItemSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid item data");
  }

  const d = parsed.data;
  const res = await query(
    `INSERT INTO accounting_items (
       user_id, name, description, type, unit, sale_price,
       purchase_price, gst_rate, hsn_code, track_stock, stock_qty
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
    [
      userId,
      d.name,
      d.description ?? null,
      d.type,
      d.unit,
      round2(d.sale_price),
      d.purchase_price !== undefined && d.purchase_price !== null
        ? round2(d.purchase_price)
        : null,
      round2(d.gst_rate),
      d.hsn_code ?? null,
      d.track_stock,
      round2(d.stock_qty),
    ]
  );

  return NextResponse.json(
    { success: true, item: serializeItem(res.rows[0]) },
    { status: 201 }
  );
}
