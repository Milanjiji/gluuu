import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query<{
    invoice_id: string;
    invoice_number: string;
    issue_date: string;
    patient_name: string | null;
    doctor_name: string | null;
    prescription_number: string | null;
    total: string | number;
    schedule_h_items: string[] | null;
  }>(
    `SELECT inv.id AS invoice_id,
            inv.invoice_number,
            inv.issue_date::text AS issue_date,
            inv.patient_name,
            inv.doctor_name,
            inv.prescription_number,
            inv.total,
            ARRAY_AGG(ii.description || ' × ' || ii.quantity::text) FILTER (WHERE it.is_schedule_h = true) AS schedule_h_items
     FROM accounting_invoices inv
     JOIN accounting_invoice_items ii ON ii.invoice_id = inv.id
     LEFT JOIN accounting_items it ON it.id = ii.item_id
     WHERE inv.user_id = $1
       AND inv.deleted_at IS NULL
       AND inv.status <> 'cancelled'
       AND (
         it.is_schedule_h = true
         OR inv.doctor_name IS NOT NULL
         OR inv.prescription_number IS NOT NULL
       )
     GROUP BY inv.id, inv.invoice_number, inv.issue_date, inv.patient_name, inv.doctor_name, inv.prescription_number, inv.total
     ORDER BY inv.issue_date DESC, inv.created_at DESC
     LIMIT 100`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    entries: res.rows.map((r) => ({
      invoiceId: r.invoice_id,
      invoiceNumber: r.invoice_number,
      issueDate: r.issue_date,
      patientName: r.patient_name,
      doctorName: r.doctor_name,
      prescriptionNumber: r.prescription_number,
      total: Number(r.total),
      scheduleHItems: r.schedule_h_items || [],
    })),
  });
}
