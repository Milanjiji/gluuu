import { NextResponse } from "next/server";
import { z } from "zod";
import { getPartyStatement } from "@/lib/accounting/aging";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ReportValidationError } from "@/lib/accounting/reports";

const sideSchema = z.enum(["receivable", "payable"]);

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const sideParsed = sideSchema.safeParse(url.searchParams.get("side")?.trim() || "");
  if (!sideParsed.success) {
    return badRequest("side must be 'receivable' or 'payable'");
  }
  const contactId = url.searchParams.get("contactId")?.trim() || "";
  if (!uuidSchema.safeParse(contactId).success) {
    return badRequest("Valid contactId is required");
  }
  const from = url.searchParams.get("from")?.trim() || undefined;
  const to = url.searchParams.get("to")?.trim() || undefined;
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt(url.searchParams.get("pageSize") || "50", 10) || 50)
  );

  try {
    const data = await getPartyStatement(userId, {
      side: sideParsed.data,
      contactId,
      from,
      to,
      page,
      pageSize,
    });
    return NextResponse.json({ success: true, ...data });
  } catch (err: unknown) {
    if (err instanceof ReportValidationError) {
      const status = err.message === "Contact not found" ? 404 : 400;
      return NextResponse.json({ success: false, error: err.message }, { status });
    }
    throw err;
  }
}
