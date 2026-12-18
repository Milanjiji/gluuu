import { NextResponse } from "next/server";
import { z } from "zod";
import {
  ACCOUNT_SUBTYPES,
  ACCOUNT_TYPES,
  accountHasPostings,
  type AccountingAccount } from "@/lib/accounting/chart";
import {
  badRequest,
  notFound,
  optionalTrimmedString,
  requireAuthUser,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";

const updateAccountSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, "Account code cannot be empty")
    .max(20, "Account code must be at most 20 characters")
    .optional(),
  name: z
    .string()
    .trim()
    .min(1, "Account name cannot be empty")
    .max(120, "Account name must be at most 120 characters")
    .optional(),
  type: z.enum(ACCOUNT_TYPES).optional(),
  subtype: z.enum(ACCOUNT_SUBTYPES).nullable().optional(),
  parent_id: uuidSchema.nullable().optional(),
  is_active: z.boolean().optional(),
  system_key: z.string().nullable().optional(),
  description: optionalTrimmedString,
});

async function hasParentCycle(
  userId: string,
  accountId: string,
  candidateParentId: string
): Promise<boolean> {
  let currentId: string | null = candidateParentId;
  const visited = new Set<string>([accountId]);

  while (currentId) {
    if (visited.has(currentId)) {
      return true;
    }
    visited.add(currentId);
    const res: { rows: Array<{ parent_id: string | null }> } = await query<{
      parent_id: string | null;
    }>(
      `SELECT parent_id
       FROM accounting_accounts
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       LIMIT 1`,
      [currentId, userId]
    );
    currentId = res.rows[0]?.parent_id ?? null;
  }

  return false;
}

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid account id");

  const res = await query<AccountingAccount>(
    `SELECT *
     FROM accounting_accounts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );

  if (!res.rows[0]) return notFound("Account");

  return NextResponse.json({
    success: true,
    account: res.rows[0],
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid account id");

  const body = await request.json().catch(() => null);
  const parsed = updateAccountSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid account update");
  }

  const d = parsed.data;

  const existingRes = await query<AccountingAccount>(
    `SELECT *
     FROM accounting_accounts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );
  const existing = existingRes.rows[0];
  if (!existing) return notFound("Account");

  if (existing.is_system) {
    if (d.code !== undefined && d.code !== existing.code) {
      return badRequest("System accounts cannot change code");
    }
    if (d.type !== undefined && d.type !== existing.type) {
      return badRequest("System accounts cannot change type");
    }
    if (d.system_key !== undefined && d.system_key !== existing.system_key) {
      return badRequest("System accounts cannot change system_key");
    }
    if (d.is_active === false) {
      return badRequest("System accounts cannot be deactivated");
    }
    if (d.parent_id !== undefined && d.parent_id !== existing.parent_id) {
      return badRequest("System accounts cannot change parent account");
    }
  } else {
    if (d.system_key !== undefined && d.system_key !== null) {
      return badRequest("Custom accounts cannot set system_key");
    }
    if (d.is_active === false) {
      const ownerCheck = await requireRole(["owner"], authResult);
      if (!ownerCheck.ok) return forbiddenResponse();

      if (await accountHasPostings(id)) {
        return NextResponse.json(
          {
            success: false,
            error: "This account has postings and cannot be deactivated",
          },
          { status: 409 }
        );
      }
    }

    const effectiveType = d.type ?? existing.type;
    const effectiveParentId =
      d.parent_id !== undefined ? d.parent_id : existing.parent_id;

    if (d.type !== undefined && d.type !== existing.type) {
      const childRes = await query<{ id: string }>(
        `SELECT id FROM accounting_accounts
         WHERE parent_id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [id, userId]
      );
      if (childRes.rows[0]) {
        return badRequest("Cannot change type while child accounts reference this account");
      }
    }

    if (effectiveParentId) {
      if (effectiveParentId === id) {
        return badRequest("An account cannot be its own parent");
      }
      const parentRes = await query<{ id: string; type: string }>(
        `SELECT id, type
         FROM accounting_accounts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [effectiveParentId, userId]
      );
      const parent = parentRes.rows[0];
      if (!parent) {
        return badRequest("Parent account not found");
      }
      if (parent.type !== effectiveType) {
        return badRequest("Parent account must have the same type");
      }
      if (await hasParentCycle(userId, id, effectiveParentId)) {
        return badRequest("Parent chain cannot contain a cycle");
      }
    }
  }

  if (d.code !== undefined && d.code !== existing.code) {
    const dupCodeRes = await query<{ id: string }>(
      `SELECT id FROM accounting_accounts
       WHERE user_id = $1 AND code = $2 AND id <> $3 AND deleted_at IS NULL
       LIMIT 1`,
      [userId, d.code, id]
    );
    if (dupCodeRes.rows[0]) {
      return NextResponse.json(
        { success: false, error: "An account with this code already exists" },
        { status: 409 }
      );
    }
  }

  if (d.name !== undefined && d.name.toLowerCase() !== existing.name.toLowerCase()) {
    const dupNameRes = await query<{ id: string }>(
      `SELECT id FROM accounting_accounts
       WHERE user_id = $1 AND lower(name) = lower($2) AND id <> $3 AND deleted_at IS NULL
       LIMIT 1`,
      [userId, d.name, id]
    );
    if (dupNameRes.rows[0]) {
      return NextResponse.json(
        { success: false, error: "An account with this name already exists" },
        { status: 409 }
      );
    }
  }

  const sets: string[] = [];
  const params: unknown[] = [id, userId];
  const pushField = (col: string, val: unknown) => {
    params.push(val);
    sets.push(`${col} = $${params.length}`);
  };

  if (!existing.is_system) {
    if (d.code !== undefined) pushField("code", d.code);
    if (d.type !== undefined) pushField("type", d.type);
    if (d.subtype !== undefined) pushField("subtype", d.subtype);
    if (d.parent_id !== undefined) pushField("parent_id", d.parent_id);
    if (d.is_active !== undefined) pushField("is_active", d.is_active);
  }
  if (d.name !== undefined) pushField("name", d.name);
  if (d.description !== undefined) pushField("description", d.description);

  if (sets.length === 0) {
    return NextResponse.json({ success: true, account: existing });
  }

  sets.push("updated_at = NOW()");

  const updated = await withTransaction(async (client) => {
    const u = await client.query<AccountingAccount>(
    `UPDATE accounting_accounts
     SET ${sets.join(", ")}
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     RETURNING *`,
    params
  );

    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "account.update", entityType: "account", entityId: id, entityLabel: existing.name, before: { ...existing }, after: { ...u.rows[0] } });
    return u;
  });

  return NextResponse.json({
    success: true,
    account: updated.rows[0],
  });
}

export async function DELETE(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid account id");

  const existingRes = await query<AccountingAccount>(
    `SELECT *
     FROM accounting_accounts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [id, userId]
  );
  const existing = existingRes.rows[0];
  if (!existing) return notFound("Account");

  if (existing.is_system) {
    return badRequest("System accounts cannot be deleted");
  }

  if (await accountHasPostings(id)) {
    return NextResponse.json(
      {
        success: false,
        error: "This account has postings and can only be deactivated",
      },
      { status: 409 }
    );
  }

  await withTransaction(async (client) => {
    await client.query(
      `UPDATE accounting_accounts SET deleted_at = NOW(), updated_at = NOW() WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
      [id, userId]
    );
    await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "account.delete", entityType: "account", entityId: id, entityLabel: existing.name, before: { ...existing }, summary: `Account ${existing.name} deleted` });
  });

  return NextResponse.json({ success: true });
}
