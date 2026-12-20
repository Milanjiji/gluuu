import { NextResponse } from "next/server";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { lookupPosItems } from "@/lib/accounting/pos";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "cashier"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const q = url.searchParams.get("q") || "";
  const barcode = url.searchParams.get("barcode") || "";
  const page = Math.max(1, Number(url.searchParams.get("page") || "1") || 1);

  const items = await lookupPosItems(authResult.businessId, { q, barcode, page });
  return NextResponse.json({ success: true, items });
}
