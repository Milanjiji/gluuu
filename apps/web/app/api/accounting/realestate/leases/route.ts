import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { createInvoiceInTx } from "@/lib/accounting/invoices";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createLeaseSchema = z.object({
  unitId: uuidSchema,
  tenantName: z.string().trim().min(1, "Tenant name is required").max(160),
  tenantPhone: z.string().trim().max(40).nullable().optional(),
  tenantGstin: z.string().trim().max(20).nullable().optional(),
  startDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
  monthlyRent: z.number().min(0).max(100000000).optional(),
  maintenanceCharge: z.number().min(0).max(10000000).optional(),
  depositHeld: z.number().min(0).max(100000000).default(0),
  gstRate: z.number().min(0).max(28).optional(),
});

const patchLeaseSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("bill_month"),
    id: uuidSchema,
    billingMonth: z.string().trim().min(3).max(20),
    markPaid: z.boolean().default(false),
    paymentMode: z.string().trim().max(40).default("Bank Transfer"),
  }),
  z.object({
    action: z.literal("end_lease"),
    id: uuidSchema,
  }),
]);

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT l.*,
            u.unit_code,
            u.property_name,
            u.unit_type,
            inv.invoice_number AS last_invoice_number
     FROM accounting_rental_leases l
     JOIN accounting_rental_units u ON u.id = l.unit_id AND u.user_id = l.user_id
     LEFT JOIN accounting_invoices inv ON inv.id = l.last_invoice_id AND inv.user_id = l.user_id
     WHERE l.user_id = $1
     ORDER BY CASE l.status WHEN 'active' THEN 0 ELSE 1 END, l.created_at DESC`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    leases: res.rows.map((l) => ({
      ...l,
      start_date: l.start_date instanceof Date ? l.start_date.toISOString().slice(0, 10) : String(l.start_date).slice(0, 10),
      end_date: l.end_date
        ? l.end_date instanceof Date
          ? l.end_date.toISOString().slice(0, 10)
          : String(l.end_date).slice(0, 10)
        : null,
      monthly_rent: Number(l.monthly_rent),
      maintenance_charge: Number(l.maintenance_charge),
      deposit_held: Number(l.deposit_held),
      gst_rate: Number(l.gst_rate),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createLeaseSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid lease payload");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const lease = await withTransaction(async (client) => {
      const uRes = await client.query<{
        id: string;
        unit_code: string;
        status: string;
        monthly_rent: string;
        maintenance_charge: string;
        gst_rate: string;
      }>(
        `SELECT id, unit_code, status, monthly_rent, maintenance_charge, gst_rate
         FROM accounting_rental_units
         WHERE id = $1 AND user_id = $2
         LIMIT 1`,
        [d.unitId, authResult.businessId]
      );
      if (uRes.rows.length === 0) throw new Error("UNIT_NOT_FOUND");
      const unit = uRes.rows[0];
      if (unit.status !== "vacant") {
        throw new Error(`Unit ${unit.unit_code} is already occupied`);
      }

      const seqRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM accounting_rental_leases WHERE user_id = $1`,
        [authResult.businessId]
      );
      const leaseNumber = `LSE-${String(Number(seqRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;

      const ins = await client.query(
        `INSERT INTO accounting_rental_leases (
           user_id, lease_number, unit_id, tenant_name, tenant_phone, tenant_gstin,
           start_date, end_date, monthly_rent, maintenance_charge, deposit_held, gst_rate, status
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7::date, $8::date, $9, $10, $11, $12, 'active')
         RETURNING *`,
        [
          authResult.businessId,
          leaseNumber,
          d.unitId,
          d.tenantName,
          d.tenantPhone ?? null,
          d.tenantGstin ? d.tenantGstin.toUpperCase() : null,
          d.startDate,
          d.endDate ?? null,
          d.monthlyRent ?? Number(unit.monthly_rent),
          d.maintenanceCharge ?? Number(unit.maintenance_charge),
          d.depositHeld,
          d.gstRate ?? Number(unit.gst_rate),
        ]
      );

      await client.query(
        `UPDATE accounting_rental_units SET status = 'occupied', updated_at = NOW() WHERE id = $1 AND user_id = $2`,
        [d.unitId, authResult.businessId]
      );

      await recordAudit(client, {
        userId: authResult.businessId,
        actor: auditCtx,
        action: "realestate.lease_create",
        entityType: "rental_lease",
        entityId: ins.rows[0].id,
        summary: `Leased ${unit.unit_code} to ${d.tenantName} (${leaseNumber})`,
      });

      return ins.rows[0];
    });

    return NextResponse.json({ success: true, lease }, { status: 201 });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "UNIT_NOT_FOUND") return notFound("Unit not found");
      return badRequest(err.message);
    }
    throw err;
  }
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchLeaseSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid lease action");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  try {
    const out = await withTransaction(async (client) => {
      const lRes = await client.query<{
        id: string;
        lease_number: string;
        unit_id: string;
        tenant_name: string;
        tenant_phone: string | null;
        tenant_gstin: string | null;
        monthly_rent: string;
        maintenance_charge: string;
        gst_rate: string;
        status: string;
        unit_code: string;
        property_name: string;
      }>(
        `SELECT l.*, u.unit_code, u.property_name
         FROM accounting_rental_leases l
         JOIN accounting_rental_units u ON u.id = l.unit_id
         WHERE l.id = $1 AND l.user_id = $2
         LIMIT 1`,
        [d.id, authResult.businessId]
      );
      if (lRes.rows.length === 0) throw new Error("NOT_FOUND");
      const lease = lRes.rows[0];

      if (d.action === "end_lease") {
        await client.query(
          `UPDATE accounting_rental_leases SET status = 'ended', updated_at = NOW() WHERE id = $1 AND user_id = $2`,
          [lease.id, authResult.businessId]
        );
        await client.query(
          `UPDATE accounting_rental_units SET status = 'vacant', updated_at = NOW() WHERE id = $1 AND user_id = $2`,
          [lease.unit_id, authResult.businessId]
        );
        return { id: lease.id };
      }

      // action === "bill_month"
      if (lease.status !== "active") throw new Error("Cannot bill an ended lease");

      const contactRes = await client.query<{ id: string }>(
        `SELECT id FROM accounting_contacts
         WHERE user_id = $1 AND deleted_at IS NULL AND type IN ('customer', 'both')
           AND LOWER(name) = LOWER($2)
         LIMIT 1`,
        [authResult.businessId, lease.tenant_name]
      );
      let contactId = contactRes.rows[0]?.id;
      if (!contactId) {
        const nc = await client.query<{ id: string }>(
          `INSERT INTO accounting_contacts (user_id, type, name, phone, gstin)
           VALUES ($1, 'customer', $2, $3, $4) RETURNING id`,
          [authResult.businessId, lease.tenant_name, lease.tenant_phone, lease.tenant_gstin]
        );
        contactId = nc.rows[0].id;
      }

      const items = [
        {
          description: `Monthly Rent (${d.billingMonth}) — ${lease.property_name} / ${lease.unit_code}`,
          hsn_code: "997212",
          quantity: 1,
          unit_price: Number(lease.monthly_rent),
          gst_rate: Number(lease.gst_rate),
        },
      ];
      if (Number(lease.maintenance_charge) > 0) {
        items.push({
          description: `Maintenance Charge (${d.billingMonth}) — ${lease.unit_code}`,
          hsn_code: "997212",
          quantity: 1,
          unit_price: Number(lease.maintenance_charge),
          gst_rate: Number(lease.gst_rate),
        });
      }

      const invOut = await createInvoiceInTx(client, {
        userId: authResult.businessId,
        data: {
          contact_id: contactId,
          status: "sent",
          discount: 0,
          discount_type: "flat",
          is_inter_state: false,
          notes: `Rent Invoice ${lease.lease_number} — ${d.billingMonth}`,
          items,
        },
        customerGstinSnapshotOverride: lease.tenant_gstin,
        audit: auditCtx,
      });

      if ("error" in invOut) throw new Error(invOut.error);
      const invoiceId = String(invOut.invoice.id);

      if (d.markPaid) {
        const total = Number(invOut.invoice.total ?? 0);
        if (total > 0) {
          await createPaymentInTx(client, {
            userId: authResult.businessId,
            data: {
              direction: "received",
              contact_id: contactId,
              invoice_id: invoiceId,
              amount: total,
              method: d.paymentMode.toLowerCase() === "upi" ? "upi" : "bank_transfer",
              notes: `Rent Payment ${lease.lease_number} (${d.billingMonth})`,
            },
            audit: auditCtx,
          });
        }
      }

      await client.query(
        `UPDATE accounting_rental_leases
         SET last_billed_month = $1, last_invoice_id = $2, updated_at = NOW()
         WHERE id = $3 AND user_id = $4`,
        [d.billingMonth, invoiceId, lease.id, authResult.businessId]
      );

      return { id: lease.id, invoiceId };
    });

    return NextResponse.json({ success: true, ...out });
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "NOT_FOUND") return notFound("Lease not found");
      return badRequest(err.message);
    }
    throw err;
  }
}
