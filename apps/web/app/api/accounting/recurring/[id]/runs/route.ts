import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  formatPlainDate,
  notFound,
  parsePagination,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid profile id");

  const check = await query<{ id: string }>(
    `SELECT id FROM accounting_recurring_profiles
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
    [id, userId]
  );
  if (!check.rows[0]) return notFound("Recurring profile not found");

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);

  const [countRes, rowsRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_recurring_runs
       WHERE profile_id = $1 AND user_id = $2`,
      [id, userId]
    ),
    query<{
      id: string;
      scheduled_date: string;
      status: string;
      document_type: string | null;
      document_id: string | null;
      error: string | null;
      created_at: string;
      invoice_number: string | null;
    }>(
      `SELECT r.id,
              r.scheduled_date::text AS scheduled_date,
              r.status,
              r.document_type,
              r.document_id,
              r.error,
              r.created_at,
              inv.invoice_number
       FROM accounting_recurring_runs r
       LEFT JOIN accounting_invoices inv
         ON r.document_type = 'invoice' AND inv.id = r.document_id
       WHERE r.profile_id = $1 AND r.user_id = $2
       ORDER BY r.created_at DESC
       LIMIT $3 OFFSET $4`,
      [id, userId, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);
  return NextResponse.json({
    success: true,
    runs: rowsRes.rows.map((r) => ({
      ...r,
      scheduled_date: formatPlainDate(r.scheduled_date) ?? r.scheduled_date,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
}
