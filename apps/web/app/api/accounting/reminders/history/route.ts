import { NextResponse } from "next/server";
import {
  badRequest,
  parsePagination,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import {
  canSendReminders,
  forbiddenResponse,
  requireRole,
} from "@/lib/accounting/permissions";
import { getReminderHistory } from "@/lib/accounting/reminders";
import { handleReminderRouteError } from "@/lib/accounting/reminders-http";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit } = parsePagination(url);
  const contactId = url.searchParams.get("contactId")?.trim() || undefined;
  const invoiceId = url.searchParams.get("invoiceId")?.trim() || undefined;
  const from = url.searchParams.get("from")?.trim() || undefined;
  const to = url.searchParams.get("to")?.trim() || undefined;

  if (contactId && !uuidSchema.safeParse(contactId).success) {
    return badRequest("Invalid contactId");
  }
  if (invoiceId && !uuidSchema.safeParse(invoiceId).success) {
    return badRequest("Invalid invoiceId");
  }

  try {
    const history = await getReminderHistory(userId, {
      contactId,
      invoiceId,
      from,
      to,
      page,
      pageSize: limit,
      maskPhones: !canSendReminders(roleCheck.role),
    });
    return NextResponse.json({ success: true, ...history });
  } catch (err: unknown) {
    return handleReminderRouteError(err);
  }
}
