import { NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  formatPlainDate,
  parsePagination,
  requireAuthUser,
  uuidSchema } from "@/lib/accounting/helpers";
import {
  confirmBankCsvImport,
  requireBankOrUpiAccount,
} from "@/lib/accounting/bank-import";
import { handleBankRouteError } from "@/lib/accounting/bank-http";
import { MAX_IMPORT_BYTES } from "@/lib/accounting/bank-config";
import { buildAuditContext } from "@/lib/accounting/audit";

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

const confirmSchema = z.object({
  fileName: z.string().trim().min(1).max(255).optional().default("statement.csv"),
  csvText: z.string().min(1, "CSV content is required"),
  mapping: mappingSchema,
});

export async function GET(
  request: Request,
  context: { params: Promise<{ accountId: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { accountId } = await context.params;
  if (!uuidSchema.safeParse(accountId).success) {
    return badRequest("Invalid accountId");
  }

  try {
    await requireBankOrUpiAccount(userId, accountId);
    const url = new URL(request.url);
    const { page, limit, offset } = parsePagination(url);

    const [countRes, listRes] = await Promise.all([
      query<{ total: string | number }>(
        `SELECT COUNT(*)::int AS total
         FROM accounting_bank_imports
         WHERE user_id = $1 AND account_id = $2 AND deleted_at IS NULL`,
        [userId, accountId]
      ),
      query(
        `SELECT * FROM accounting_bank_imports
         WHERE user_id = $1 AND account_id = $2 AND deleted_at IS NULL
         ORDER BY created_at DESC
         LIMIT $3 OFFSET $4`,
        [userId, accountId, limit, offset]
      ),
    ]);

    const total = Number(countRes.rows[0]?.total || 0);
    return NextResponse.json({
      success: true,
      imports: listRes.rows.map((r) => ({
        ...r,
        date_from: formatPlainDate(r.date_from),
        date_to: formatPlainDate(r.date_to),
      })),
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}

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
  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid import request");
  }

  if (Buffer.byteLength(parsed.data.csvText, "utf8") > MAX_IMPORT_BYTES) {
    return badRequest("CSV file exceeds maximum 5 MB limit");
  }

  try {
    const result = await confirmBankCsvImport(userId, accountId, {
      fileName: parsed.data.fileName,
      csvText: parsed.data.csvText,
      mapping: parsed.data.mapping,
      createdBy: actorId,
      audit: await buildAuditContext(request),
    });

    if (!result.ok) {
      return NextResponse.json(
        {
          success: false,
          error: result.errors[0]?.reason || "CSV import has validation errors",
          errors: result.errors,
          warnings: result.warnings,
        },
        { status: 400 }
      );
    }

    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (err: unknown) {
    return handleBankRouteError(err);
  }
}
