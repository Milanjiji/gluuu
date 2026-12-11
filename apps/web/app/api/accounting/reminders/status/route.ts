import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { getReminderStatus } from "@/lib/accounting/reminders";
import { handleReminderRouteError } from "@/lib/accounting/reminders-http";

export async function GET() {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
  if (!roleCheck.ok) return forbiddenResponse();

  try {
    const status = await getReminderStatus(userId);
    return NextResponse.json({ success: true, ...status });
  } catch (err: unknown) {
    return handleReminderRouteError(err);
  }
}
