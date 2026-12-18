import { NextResponse } from "next/server";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { getReminderPreview } from "@/lib/accounting/reminders";
import { handleReminderRouteError } from "@/lib/accounting/reminders-http";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const contactId = url.searchParams.get("contactId")?.trim() || "";
  if (!uuidSchema.safeParse(contactId).success) {
    return badRequest("Valid contactId is required");
  }
  const asOf = url.searchParams.get("asOf")?.trim() || undefined;

  try {
    const preview = await getReminderPreview(userId, contactId, {
      actorId,
      asOf,
      role: roleCheck.role,
    });
    return NextResponse.json({ success: true, preview });
  } catch (err: unknown) {
    return handleReminderRouteError(err);
  }
}
