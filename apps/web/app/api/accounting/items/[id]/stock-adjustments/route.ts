import { NextResponse } from "next/server";
import { z } from "zod";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { parseValidDate, ReportValidationError } from "@/lib/accounting/reports";
import {
  createStockAdjustment,
  localTodayIso,
  StockValidationError,
} from "@/lib/accounting/stock";
import { withTransaction } from "@/lib/db";

const adjustmentSchema = z.object({
  quantity: z.union([z.number().finite(), z.string().trim().min(1)]),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "date must be YYYY-MM-DD")
    .optional(),
  note: optionalTrimmedString,
  allow_negative: z.boolean().optional().default(false),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return badRequest("Invalid item id");
  }

  const body = await request.json().catch(() => null);
  const parsed = adjustmentSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid adjustment payload");
  }

  try {
    const date = parseValidDate(parsed.data.date || localTodayIso(), "date");
    const result = await withTransaction((client) =>
      createStockAdjustment(client, {
        userId,
        itemId: id,
        quantity: parsed.data.quantity,
        date,
        note: parsed.data.note ?? null,
        allowNegative: parsed.data.allow_negative,
      })
    );

    return NextResponse.json(
      {
        success: true,
        movement_id: result.movementId,
        stock_qty: result.stockQty,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof ReportValidationError) {
      return badRequest(err.message);
    }
    if (err instanceof StockValidationError) {
      if (err.status === 404) return notFound("Item");
      return badRequest(err.message);
    }
    throw err;
  }
}
