import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createShipmentSchema = z.object({
  direction: z.enum(["export", "import"]).default("export"),
  partyName: z.string().trim().min(1, "Buyer / Supplier name is required").max(160),
  partyCountry: z.string().trim().min(1).max(80).default("United States"),
  incoterm: z.enum(["FOB", "CIF", "EXW", "CFR", "DDP"]).default("FOB"),
  currency: z.string().trim().min(3).max(10).default("USD"),
  exchangeRate: z.number().min(0.0001).max(100000).default(84),
  portLoading: z.string().trim().max(80).nullable().optional(),
  portDischarge: z.string().trim().max(80).nullable().optional(),
  shippingBillNo: z.string().trim().max(80).nullable().optional(),
  shippingBillDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  blAwbNumber: z.string().trim().max(80).nullable().optional(),
  carrierName: z.string().trim().max(120).nullable().optional(),
  exportScheme: z.enum(["LUT_ZERO_GST", "IGST_PAID", "IMPORT_CUSTOMS"]).default("LUT_ZERO_GST"),
  freightInr: z.number().min(0).max(100000000).default(0),
  insuranceInr: z.number().min(0).max(100000000).default(0),
  customsBcdInr: z.number().min(0).max(100000000).default(0),
  customsIgstInr: z.number().min(0).max(100000000).default(0),
  notes: z.string().trim().max(500).nullable().optional(),
  items: z
    .array(
      z.object({
        description: z.string().trim().min(1).max(240),
        hsnCode: z.string().trim().min(2).max(20),
        quantity: z.number().min(0.001).max(10000000),
        unit: z.string().trim().max(30).default("pcs"),
        foreignUnitPrice: z.number().min(0).max(100000000),
      })
    )
    .min(1, "Add at least one shipment item"),
});

const patchShipmentSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("update_status"),
    id: uuidSchema,
    status: z.enum(["draft", "customs_filed", "in_transit", "cleared", "settled"]),
    shippingBillNo: z.string().trim().max(80).nullable().optional(),
    blAwbNumber: z.string().trim().max(80).nullable().optional(),
    customsBcdInr: z.number().min(0).max(100000000).optional(),
    customsIgstInr: z.number().min(0).max(100000000).optional(),
  }),
  z.object({
    action: z.literal("create_export_invoice"),
    id: uuidSchema,
  }),
]);

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const [shipRes, itemsRes] = await Promise.all([
    query(
      `SELECT s.*, inv.invoice_number
       FROM accounting_exim_shipments s
       LEFT JOIN accounting_invoices inv ON inv.id = s.invoice_id AND inv.user_id = s.user_id
       WHERE s.user_id = $1
       ORDER BY s.created_at DESC
       LIMIT 120`,
      [authResult.businessId]
    ),
    query(
      `SELECT * FROM accounting_exim_shipment_items WHERE user_id = $1 ORDER BY created_at ASC`,
      [authResult.businessId]
    ),
  ]);

  const itemsByShipment = new Map<string, Array<Record<string, unknown>>>();
  for (const it of itemsRes.rows) {
    const arr = itemsByShipment.get(it.shipment_id) ?? [];
    arr.push({
      ...it,
      quantity: Number(it.quantity),
      foreign_unit_price: Number(it.foreign_unit_price),
      foreign_amount: Number(it.foreign_amount),
      inr_amount: Number(it.inr_amount),
    });
    itemsByShipment.set(it.shipment_id, arr);
  }

  return NextResponse.json({
    success: true,
    shipments: shipRes.rows.map((s) => ({
      ...s,
      shipping_bill_date: s.shipping_bill_date
        ? s.shipping_bill_date instanceof Date
          ? s.shipping_bill_date.toISOString().slice(0, 10)
          : String(s.shipping_bill_date).slice(0, 10)
        : null,
      exchange_rate: Number(s.exchange_rate),
      freight_inr: Number(s.freight_inr),
      insurance_inr: Number(s.insurance_inr),
      customs_bcd_inr: Number(s.customs_bcd_inr),
      customs_igst_inr: Number(s.customs_igst_inr),
      foreign_total: Number(s.foreign_total),
      inr_total: Number(s.inr_total),
      items: itemsByShipment.get(s.id) ?? [],
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createShipmentSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid shipment payload");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const shipment = await withTransaction(async (client) => {
    const seqRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM accounting_exim_shipments WHERE user_id = $1 AND direction = $2`,
      [authResult.businessId, d.direction]
    );
    const prefix = d.direction === "export" ? "EXP" : "IMP";
    const shipmentNumber = `${prefix}-${String(Number(seqRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;

    let foreignTotal = 0;
    let inrGoodsTotal = 0;
    const computedItems = d.items.map((it) => {
      const fAmt = Number((it.quantity * it.foreignUnitPrice).toFixed(2));
      const inrAmt = Number((fAmt * d.exchangeRate).toFixed(2));
      foreignTotal += fAmt;
      inrGoodsTotal += inrAmt;
      return { ...it, foreignAmount: fAmt, inrAmount: inrAmt };
    });

    const inrTotal = Number(
      (inrGoodsTotal + d.freightInr + d.insuranceInr + d.customsBcdInr + d.customsIgstInr).toFixed(2)
    );

    const ins = await client.query(
      `INSERT INTO accounting_exim_shipments (
         user_id, shipment_number, direction, party_name, party_country, incoterm,
         currency, exchange_rate, port_loading, port_discharge,
         shipping_bill_no, shipping_bill_date, bl_awb_number, carrier_name,
         export_scheme, freight_inr, insurance_inr, customs_bcd_inr, customs_igst_inr,
         foreign_total, inr_total, status, notes
       )
       VALUES (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10,
         $11, $12::date, $13, $14,
         $15, $16, $17, $18, $19,
         $20, $21, 'draft', $22
       )
       RETURNING *`,
      [
        authResult.businessId,
        shipmentNumber,
        d.direction,
        d.partyName,
        d.partyCountry,
        d.incoterm,
        d.currency.toUpperCase(),
        d.exchangeRate,
        d.portLoading ?? null,
        d.portDischarge ?? null,
        d.shippingBillNo ?? null,
        d.shippingBillDate ?? null,
        d.blAwbNumber ?? null,
        d.carrierName ?? null,
        d.direction === "import" ? "IMPORT_CUSTOMS" : d.exportScheme,
        d.freightInr,
        d.insuranceInr,
        d.customsBcdInr,
        d.customsIgstInr,
        Number(foreignTotal.toFixed(2)),
        inrTotal,
        d.notes ?? null,
      ]
    );
    const created = ins.rows[0];

    for (const it of computedItems) {
      await client.query(
        `INSERT INTO accounting_exim_shipment_items
           (user_id, shipment_id, description, hsn_code, quantity, unit, foreign_unit_price, foreign_amount, inr_amount)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          authResult.businessId,
          created.id,
          it.description,
          it.hsnCode,
          it.quantity,
          it.unit,
          it.foreignUnitPrice,
          it.foreignAmount,
          it.inrAmount,
        ]
      );
    }

    await recordAudit(client, {
      userId: authResult.businessId,
      actor: auditCtx,
      action: "exim.shipment_create",
      entityType: "exim_shipment",
      entityId: created.id,
      summary: `Created ${d.direction.toUpperCase()} ${shipmentNumber} (${d.currency} ${foreignTotal.toFixed(2)})`,
    });

    return created;
  });

  return NextResponse.json({ success: true, shipment }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchShipmentSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid shipment update");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  if (d.action === "update_status") {
    const res = await query(
      `UPDATE accounting_exim_shipments
       SET status = $1,
           shipping_bill_no = COALESCE($2, shipping_bill_no),
           bl_awb_number = COALESCE($3, bl_awb_number),
           customs_bcd_inr = COALESCE($4, customs_bcd_inr),
           customs_igst_inr = COALESCE($5, customs_igst_inr),
           updated_at = NOW()
       WHERE id = $6 AND user_id = $7
       RETURNING *`,
      [
        d.status,
        d.shippingBillNo === undefined ? null : d.shippingBillNo,
        d.blAwbNumber === undefined ? null : d.blAwbNumber,
        d.customsBcdInr ?? null,
        d.customsIgstInr ?? null,
        d.id,
        authResult.businessId,
      ]
    );
    if (res.rows.length === 0) return notFound("Shipment not found");
    return NextResponse.json({ success: true, shipment: res.rows[0] });
  }

  // action === "create_export_invoice"
  try {
    const result = await withTransaction(async (client) => {
      const shipRes = await client.query<{
        id: string;
        shipment_number: string;
        direction: string;
        party_name: string;
        party_country: string;
        currency: string;
        exchange_rate: string;
        foreign_total: string;
        export_scheme: string;
        invoice_id: string | null;
      }>(
        `SELECT * FROM accounting_exim_shipments WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [d.id, authResult.businessId]
      );
      if (shipRes.rows.length === 0) throw new Error("NOT_FOUND");
      const sh = shipRes.rows[0];
      if (sh.direction !== "export") throw new Error("Only export shipments generate customer invoices");
      if (sh.invoice_id) throw new Error("Invoice already generated for this shipment");

      const contactRes = await client.query<{ id: string }>(
        `SELECT id FROM accounting_contacts
         WHERE user_id = $1 AND deleted_at IS NULL AND type IN ('customer', 'both')
           AND LOWER(name) = LOWER($2)
         LIMIT 1`,
        [authResult.businessId, sh.party_name]
      );
      let contactId = contactRes.rows[0]?.id;
      if (!contactId) {
        const nc = await client.query<{ id: string }>(
          `INSERT INTO accounting_contacts (user_id, type, name) VALUES ($1, 'customer', $2) RETURNING id`,
          [authResult.businessId, sh.party_name]
        );
        contactId = nc.rows[0].id;
      }

      const itemsRes = await client.query<{
        description: string;
        hsn_code: string;
        quantity: string;
        foreign_unit_price: string;
      }>(
        `SELECT description, hsn_code, quantity, foreign_unit_price
         FROM accounting_exim_shipment_items
         WHERE shipment_id = $1 AND user_id = $2`,
        [sh.id, authResult.businessId]
      );

      const exRate = Number(sh.exchange_rate);
      const gstRate = sh.export_scheme === "IGST_PAID" ? 18 : 0;

      const invOut = await createInvoiceInTx(client, {
        userId: authResult.businessId,
        data: {
          contact_id: contactId,
          status: "sent",
          discount: 0,
          discount_type: "flat",
          is_inter_state: true,
          notes: `Export ${sh.shipment_number} (${sh.party_country}) • ${sh.currency} ${sh.foreign_total} @ ₹${exRate} • ${sh.export_scheme}`,
          items: itemsRes.rows.map((it) => ({
            description: it.description,
            hsn_code: it.hsn_code,
            quantity: Number(it.quantity),
            unit_price: Number((Number(it.foreign_unit_price) * exRate).toFixed(2)),
            gst_rate: gstRate,
          })),
        },
        audit: auditCtx,
      });

      if ("error" in invOut) throw new Error(invOut.error);
      const invoiceId = String(invOut.invoice.id);

      await client.query(
        `UPDATE accounting_exim_shipments SET invoice_id = $1, updated_at = NOW() WHERE id = $2 AND user_id = $3`,
        [invoiceId, sh.id, authResult.businessId]
      );

      return { invoiceId };
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "NOT_FOUND") return notFound("Shipment not found");
      return badRequest(err.message);
    }
    throw err;
  }
}

export async function DELETE(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { searchParams } = new URL(request.url);
  const parsed = uuidSchema.safeParse(searchParams.get("id"));
  if (!parsed.success) return badRequest("Valid shipment id is required");

  const del = await query(
    `DELETE FROM accounting_exim_shipments WHERE id = $1 AND user_id = $2 AND status = 'draft' RETURNING id`,
    [parsed.data, authResult.businessId]
  );
  if (del.rows.length === 0) return notFound("Draft shipment not found");
  return NextResponse.json({ success: true });
}
