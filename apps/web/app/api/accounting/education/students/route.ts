import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { badRequest, notFound, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

const createStudentSchema = z.object({
  fullName: z.string().trim().min(1, "Student name is required").max(160),
  batchName: z.string().trim().min(1).max(120).default("General"),
  guardianName: z.string().trim().max(160).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  totalFee: z.number().min(0).max(10000000).default(0),
});

const patchStudentSchema = z.object({
  id: uuidSchema,
  fullName: z.string().trim().min(1).max(160).optional(),
  batchName: z.string().trim().min(1).max(120).optional(),
  guardianName: z.string().trim().max(160).nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  totalFee: z.number().min(0).max(10000000).optional(),
  status: z.enum(["active", "completed", "dropped"]).optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const res = await query(
    `SELECT s.*,
            COALESCE(f.total_paid, 0) AS total_paid
     FROM accounting_edu_students s
     LEFT JOIN (
       SELECT student_id, SUM(amount) AS total_paid
       FROM accounting_edu_fee_receipts
       WHERE user_id = $1
       GROUP BY student_id
     ) f ON f.student_id = s.id
     WHERE s.user_id = $1
     ORDER BY s.created_at DESC
     LIMIT 300`,
    [authResult.businessId]
  );

  return NextResponse.json({
    success: true,
    students: res.rows.map((s) => {
      const totalFee = Number(s.total_fee);
      const totalPaid = Number(s.total_paid);
      return {
        ...s,
        total_fee: totalFee,
        total_paid: totalPaid,
        balance_due: Number(Math.max(0, totalFee - totalPaid).toFixed(2)),
      };
    }),
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createStudentSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid student payload");
  }

  const d = parsed.data;
  const student = await withTransaction(async (client) => {
    const cntRes = await client.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM accounting_edu_students WHERE user_id = $1`,
      [authResult.businessId]
    );
    const rollNumber = `STU-${String(Number(cntRes.rows[0]?.cnt || "0") + 1).padStart(3, "0")}`;
    const ins = await client.query(
      `INSERT INTO accounting_edu_students
         (user_id, roll_number, full_name, batch_name, guardian_name, phone, total_fee)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        authResult.businessId,
        rollNumber,
        d.fullName,
        d.batchName,
        d.guardianName ?? null,
        d.phone ?? null,
        d.totalFee,
      ]
    );
    return ins.rows[0];
  });

  return NextResponse.json({ success: true, student }, { status: 201 });
}

export async function PATCH(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = patchStudentSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid student update");
  }

  const d = parsed.data;
  const res = await query(
    `UPDATE accounting_edu_students
     SET full_name = COALESCE($1, full_name),
         batch_name = COALESCE($2, batch_name),
         guardian_name = COALESCE($3, guardian_name),
         phone = COALESCE($4, phone),
         total_fee = COALESCE($5, total_fee),
         status = COALESCE($6, status),
         updated_at = NOW()
     WHERE id = $7 AND user_id = $8
     RETURNING *`,
    [
      d.fullName ?? null,
      d.batchName ?? null,
      d.guardianName === undefined ? null : d.guardianName,
      d.phone === undefined ? null : d.phone,
      d.totalFee ?? null,
      d.status ?? null,
      d.id,
      authResult.businessId,
    ]
  );
  if (res.rows.length === 0) return notFound("Student not found");
  return NextResponse.json({ success: true, student: res.rows[0] });
}
