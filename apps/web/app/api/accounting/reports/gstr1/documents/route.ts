import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getGstr1Documents,
  type Gstr1DocumentSection,
} from "@/lib/accounting/gst-reports";
import { badRequest, requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ReportValidationError } from "@/lib/accounting/reports";

const sectionSchema = z.enum(["b2b", "b2cl", "b2cs", "cdnr", "cdnur"]);

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const rawSection = url.searchParams.get("section")?.trim() || "b2b";
  const parsedSection = sectionSchema.safeParse(rawSection);
  if (!parsedSection.success) {
    return badRequest("Invalid section (expected b2b, b2cl, b2cs, cdnr, or cdnur)");
  }

  const from = url.searchParams.get("from")?.trim() || undefined;
  const to = url.searchParams.get("to")?.trim() || undefined;
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") || "1", 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt(url.searchParams.get("pageSize") || "25", 10) || 25)
  );

  try {
    const data = await getGstr1Documents(userId, {
      from,
      to,
      section: parsedSection.data as Gstr1DocumentSection,
      page,
      pageSize,
    });
    return NextResponse.json({ success: true, ...data });
  } catch (err: unknown) {
    if (err instanceof ReportValidationError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    throw err;
  }
}
