import { NextResponse } from "next/server";
import { z } from "zod";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { previewNextDates } from "@/lib/accounting/recurrence";

const previewSchema = z.object({
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "start_date must be YYYY-MM-DD"),
  frequency_unit: z.enum(["day", "week", "month", "year"]),
  frequency_interval: z.number().int().min(1).max(366),
  end_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "end_date must be YYYY-MM-DD")
    .nullable()
    .optional()
    .default(null),
  max_occurrences: z.number().int().min(1).nullable().optional().default(null),
});

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = previewSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid preview parameters");
  }

  const d = parsed.data;
  if (d.end_date && d.end_date < d.start_date) {
    return badRequest("end_date must be on or after start_date");
  }

  const anchorDay = Number(d.start_date.slice(8, 10));
  const dates = previewNextDates(
    {
      start_date: d.start_date,
      frequency_unit: d.frequency_unit,
      frequency_interval: d.frequency_interval,
      anchor_day: anchorDay,
      end_date: d.end_date,
      max_occurrences: d.max_occurrences,
    },
    12
  );

  return NextResponse.json({
    success: true,
    dates,
  });
}
