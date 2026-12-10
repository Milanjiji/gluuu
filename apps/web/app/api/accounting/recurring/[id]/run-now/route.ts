import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { todayInTimezone } from "@/lib/accounting/recurrence";
import { runDueProfiles } from "@/lib/accounting/recurring";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid profile id");

  const pRes = await query<{
    id: string;
    status: string;
    next_run_date: string | null;
    timezone: string;
  }>(
    `SELECT p.id, p.status,
            p.next_run_date::text AS next_run_date,
            COALESCE(s.timezone, 'Asia/Kolkata') AS timezone
     FROM accounting_recurring_profiles p
     LEFT JOIN accounting_settings s ON s.user_id = p.user_id
     WHERE p.id = $1 AND p.user_id = $2 AND p.deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );

  const profile = pRes.rows[0];
  if (!profile) return notFound("Recurring profile not found");
  if (profile.status !== "active") {
    return badRequest(`Profile is ${profile.status} and cannot be run.`);
  }

  const today = todayInTimezone(profile.timezone);
  if (!profile.next_run_date || profile.next_run_date.slice(0, 10) > today) {
    return badRequest("Nothing is due yet.");
  }

  const result = await runDueProfiles({
    userId,
    profileId: id,
    capPerProfile: 1,
  });

  if (result.failed > 0) {
    const errRes = await query<{ last_error: string | null }>(
      `SELECT last_error FROM accounting_recurring_profiles WHERE id = $1 LIMIT 1`,
      [id]
    );
    return NextResponse.json(
      {
        success: false,
        error: errRes.rows[0]?.last_error || "Failed to generate recurring document",
        result,
      },
      { status: 400 }
    );
  }

  return NextResponse.json({
    success: true,
    result,
  });
}
