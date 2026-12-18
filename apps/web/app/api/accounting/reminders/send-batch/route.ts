import { NextResponse } from "next/server";
import { z } from "zod";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { sendRemindersBatch } from "@/lib/accounting/reminders";
import { BATCH_MAX_ITEMS, MAX_MESSAGE_LENGTH } from "@/lib/accounting/reminders-config";
import { handleReminderRouteError } from "@/lib/accounting/reminders-http";
import { buildAuditContext } from "@/lib/accounting/audit";

const batchSchema = z.object({
  items: z
    .array(
      z.object({
        contactId: z.string().uuid("Valid contactId is required"),
        messageText: z
          .string()
          .trim()
          .min(1, "Message text is required")
          .max(MAX_MESSAGE_LENGTH),
        expectedAmountDuePaise: z.number().int().nonnegative().optional(),
      })
    )
    .min(1, "Select at least one customer")
    .max(BATCH_MAX_ITEMS, `At most ${BATCH_MAX_ITEMS} reminders per batch`),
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
  const parsed = batchSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid batch request");
  }

  try {
    const batchResult = await sendRemindersBatch(userId, {
      ...parsed.data,
      sentBy: actorId,
      role: roleCheck.role,
      audit: await buildAuditContext(request),
    });
    return NextResponse.json({ success: true, ...batchResult });
  } catch (err: unknown) {
    return handleReminderRouteError(err);
  }
}
