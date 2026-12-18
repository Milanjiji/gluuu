import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { sendReminder } from "@/lib/accounting/reminders";
import { MAX_MESSAGE_LENGTH } from "@/lib/accounting/reminders-config";
import { handleReminderRouteError } from "@/lib/accounting/reminders-http";
import { buildAuditContext } from "@/lib/accounting/audit";

const sendSchema = z.object({
  contactId: z.string().uuid("Valid contactId is required"),
  messageText: z.string().trim().min(1, "Message text is required").max(MAX_MESSAGE_LENGTH),
  asOf: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "asOf must be YYYY-MM-DD")
    .optional(),
  whatsappAccountId: z.string().trim().min(1).optional(),
  force: z.boolean().optional().default(false),
  confirmQuietHours: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid reminder request");
  }

  try {
    const result = await sendReminder(userId, {
      ...parsed.data,
      sentBy: actorId,
      role: roleCheck.role,
      audit: await buildAuditContext(request),
    });
    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          error: result.error,
          logId: result.logId,
          status: result.status,
          maskedPhone: result.maskedPhone,
        },
        { status: 502 }
      );
    }
    return NextResponse.json({ success: true, result });
  } catch (err: unknown) {
    return handleReminderRouteError(err);
  }
}
