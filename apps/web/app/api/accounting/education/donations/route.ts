import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createDonationSchema = z.object({
  donorName: z.string().trim().min(1, "Donor name is required").max(160),
  donorPhone: z.string().trim().max(40).nullable().optional(),
  donorPan: z.string().trim().max(20).nullable().optional(),
  donorAddress: z.string().trim().max(240).nullable().optional(),
  fundPurpose: z.string().trim().min(1).max(120).default("General Fund"),
  amount: z.number().min(1, "Donation amount must be greater than 0").max(100000000),
  paymentMode: z.string().trim().max(40).default("UPI"),
  donationDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  is80gEligible: z.boolean().default(true),
  recordAccounting: z.boolean().default(true),
});

function mapPaymentMethod(mode: string): "cash" | "upi" | "card" | "bank_transfer" | "cheque" | "other" {
  const m = mode.toLowerCase();
  if (m === "cash") return "cash";
  if (m === "upi") return "upi";
  if (m === "card") return "card";
  if (m === "cheque") return "cheque";
  if (m.includes("bank")) return "bank_transfer";
  return "other";
}

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT * FROM accounting_edu_donations
     WHERE user_id = $1
     ORDER BY donation_date DESC, created_at DESC
     LIMIT 200`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    donations: res.rows.map((d) => ({
      ...d,
      donation_date:
        d.donation_date instanceof Date
          ? d.donation_date.toISOString().slice(0, 10)
          : String(d.donation_date).slice(0, 10),
      amount: Number(d.amount),
    })),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createDonationSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid donation payload");
  }

  const d = parsed.data;
  const auditCtx = await buildAuditContext(request, "web", authResult);

  const donation = await withTransaction(async (client) => {
    const seqRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM accounting_edu_donations WHERE user_id = $1`,
      [authResult.businessId]
    );
    const receiptNumber = `DON-${String(Number(seqRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;

    const ins = await client.query(
      `INSERT INTO accounting_edu_donations (
         user_id, receipt_number, donor_name, donor_phone, donor_pan, donor_address,
         fund_purpose, amount, payment_mode, donation_date, is_80g_eligible
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, COALESCE($10::date, CURRENT_DATE), $11)
       RETURNING *`,
      [
        authResult.businessId,
        receiptNumber,
        d.donorName,
        d.donorPhone ?? null,
        d.donorPan ? d.donorPan.toUpperCase() : null,
        d.donorAddress ?? null,
        d.fundPurpose,
        d.amount,
        d.paymentMode,
        d.donationDate ?? null,
        d.is80gEligible,
      ]
    );

    if (d.recordAccounting) {
      const contactRes = await client.query<{ id: string }>(
        `SELECT id FROM accounting_contacts
         WHERE user_id = $1 AND deleted_at IS NULL AND type IN ('customer', 'both')
           AND LOWER(name) = LOWER($2)
         LIMIT 1`,
        [authResult.businessId, d.donorName]
      );
      let contactId = contactRes.rows[0]?.id;
      if (!contactId) {
        const nc = await client.query<{ id: string }>(
          `INSERT INTO accounting_contacts (user_id, type, name, phone) VALUES ($1, 'customer', $2, $3) RETURNING id`,
          [authResult.businessId, d.donorName, d.donorPhone ?? null]
        );
        contactId = nc.rows[0].id;
      }

      await createPaymentInTx(client, {
        userId: authResult.businessId,
        data: {
          direction: "received",
          contact_id: contactId,
          amount: d.amount,
          payment_date: d.donationDate,
          method: mapPaymentMethod(d.paymentMode),
          notes: `80G Donation ${receiptNumber} — ${d.fundPurpose}`,
        },
        audit: auditCtx,
      });
    }

    await recordAudit(client, {
      userId: authResult.businessId,
      actor: auditCtx,
      action: "education.donation_create",
      entityType: "edu_donation",
      entityId: ins.rows[0].id,
      summary: `Issued donation receipt ${receiptNumber} (₹${d.amount}) to ${d.donorName}`,
    });

    return ins.rows[0];
  });

  return NextResponse.json({ success: true, donation }, { status: 201 });
}
