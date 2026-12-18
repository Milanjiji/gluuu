import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ACCOUNT_SUBTYPES,
  ACCOUNT_TYPES,
  listAccounts,
  SUBTYPES_BY_TYPE,
  type AccountType } from "@/lib/accounting/chart";
import {
  badRequest,
  optionalTrimmedString,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";

const createAccountSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Account code is required")
    .max(20, "Account code must be at most 20 characters"),
  name: z
    .string()
    .trim()
    .min(1, "Account name is required")
    .max(120, "Account name must be at most 120 characters"),
  type: z.enum(ACCOUNT_TYPES),
  subtype: z.enum(ACCOUNT_SUBTYPES).nullable().optional(),
  parent_id: uuidSchema.nullable().optional(),
  description: optionalTrimmedString,
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const rawType = url.searchParams.get("type")?.trim() || "";
  const rawActive = url.searchParams.get("active")?.trim() || "";
  const q = url.searchParams.get("q")?.trim() || "";

  let typeFilter: AccountType | undefined;
  if (rawType) {
    if (!(ACCOUNT_TYPES as readonly string[]).includes(rawType)) {
      return badRequest("Invalid account type");
    }
    typeFilter = rawType as AccountType;
  }

  let activeFilter: boolean | undefined;
  if (rawActive) {
    if (rawActive === "true") activeFilter = true;
    else if (rawActive === "false") activeFilter = false;
    else return badRequest("Invalid active filter (expected true or false)");
  }

  const accounts = await listAccounts(userId, {
    type: typeFilter,
    active: activeFilter,
    q: q || undefined,
  });

  return NextResponse.json({
    success: true,
    accounts,
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createAccountSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid account data");
  }

  const d = parsed.data;

  if (d.parent_id) {
    const parentRes = await query<{ id: string; type: string }>(
      `SELECT id, type
       FROM accounting_accounts
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [d.parent_id, userId]
    );
    const parent = parentRes.rows[0];
    if (!parent) {
      return badRequest("Parent account not found");
    }
    if (parent.type !== d.type) {
      return badRequest("Parent account must have the same type");
    }
  }

  const dupCodeRes = await query<{ id: string }>(
    `SELECT id FROM accounting_accounts
     WHERE user_id = $1 AND code = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [userId, d.code]
  );
  if (dupCodeRes.rows[0]) {
    return NextResponse.json(
      { success: false, error: "An account with this code already exists" },
      { status: 409 }
    );
  }

  const dupNameRes = await query<{ id: string }>(
    `SELECT id FROM accounting_accounts
     WHERE user_id = $1 AND lower(name) = lower($2) AND deleted_at IS NULL
     LIMIT 1`,
    [userId, d.name]
  );
  if (dupNameRes.rows[0]) {
    return NextResponse.json(
      { success: false, error: "An account with this name already exists" },
      { status: 409 }
    );
  }

  const effectiveSubtype =
    d.subtype ?? (d.type === "expense" ? "operating_expense" : "other");
  if (!SUBTYPES_BY_TYPE[d.type].includes(effectiveSubtype)) {
    return badRequest(`Subtype "${effectiveSubtype}" is not valid for ${d.type} accounts`);
  }

  const res = await withTransaction(async (client) => {
    const r = await client.query(
    `INSERT INTO accounting_accounts (
       user_id, code, name, type, subtype, parent_id,
       system_key, is_system, is_active, description
     )
     VALUES ($1, $2, $3, $4, $5, $6, NULL, FALSE, TRUE, $7)
     RETURNING *`,
    [
      userId,
      d.code,
      d.name,
      d.type,
      effectiveSubtype,
      d.parent_id ?? null,
      d.description ?? null,
    ]
  );
    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "account.create", entityType: "account", entityId: r.rows[0].id, entityLabel: d.name, after: { ...r.rows[0] }, summary: `Account ${d.name} created` });
    return r;
  });

  return NextResponse.json(
    { success: true, account: res.rows[0] },
    { status: 201 }
  );
}
