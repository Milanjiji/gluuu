import { NextResponse } from "next/server";
import { parsePagination, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { getReminderQueue } from "@/lib/accounting/reminders";
import { handleReminderRouteError } from "@/lib/accounting/reminders-http";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit } = parsePagination(url);
  const asOf = url.searchParams.get("asOf")?.trim() || undefined;
  const q = url.searchParams.get("q")?.trim() || undefined;
  const minDaysRaw = url.searchParams.get("minDaysOverdue")?.trim();
  const minDaysOverdue =
    minDaysRaw && /^\d+$/.test(minDaysRaw) ? Number(minDaysRaw) : undefined;

  try {
    const queue = await getReminderQueue(userId, {
      asOf,
      q,
      minDaysOverdue,
      page,
      pageSize: limit,
      role: roleCheck.role,
    });
    return NextResponse.json({ success: true, ...queue });
  } catch (err: unknown) {
    return handleReminderRouteError(err);
  }
}
