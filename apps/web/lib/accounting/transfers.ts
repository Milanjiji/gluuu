import type { PoolClient } from "pg";
import { postEntry } from "@/lib/accounting/ledger";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import {
  buildTransferPosting,
  isAfterTomorrow,
  validateCashBankUpiAccount,
} from "@/lib/accounting/postings";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";

function formatPlainDate(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, "0");
    const d = String(val.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  return String(val).slice(0, 10);
}

function serializeTransfer(row: Record<string, unknown>) {
  return {
    ...row,
    transfer_date: formatPlainDate(row.transfer_date) ?? row.transfer_date,
    amount: fromPaiseNumber(toPaise((row.amount as string | number) ?? 0)),
  };
}

export interface CreateTransferTxInput {
  from_account_id: string;
  to_account_id: string;
  amount: number | string;
  transfer_date?: string;
  notes?: string | null;
}

export type CreateTransferTxResult =
  | { transfer: ReturnType<typeof serializeTransfer> & { id: string }; entryId: string }
  | { error: string; status: 400 | 404 };

export async function createTransferInTx(
  client: PoolClient,
  params: {
    userId: string;
    data: CreateTransferTxInput;
    afterWriteHook?: (client: PoolClient, transferId: string) => Promise<void>;
    audit?: AuditContext | null;
  }
): Promise<CreateTransferTxResult> {
  const { userId, data: d, afterWriteHook, audit = null } = params;

  if (d.from_account_id === d.to_account_id) {
    return { error: "Source and destination accounts must be different", status: 400 };
  }

  let amountPaise: number;
  try {
    amountPaise = toPaise(d.amount);
  } catch (err: unknown) {
    return {
      error: err instanceof Error ? err.message : "Invalid amount",
      status: 400,
    };
  }
  if (amountPaise <= 0) {
    return { error: "Amount must be greater than 0", status: 400 };
  }

  const now = new Date();
  const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(now.getDate()).padStart(2, "0")}`;
  const transferDate = d.transfer_date || localToday;
  if (isAfterTomorrow(transferDate)) {
    return {
      error: "Transfer date cannot be in the future (after tomorrow)",
      status: 400,
    };
  }

  const fromAcc = await validateCashBankUpiAccount(client, {
    userId,
    accountId: d.from_account_id,
  });
  if ("error" in fromAcc) return fromAcc;

  const toAcc = await validateCashBankUpiAccount(client, {
    userId,
    accountId: d.to_account_id,
  });
  if ("error" in toAcc) return toAcc;

  const res = await client.query<{ id: string; [key: string]: unknown }>(
    `INSERT INTO accounting_transfers (
       user_id, from_account_id, to_account_id, amount, transfer_date, notes
     )
     VALUES ($1, $2, $3, $4, $5::date, $6)
     RETURNING *`,
    [
      userId,
      d.from_account_id,
      d.to_account_id,
      fromPaise(amountPaise),
      transferDate,
      d.notes ?? null,
    ]
  );
  const transfer = res.rows[0];

  const posting = buildTransferPosting({
    transferDate,
    fromAccountId: fromAcc.id,
    fromAccountName: fromAcc.name,
    toAccountId: toAcc.id,
    toAccountName: toAcc.name,
    amountPaise,
    notes: d.notes ?? null,
    createdBy: audit ? audit.actorUserId : userId,
  });

  const entryId = await postEntry(client, {
    ...posting,
    userId,
    sourceType: "transfer",
    sourceId: transfer.id,
  });

  await recordAudit(client, {
    userId, actor: audit,
    action: "transfer.create", entityType: "transfer", entityId: transfer.id,
    entityLabel: `Transfer Rs ${fromPaise(amountPaise)}`,
    summary: `Transfer of Rs ${fromPaise(amountPaise)} recorded`,
    after: { ...transfer },
    related: { ledger_entry_ids: [entryId] },
  });
  if (afterWriteHook) {
    await afterWriteHook(client, transfer.id);
  }

  return {
    transfer: {
      ...serializeTransfer({
        ...transfer,
        from_account_name: fromAcc.name,
        to_account_name: toAcc.name,
      }),
      id: transfer.id,
    },
    entryId,
  };
}
