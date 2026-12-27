import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const addFolioItemSchema = z.object({
  stayId: uuidSchema,
  category: z.enum([
    "room_tariff",
    "extra_bed",
    "room_service",
    "minibar",
    "laundry",
    "spa",
    "transport",
    "misc",
    "payment",
  ]),
  description: z.string().trim().min(1, "Description is required").max(240),
  quantity: z.number().min(0.01).max(1000).default(1),
  unitPrice: z.number().min(0).max(10000000),
  gstRate: z.number().min(0).max(28).default(0),
  isPayment: z.boolean().default(false),
  paymentMode: z.string().trim().max(40).nullable().optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { searchParams } = new URL(request.url);
  const parsed = uuidSchema.safeParse(searchParams.get("stayId"));
  if (!parsed.success) return badRequest("Valid stayId is required");

  const stayRes = await query(
    `SELECT s.*, r.room_number, r.room_type, r.floor
     FROM accounting_hotel_stays s
     JOIN accounting_hotel_rooms r ON r.id = s.room_id AND r.user_id = s.user_id
     WHERE s.id = $1 AND s.user_id = $2
     LIMIT 1`,
    [parsed.data, authResult.businessId]
  );
  if (stayRes.rows.length === 0) return notFound("Stay not found");

  const itemsRes = await query(
    `SELECT * FROM accounting_hotel_folio_items
     WHERE stay_id = $1 AND user_id = $2
     ORDER BY posted_at ASC, created_at ASC`,
    [parsed.data, authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    stay: stayRes.rows[0],
    items: itemsRes.rows.map((i) => ({
      ...i,
      quantity: Number(i.quantity),
      unit_price: Number(i.unit_price),
      gst_rate: Number(i.gst_rate),
      amount: Number(i.amount),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = addFolioItemSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid folio item");
  }

  const d = parsed.data;
  const isPayment = d.isPayment || d.category === "payment";
  const amount = Number((d.quantity * d.unitPrice).toFixed(2));

  const item = await withTransaction(async (client) => {
    const stayRes = await client.query<{ id: string }>(
      `SELECT id FROM accounting_hotel_stays WHERE id = $1 AND user_id = $2 LIMIT 1`,
      [d.stayId, authResult.businessId]
    );
    if (stayRes.rows.length === 0) return null;

    const ins = await client.query(
      `INSERT INTO accounting_hotel_folio_items
         (user_id, stay_id, category, description, quantity, unit_price, gst_rate, amount, is_payment, payment_mode)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        authResult.businessId,
        d.stayId,
        isPayment ? "payment" : d.category,
        d.description,
        isPayment ? 1 : d.quantity,
        d.unitPrice,
        isPayment ? 0 : d.gstRate,
        amount,
        isPayment,
        isPayment ? d.paymentMode || "Cash" : null,
      ]
    );

    return ins.rows[0];
  });

  if (!item) return notFound("Stay not found");

  return NextResponse.json(
    {
      success: true,
      item: {
        ...item,
        quantity: Number(item.quantity),
        unit_price: Number(item.unit_price),
        gst_rate: Number(item.gst_rate),
        amount: Number(item.amount),
      },
    },
    { status: 201 }
  );
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { searchParams } = new URL(request.url);
  const parsed = uuidSchema.safeParse(searchParams.get("id"));
  if (!parsed.success) return badRequest("Valid folio item id is required");

  const del = await query(
    `DELETE FROM accounting_hotel_folio_items WHERE id = $1 AND user_id = $2 RETURNING id`,
    [parsed.data, authResult.businessId]
  );
  if (del.rows.length === 0) return notFound("Folio item not found");

  return NextResponse.json({ success: true });
}
