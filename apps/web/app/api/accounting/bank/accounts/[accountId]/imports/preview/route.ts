import { NextResponse } from "next/server";
import { z } from "zod";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import { previewBankCsvImport } from "@/lib/accounting/bank-import";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { MAX_IMPORT_BYTES } from "@/lib/accounting/bank-config";

const mappingSchema = z.object({
  dateColumn: z.string().min(1),
  dateFormat: z.enum([
    "DD/MM/YYYY",
    "DD-MM-YYYY",
    "DD-Mon-YYYY",
    "YYYY-MM-DD",
    "DD/MM/YY",
  ]),
  descriptionColumn: z.string().min(1),
  referenceColumn: z.string().nullable().optional(),
  amountMode: z.enum(["single", "split"]),
  amountColumn: z.string().nullable().optional(),
  withdrawalColumn: z.string().nullable().optional(),
  depositColumn: z.string().nullable().optional(),
  balanceColumn: z.string().nullable().optional(),
});

const previewSchema = z.object({
  csvText: z.string().min(1, "CSV content is required"),
  mapping: mappingSchema.optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId } = await context.params;
  if (!uuidSchema.safeParse(accountId).success) {
    return badRequest("Invalid accountId");
  }

  const body = await request.json().catch(() => null);
  const parsed = previewSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid CSV preview request");
  }

  if (Buffer.byteLength(parsed.data.csvText, "utf8") > MAX_IMPORT_BYTES) {
    return badRequest("CSV file exceeds maximum 5 MB limit");
  }

  try {
    const preview = await previewBankCsvImport(userId, accountId, parsed.data);
    return NextResponse.json({ success: true, ...preview });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
