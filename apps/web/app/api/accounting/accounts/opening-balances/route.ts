import { NextResponse } from "next/server";
import { z } from "zod";
import { withTransaction, query } from "@/lib/db";
import { badRequest, requireAuthUser, uuidSchema } from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import {
  buildAccountOpeningPosting,
  getOpeningBalanceDate,
  repostSource,
} from "@/lib/accounting/postings";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const saveOpeningBalancesSchema = z.object({
  balances: z
    .array(
      z.object({
        account_id: uuidSchema,
        amount: z.union([z.number().finite().min(0), z.string().trim().min(1)]),
        side: z.enum(["debit", "credit"]),
      })
    )
    .min(1),
});

export async function GET(request?: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const [accountsRes, liveOpeningRes] = await Promise.all([
    query<{
      id: string;
      code: string;
      name: string;
      type: string;
      subtype: string | null;
      system_key: string | null;
    }>(
      `SELECT id, code, name, type, subtype, system_key
       FROM accounting_accounts
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND is_active = TRUE
         AND type IN ('asset', 'liability')
         AND COALESCE(system_key, '') NOT IN (
           'accounts_receivable', 'accounts_payable',
           'gst_input_cgst', 'gst_input_sgst', 'gst_input_igst',
           'gst_output_cgst', 'gst_output_sgst', 'gst_output_igst'
         )
       ORDER BY code ASC`,
      [userId]
    ),
    query<{
      source_id: string;
      debit_paise: string | number;
      credit_paise: string | number;
    }>(
      `SELECT e.source_id, l.debit_paise, l.credit_paise
       FROM accounting_ledger_entries e
       INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id AND l.account_id = e.source_id
       WHERE e.user_id = $1
         AND e.source_type = 'opening_balance'
         AND e.reversed_by_entry_id IS NULL
         AND e.source_id IS NOT NULL`,
      [userId]
    ),
  ]);

  const liveMap = new Map<string, { amount: string; side: "debit" | "credit" }>();
  for (const row of liveOpeningRes.rows) {
    const d = Number(row.debit_paise);
    const c = Number(row.credit_paise);
    if (d > 0) liveMap.set(row.source_id, { amount: fromPaise(d), side: "debit" });
    else if (c > 0) liveMap.set(row.source_id, { amount: fromPaise(c), side: "credit" });
  }

  return NextResponse.json({
    success: true,
    accounts: accountsRes.rows.map((a) => {
      const existing = liveMap.get(a.id);
      return {
        ...a,
        opening_amount: existing?.amount ?? "0.00",
        opening_side:
          existing?.side ?? (a.type === "asset" ? "debit" : "credit"),
      };
    }),
  });
}

export async function PUT(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = saveOpeningBalancesSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid opening balances");
  }

  try {
    await withTransaction(async (client) => {
      const entryDate = await getOpeningBalanceDate(client, userId);
      const ids = parsed.data.balances.map((b) => b.account_id);
      const accRes = await client.query<{
        id: string;
        name: string;
        type: string;
        is_active: boolean;
      }>(
        `SELECT id, name, type, is_active
         FROM accounting_accounts
         WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
        [ids, userId]
      );
      const accMap = new Map(accRes.rows.map((r) => [r.id, r]));

      for (const item of parsed.data.balances) {
        const acc = accMap.get(item.account_id);
        if (!acc) {
          throw new LedgerValidationError("Account not found", 404);
        }
        if (!acc.is_active) {
          throw new LedgerValidationError(`Account ${acc.name} is inactive`, 400);
        }
        if (acc.type !== "asset" && acc.type !== "liability") {
          throw new LedgerValidationError(
            "Own-account opening balances only apply to asset or liability accounts",
            400
          );
        }

        const amountPaise = toPaise(item.amount);
        if (amountPaise < 0) {
          throw new LedgerValidationError("Opening balance cannot be negative", 400);
        }

        const posting = buildAccountOpeningPosting({
          entryDate,
          accountId: acc.id,
          accountName: acc.name,
          side: item.side,
          amountPaise,
          createdBy: actorId,
        });

        await repostSource(client, {
          userId,
          sourceType: "opening_balance",
          sourceId: acc.id,
          newPosting: posting,
          reversalDate: entryDate,
        });
        await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "opening_balance.set", entityType: "account", entityId: acc.id, entityLabel: acc.name, summary: `Opening balance set for ${acc.name}`, after: { account_id: acc.id, amount_paise: String(amountPaise), side: item.side } });
      }
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'account', entityLabel: null, reason: 'Blocked save in locked period (account)' });
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerImbalanceError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.statusCode }
      );
    }
    throw err;
  }
}
