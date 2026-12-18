import { NextResponse } from "next/server";
import { z } from "zod";
import {
  badRequest,
  requireAuthUser,
  serializeBill,
  serializeVendorCredit,
  uuidSchema } from "@/lib/accounting/helpers";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  isAfterTomorrow,
  recalculateBillPaymentStatePaise,
  recalculateVendorCreditStatePaise,
} from "@/lib/accounting/postings";
import { localTodayIso } from "@/lib/accounting/stock";
import { withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";

const allocationSchema = z.object({
  bill_id: z.string().uuid("Valid bill_id is required"),
  amount: z.number().finite().positive("Amount must be greater than 0"),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD")
    .optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid vendor credit id");
  }

  const body = await request.json().catch(() => null);
  const parsed = allocationSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(
      parsed.error.issues[0]?.message || "Invalid allocation payload"
    );
  }

  const d = parsed.data;
  const allocDate = d.date || localTodayIso();
  if (isAfterTomorrow(allocDate)) {
    return badRequest("Allocation date cannot be in the future (after tomorrow)");
  }

  const amountPaise = toPaise(d.amount);
  if (amountPaise <= 0) {
    return badRequest("Allocation amount must be greater than 0");
  }

  const txResult = await withTransaction(async (client) => {
    const vcRes = await client.query<{
      id: string;
      contact_id: string;
      status: string;
      total: string;
      amount_applied: string;
      amount_refunded: string;
    }>(
      `SELECT id, contact_id, status,
              total::text AS total,
              amount_applied::text AS amount_applied,
              amount_refunded::text AS amount_refunded
       FROM accounting_vendor_credits
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [id, userId]
    );
    const vc = vcRes.rows[0];
    if (!vc) return { error: "Vendor credit not found", status: 404 as const };

    if (vc.status !== "open") {
      return {
        error: "Only open vendor credits can be applied to bills",
        status: 400 as const,
      };
    }

    const vcBalancePaise =
      toPaise(vc.total) - toPaise(vc.amount_applied) - toPaise(vc.amount_refunded);
    if (amountPaise > vcBalancePaise) {
      return {
        error: `Allocation amount (₹${fromPaise(amountPaise)}) exceeds vendor credit balance (₹${fromPaise(Math.max(0, vcBalancePaise))})`,
        status: 400 as const,
      };
    }

    const billRes = await client.query<{
      id: string;
      bill_number: string;
      contact_id: string;
      status: string;
      total: string;
      amount_paid: string;
      credits_applied: string;
    }>(
      `SELECT id, bill_number, contact_id, status,
              total::text AS total,
              amount_paid::text AS amount_paid,
              credits_applied::text AS credits_applied
       FROM accounting_bills
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [d.bill_id, userId]
    );
    const bill = billRes.rows[0];
    if (!bill) return { error: "Bill not found", status: 404 as const };

    if (bill.contact_id !== vc.contact_id) {
      return {
        error: "Vendor credit can only be applied to bills for the same vendor",
        status: 400 as const,
      };
    }
    if (bill.status !== "open" && bill.status !== "partially_paid") {
      return {
        error: `Cannot apply vendor credit to a ${bill.status} bill`,
        status: 400 as const,
      };
    }

    const billDuePaise =
      toPaise(bill.total) -
      toPaise(bill.amount_paid) -
      toPaise(bill.credits_applied);
    if (amountPaise > billDuePaise) {
      return {
        error: `Allocation amount (₹${fromPaise(amountPaise)}) exceeds bill amount due (₹${fromPaise(Math.max(0, billDuePaise))})`,
        status: 400 as const,
      };
    }

    const allocRes = await client.query<{
      id: string;
      vendor_credit_id: string;
      bill_id: string;
      amount: string;
      allocation_date: string;
      created_at: string;
    }>(
      `INSERT INTO accounting_vendor_credit_allocations (
         user_id, vendor_credit_id, bill_id, amount, allocation_date
       )
       VALUES ($1, $2, $3, $4::numeric, $5::date)
       RETURNING id, vendor_credit_id, bill_id, amount::text AS amount,
                 allocation_date::text AS allocation_date, created_at`,
      [userId, id, d.bill_id, fromPaise(amountPaise), allocDate]
    );

    await Promise.all([
      recalculateVendorCreditStatePaise(client, userId, id),
      recalculateBillPaymentStatePaise(client, userId, d.bill_id),
    ]);

    const [updatedVc, updatedBill] = await Promise.all([
      client.query(
        `SELECT * FROM accounting_vendor_credits WHERE id = $1 AND user_id = $2`,
        [id, userId]
      ),
      client.query(
        `SELECT * FROM accounting_bills WHERE id = $1 AND user_id = $2`,
        [d.bill_id, userId]
      ),
    ]);

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "vendor_credit.allocate", entityType: "vendor_credit", entityId: id, entityLabel: bill.bill_number, summary: `Vendor credit applied to ${bill.bill_number}`, after: { ...allocRes.rows[0] }, related: { bill_id: d.bill_id } });
    return {
      allocation: {
        ...allocRes.rows[0],
        bill_number: bill.bill_number,
        amount: fromPaiseNumber(toPaise(allocRes.rows[0].amount)),
      },
      vendor_credit: serializeVendorCredit(updatedVc.rows[0]),
      bill: serializeBill(updatedBill.rows[0]),
    };
  });

  if ("error" in txResult) {
    return NextResponse.json(
      { success: false, error: txResult.error },
      { status: txResult.status }
    );
  }

  return NextResponse.json(
    {
      success: true,
      allocation: txResult.allocation,
      vendor_credit: txResult.vendor_credit,
      bill: txResult.bill,
    },
    { status: 201 }
  );
}
