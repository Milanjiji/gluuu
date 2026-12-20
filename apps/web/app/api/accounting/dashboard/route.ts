import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { getOwnerDashboard } from "@/lib/accounting/owner-dashboard";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ReportValidationError } from "@/lib/accounting/reports";

const querySchema = z.object({
  period: z.enum(["today", "7d", "month", "fy"]).default("month"),
  asOf: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "asOf must be YYYY-MM-DD")
    .optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(
    ["owner", "accountant", "staff", "cashier"],
    authResult
  );
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const parsed = querySchema.safeParse({
    period: url.searchParams.get("period") || "month",
    asOf: url.searchParams.get("asOf") || undefined,
  });
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Invalid query" },
      { status: 400 }
    );
  }

  try {
    const data = await getOwnerDashboard(
      authResult.businessId,
      authResult.role,
      authResult.actorId,
      {
        period: parsed.data.period,
        asOf: parsed.data.asOf,
      }
    );
    return NextResponse.json({ success: true, ...(data as Record<string, unknown>) });
  } catch (err) {
    if (err instanceof ReportValidationError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    console.error("[accounting/dashboard] GET error:", err);
    return NextResponse.json(
      { success: false, error: "Failed to load dashboard" },
      { status: 500 }
    );
  }
}
