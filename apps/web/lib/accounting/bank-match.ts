import type { PoolClient } from "pg";
import { query, withTransaction } from "@/lib/db";
import {
  HIGH_CONFIDENCE_DAYS,
  MATCH_WINDOW_DAYS,
} from "@/lib/accounting/bank-config";
import {
  BankError,
  getBankAccountSettings,
  requireBankOrUpiAccount,
} from "@/lib/accounting/bank-import";
import {
  daysBetweenYmd,
  detectVoidedPairLineIds,
  findGroupSuggestions,
  scoreSingleCandidate,
  type SuggestionLedgerCandidate,
  validateMatchSums,
  type VoidedPairCandidate,
} from "@/lib/accounting/bank-match-math";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import { createExpenseInTx } from "@/lib/accounting/expenses";
import { postEntry } from "@/lib/accounting/ledger";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import { createPaymentInTx } from "@/lib/accounting/payments";
import { createTransferInTx } from "@/lib/accounting/transfers";

export {
  detectVoidedPairLineIds,
  findGroupSuggestions,
  scoreSingleCandidate,
  validateMatchSums,
};
export type { SuggestionLedgerCandidate, VoidedPairCandidate };

export async function createBankMatchInTx(
  client: PoolClient,
  params: {
    userId: string;
    accountId: string;
    kind: "manual" | "suggested" | "created";
    statementLineIds: string[];
    ledgerLineIds: string[];
    createdBy: string;
    audit?: AuditContext | null;
  }
) {
  const { userId, accountId, kind, statementLineIds, ledgerLineIds, createdBy } =
    params;

  if (statementLineIds.length === 0 || ledgerLineIds.length === 0) {
    throw new BankError(
      "At least one statement line and one ledger line are required",
      400
    );
  }

  await requireBankOrUpiAccount(userId, accountId, client);
  const settings = await getBankAccountSettings(userId, accountId, client);
  if (!settings) {
    throw new BankError(
      "Set up bank reconciliation start date and opening balance first.",
      400
    );
  }

  const stmtRes = await client.query<{
    id: string;
    amount_paise: string;
    match_id: string | null;
    reconciliation_id: string | null;
  }>(
    `SELECT id, amount_paise::text, match_id, reconciliation_id
     FROM accounting_bank_statement_lines
     WHERE id = ANY($1::uuid[])
       AND user_id = $2
       AND account_id = $3
       AND deleted_at IS NULL
     FOR UPDATE`,
    [statementLineIds, userId, accountId]
  );

  if (stmtRes.rows.length !== new Set(statementLineIds).size) {
    throw new BankError("One or more statement lines not found", 404);
  }
  for (const r of stmtRes.rows) {
    if (r.reconciliation_id) {
      throw new BankError(
        "Statement line is already inside a completed reconciliation",
        409
      );
    }
    if (r.match_id) {
      throw new BankError("One or more statement lines are already matched", 409);
    }
  }

  const ledRes = await client.query<{
    id: string;
    signed_paise: string;
    entry_date: string;
    entry_id: string;
  }>(
    `SELECT l.id,
            (l.debit_paise - l.credit_paise)::bigint::text AS signed_paise,
            e.entry_date::text AS entry_date,
            e.id AS entry_id
     FROM accounting_ledger_lines l
     INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
     WHERE l.id = ANY($1::uuid[])
       AND l.user_id = $2
       AND l.account_id = $3`,
    [ledgerLineIds, userId, accountId]
  );

  if (ledRes.rows.length !== new Set(ledgerLineIds).size) {
    throw new BankError("One or more ledger lines not found for this account", 404);
  }
  for (const l of ledRes.rows) {
    if (l.entry_date.slice(0, 10) <= settings.startDate) {
      throw new BankError(
        `Ledger line dated ${l.entry_date.slice(0, 10)} is on or before reconciliation start date ${settings.startDate}`,
        400
      );
    }
  }

  const stmtTotal = stmtRes.rows.reduce((s, r) => s + Number(r.amount_paise), 0);
  const ledgerTotal = ledRes.rows.reduce((s, r) => s + Number(r.signed_paise), 0);
  const sumCheck = validateMatchSums(stmtTotal, ledgerTotal);
  if (!sumCheck.ok) {
    throw new BankError(sumCheck.error, 400);
  }

  const mRes = await client.query<{ id: string }>(
    `INSERT INTO accounting_bank_matches (user_id, account_id, kind, created_by)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [userId, accountId, kind, createdBy]
  );
  const matchId = mRes.rows[0].id;

  await client.query(
    `UPDATE accounting_bank_statement_lines
     SET match_id = $1
     WHERE id = ANY($2::uuid[])`,
    [matchId, statementLineIds]
  );

  try {
    for (const lid of Array.from(new Set(ledgerLineIds))) {
      await client.query(
        `INSERT INTO accounting_bank_match_ledger_lines (match_id, user_id, account_id, ledger_line_id)
         VALUES ($1, $2, $3, $4)`,
        [matchId, userId, accountId, lid]
      );
    }
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr.code === "23505") {
      throw new BankError(
        "One of these transactions was just matched by someone else.",
        409
      );
    }
    throw err;
  }

  await recordAudit(client, { userId, actor: params.audit ?? null, action: kind === "manual" ? "bank.match_created" : "bank.match_accepted", entityType: "bank_match", entityId: matchId, summary: `Matched ${statementLineIds.length} statement line(s)`, after: { kind, statement_line_ids: statementLineIds, ledger_line_ids: ledgerLineIds }, related: { account_id: accountId, ledger_entry_ids: Array.from(new Set(ledRes.rows.map((r) => r.entry_id))) } });
  return { matchId, stmtTotalPaise: stmtTotal };
}

export async function removeBankMatch(
  userId: string,
  accountId: string,
  matchId: string,
  audit?: AuditContext | null
) {
  return withTransaction(async (client) => {
    await requireBankOrUpiAccount(userId, accountId, client);

    const mRes = await client.query<Record<string, unknown> & {
      id: string;
      removed_at: string | null;
      reconciliation_id: string | null;
    }>(
      `SELECT *, removed_at, reconciliation_id
       FROM accounting_bank_matches
       WHERE id = $1 AND user_id = $2 AND account_id = $3
       FOR UPDATE`,
      [matchId, userId, accountId]
    );
    const m = mRes.rows[0];
    if (!m || m.removed_at) {
      throw new BankError("Match not found", 404);
    }
    if (m.reconciliation_id) {
      throw new BankError(
        "Cannot unmatch items inside a completed reconciliation",
        409
      );
    }

    await client.query(
      `DELETE FROM accounting_bank_match_ledger_lines WHERE match_id = $1`,
      [matchId]
    );
    await client.query(
      `UPDATE accounting_bank_statement_lines SET match_id = NULL WHERE match_id = $1`,
      [matchId]
    );
    await client.query(
      `UPDATE accounting_bank_matches SET removed_at = NOW() WHERE id = $1`,
      [matchId]
    );
    await recordAudit(client, { userId, actor: audit ?? null, action: "bank.match_removed", entityType: "bank_match", entityId: matchId, before: { ...m }, summary: "Bank match removed" });

    return { ok: true as const };
  });
}

export async function suggestMatchesForStatementLines(
  userId: string,
  accountId: string,
  statementLineIds: string[]
) {
  if (statementLineIds.length === 0) return {};
  if (statementLineIds.length > 100) {
    throw new BankError("Maximum 100 statement lines per suggestion request", 400);
  }

  await requireBankOrUpiAccount(userId, accountId);
  const settings = await getBankAccountSettings(userId, accountId);
  if (!settings) return {};

  const stmtRes = await query<{
    id: string;
    line_date: string;
    description: string;
    reference: string | null;
    amount_paise: string;
  }>(
    `SELECT id, line_date::text AS line_date, description, reference, amount_paise::text
     FROM accounting_bank_statement_lines
     WHERE id = ANY($1::uuid[])
       AND user_id = $2
       AND account_id = $3
       AND deleted_at IS NULL
       AND match_id IS NULL`,
    [statementLineIds, userId, accountId]
  );

  if (stmtRes.rows.length === 0) return {};

  let minDate = stmtRes.rows[0].line_date.slice(0, 10);
  let maxDate = minDate;
  for (const s of stmtRes.rows) {
    const d = s.line_date.slice(0, 10);
    if (d < minDate) minDate = d;
    if (d > maxDate) maxDate = d;
  }

  const addDays = (iso: string, delta: number) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
  };
  const winFrom = addDays(minDate, -MATCH_WINDOW_DAYS);
  const winTo = addDays(maxDate, MATCH_WINDOW_DAYS);

  const candRes = await query<{
    id: string;
    entry_id: string;
    entry_number: string;
    entry_date: string;
    voucher_type: string;
    source_type: string;
    source_id: string | null;
    narration: string;
    contact_name: string | null;
    signed_paise: string;
    reverses_entry_id: string | null;
    reversed_by_entry_id: string | null;
  }>(
    `SELECT l.id,
            l.entry_id,
            e.entry_number::text AS entry_number,
            e.entry_date::text AS entry_date,
            e.voucher_type,
            e.source_type,
            e.source_id,
            e.narration,
            c.name AS contact_name,
            (l.debit_paise - l.credit_paise)::bigint::text AS signed_paise,
            e.reverses_entry_id,
            e.reversed_by_entry_id
     FROM accounting_ledger_lines l
     INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
     LEFT JOIN accounting_contacts c ON c.id = l.contact_id
     LEFT JOIN accounting_bank_match_ledger_lines mll ON mll.ledger_line_id = l.id
     WHERE l.user_id = $1
       AND l.account_id = $2
       AND e.entry_date > $3::date
       AND e.entry_date >= $4::date
       AND e.entry_date <= $5::date
       AND mll.id IS NULL
     ORDER BY e.entry_date ASC, e.entry_number ASC`,
    [userId, accountId, settings.startDate, winFrom, winTo]
  );

  const voidedSet = detectVoidedPairLineIds(
    candRes.rows.map((r) => ({
      id: r.id,
      entryId: r.entry_id,
      reversesEntryId: r.reverses_entry_id,
      reversedByEntryId: r.reversed_by_entry_id,
      isMatched: false,
    }))
  );

  const candidates: SuggestionLedgerCandidate[] = candRes.rows
    .filter((r) => !voidedSet.has(r.id))
    .map((r) => ({
      id: r.id,
      entryId: r.entry_id,
      entryNumber: r.entry_number,
      entryDate: r.entry_date.slice(0, 10),
      voucherType: r.voucher_type,
      sourceType: r.source_type,
      sourceId: r.source_id,
      narration: r.narration,
      contactName: r.contact_name,
      signedPaise: Number(r.signed_paise),
    }));

  const out: Record<
    string,
    Array<{
      confidence: "high" | "medium" | "low";
      ledgerLines: Array<{
        id: string;
        entryNumber: string;
        entryDate: string;
        narration: string;
        contactName: string | null;
        amount: string;
      }>;
    }>
  > = {};

  for (const s of stmtRes.rows) {
    const stmtDate = s.line_date.slice(0, 10);
    const stmtAmount = Number(s.amount_paise);
    const inWindow = candidates.filter(
      (c) => daysBetweenYmd(stmtDate, c.entryDate) <= MATCH_WINDOW_DAYS
    );
    const exactSingles = inWindow
      .filter((c) => c.signedPaise === stmtAmount)
      .map((c) => ({
        candidate: c,
        ...scoreSingleCandidate(
          {
            lineDate: stmtDate,
            description: s.description,
            reference: s.reference,
            amountPaise: stmtAmount,
          },
          c
        ),
      }))
      .sort((a, b) => b.score - a.score);

    const suggestions: (typeof out)[string] = [];
    const highSingles = exactSingles.filter(
      (x) => x.dateDiff <= HIGH_CONFIDENCE_DAYS
    );

    for (const item of exactSingles.slice(0, 3)) {
      const confidence: "high" | "medium" | "low" =
        exactSingles.length === 1 && highSingles.length === 1
          ? "high"
          : "medium";
      suggestions.push({
        confidence,
        ledgerLines: [
          {
            id: item.candidate.id,
            entryNumber: item.candidate.entryNumber,
            entryDate: item.candidate.entryDate,
            narration: item.candidate.narration,
            contactName: item.candidate.contactName,
            amount: fromPaise(item.candidate.signedPaise),
          },
        ],
      });
    }

    if (suggestions.length === 0) {
      const groups = findGroupSuggestions(stmtAmount, inWindow);
      for (const grp of groups) {
        suggestions.push({
          confidence: "medium",
          ledgerLines: grp.map((g) => ({
            id: g.id,
            entryNumber: g.entryNumber,
            entryDate: g.entryDate,
            narration: g.narration,
            contactName: g.contactName,
            amount: fromPaise(g.signedPaise),
          })),
        });
      }
    }

    if (suggestions.length === 0) {
      // Text-only fallback (still requires matching sign, low confidence for review)
      const textOnly = inWindow
        .filter((c) => Math.sign(c.signedPaise) === Math.sign(stmtAmount))
        .map((c) => ({
          candidate: c,
          ...scoreSingleCandidate(
            {
              lineDate: stmtDate,
              description: s.description,
              reference: s.reference,
              amountPaise: stmtAmount,
            },
            c
          ),
        }))
        .filter((x) => x.textHits > 0)
        .sort((a, b) => b.textHits - a.textHits);

      if (textOnly[0] && textOnly[0].candidate.signedPaise === stmtAmount) {
        suggestions.push({
          confidence: "low",
          ledgerLines: [
            {
              id: textOnly[0].candidate.id,
              entryNumber: textOnly[0].candidate.entryNumber,
              entryDate: textOnly[0].candidate.entryDate,
              narration: textOnly[0].candidate.narration,
              contactName: textOnly[0].candidate.contactName,
              amount: fromPaise(textOnly[0].candidate.signedPaise),
            },
          ],
        });
      }
    }

    out[s.id] = suggestions;
  }

  return out;
}

export type CreateFromLineInput =
  | {
      kind: "expense";
      date?: string;
      expense_account_id: string;
      vendor_id?: string | null;
      amount: string | number;
      gst_amount?: string | number;
      is_inter_state?: boolean;
      notes?: string | null;
    }
  | {
      kind: "payment_received";
      date?: string;
      contact_id: string;
      invoice_id?: string | null;
      reference?: string | null;
      notes?: string | null;
    }
  | {
      kind: "payment_paid";
      date?: string;
      contact_id: string;
      bill_id?: string | null;
      reference?: string | null;
      notes?: string | null;
    }
  | {
      kind: "transfer";
      date?: string;
      counter_account_id: string;
      notes?: string | null;
    }
  | {
      kind: "journal";
      date?: string;
      counter_account_id: string;
      contact_id?: string | null;
      narration: string;
    };

export async function createEntryFromStatementLineInTx(
  client: PoolClient,
  params: {
    userId: string;
    accountId: string;
    statementLineId: string;
    input: CreateFromLineInput;
    createdBy: string;
    audit?: AuditContext | null;
    afterWriteHook?: (client: PoolClient, matchId: string) => Promise<void>;
  }
) {
  const { userId, accountId, statementLineId, input, createdBy, afterWriteHook } =
    params;
  const auditCtx = params.audit ?? null;

  const bankAcc = await requireBankOrUpiAccount(userId, accountId, client);

  const stmtRes = await client.query<{
    id: string;
    line_date: string;
    amount_paise: string;
    description: string;
    match_id: string | null;
    reconciliation_id: string | null;
  }>(
    `SELECT id, line_date::text AS line_date, amount_paise::text, description,
            match_id, reconciliation_id
     FROM accounting_bank_statement_lines
     WHERE id = $1 AND user_id = $2 AND account_id = $3 AND deleted_at IS NULL
     FOR UPDATE`,
    [statementLineId, userId, accountId]
  );
  const stmt = stmtRes.rows[0];
  if (!stmt) throw new BankError("Statement line not found", 404);
  if (stmt.reconciliation_id) {
    throw new BankError("Statement line is already reconciled", 409);
  }
  if (stmt.match_id) {
    throw new BankError("Statement line is already matched", 409);
  }

  const stmtAmountPaise = Number(stmt.amount_paise);
  const absPaise = Math.abs(stmtAmountPaise);
  const docDate = input.date || stmt.line_date.slice(0, 10);
  const paymentMethod = bankAcc.subtype === "upi" ? "upi" : "bank_transfer";

  let entryId = "";
  let documentType: string = input.kind;
  let documentId: string | null = null;

  if (input.kind === "expense") {
    if (stmtAmountPaise >= 0) {
      throw new BankError("Expenses can only be created from negative (money out) lines", 400);
    }
    const amtP = toPaise(input.amount);
    const gstP = toPaise(input.gst_amount ?? 0);
    if (amtP + gstP !== absPaise) {
      throw new BankError(
        `Amount before GST + GST (₹${fromPaise(amtP + gstP)}) must equal statement amount (₹${fromPaise(absPaise)})`,
        400
      );
    }
    const expRes = await createExpenseInTx(client, {
      userId,
      audit: auditCtx,
      data: {
        expense_account_id: input.expense_account_id,
        vendor_id: input.vendor_id ?? null,
        amount: input.amount,
        gst_amount: input.gst_amount ?? 0,
        is_inter_state: Boolean(input.is_inter_state),
        expense_date: docDate,
        payment_method: paymentMethod,
        bank_account_id: accountId,
        notes: input.notes ?? stmt.description,
      },
    });
    if ("error" in expRes) throw new BankError(expRes.error, expRes.status);
    entryId = expRes.entryId;
    documentId = expRes.expense.id;
  } else if (input.kind === "payment_received") {
    if (stmtAmountPaise <= 0) {
      throw new BankError("Customer payments require a positive (deposit) line", 400);
    }
    const payRes = await createPaymentInTx(client, {
      userId,
      audit: auditCtx,
      data: {
        direction: "received",
        contact_id: input.contact_id,
        invoice_id: input.invoice_id ?? null,
        amount: fromPaise(absPaise),
        payment_date: docDate,
        method: paymentMethod,
        bank_account_id: accountId,
        reference: input.reference ?? null,
        notes: input.notes ?? stmt.description,
      },
    });
    if ("error" in payRes) throw new BankError(payRes.error, payRes.status);
    entryId = payRes.entryId;
    documentType = "payment";
    documentId = payRes.payment.id;
  } else if (input.kind === "payment_paid") {
    if (stmtAmountPaise >= 0) {
      throw new BankError("Vendor payments require a negative (withdrawal) line", 400);
    }
    const payRes = await createPaymentInTx(client, {
      userId,
      audit: auditCtx,
      data: {
        direction: "paid",
        contact_id: input.contact_id,
        bill_id: input.bill_id ?? null,
        amount: fromPaise(absPaise),
        payment_date: docDate,
        method: paymentMethod,
        bank_account_id: accountId,
        reference: input.reference ?? null,
        notes: input.notes ?? stmt.description,
      },
    });
    if ("error" in payRes) throw new BankError(payRes.error, payRes.status);
    entryId = payRes.entryId;
    documentType = "payment";
    documentId = payRes.payment.id;
  } else if (input.kind === "transfer") {
    const fromId = stmtAmountPaise > 0 ? input.counter_account_id : accountId;
    const toId = stmtAmountPaise > 0 ? accountId : input.counter_account_id;
    const trRes = await createTransferInTx(client, {
      userId,
      audit: auditCtx,
      data: {
        from_account_id: fromId,
        to_account_id: toId,
        amount: fromPaise(absPaise),
        transfer_date: docDate,
        notes: input.notes ?? stmt.description,
      },
    });
    if ("error" in trRes) throw new BankError(trRes.error, trRes.status);
    entryId = trRes.entryId;
    documentId = trRes.transfer.id;
  } else {
    // manual journal
    const counterRes = await client.query<{ id: string; is_active: boolean }>(
      `SELECT id, is_active FROM accounting_accounts
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
      [input.counter_account_id, userId]
    );
    if (!counterRes.rows[0]) {
      throw new BankError("Counter account not found", 404);
    }
    if (!counterRes.rows[0].is_active) {
      throw new BankError("Counter account is inactive", 400);
    }

    const lines =
      stmtAmountPaise > 0
        ? [
            { accountId, debitPaise: absPaise },
            {
              accountId: input.counter_account_id,
              creditPaise: absPaise,
              contactId: input.contact_id ?? null,
            },
          ]
        : [
            {
              accountId: input.counter_account_id,
              debitPaise: absPaise,
              contactId: input.contact_id ?? null,
            },
            { accountId, creditPaise: absPaise },
          ];

    entryId = await postEntry(client, {
      userId,
      entryDate: docDate,
      narration: input.narration.trim() || stmt.description || "Bank entry",
      sourceType: "manual",
      voucherType: "journal",
      createdBy,
      lines,
    });
    documentType = "manual";
    documentId = entryId;
  }

  const ledLineRes = await client.query<{ id: string }>(
    `SELECT id FROM accounting_ledger_lines
     WHERE entry_id = $1 AND account_id = $2 AND user_id = $3
     LIMIT 1`,
    [entryId, accountId, userId]
  );
  if (!ledLineRes.rows[0]) {
    throw new BankError("Generated ledger line not found on bank account", 500);
  }

  const matched = await createBankMatchInTx(client, {
    userId,
    accountId,
    kind: "created",
    statementLineIds: [statementLineId],
    ledgerLineIds: [ledLineRes.rows[0].id],
    createdBy,
  });

  await recordAudit(client, { userId, actor: auditCtx, action: "bank.entry_created", entityType: "bank_match", entityId: matched.matchId, summary: `Created ${documentType} from statement line`, after: { document_type: documentType, document_id: documentId, input_kind: input.kind }, related: { account_id: accountId, ledger_entry_ids: [entryId] } });
  if (afterWriteHook) {
    await afterWriteHook(client, matched.matchId);
  }

  return {
    matchId: matched.matchId,
    entryId,
    documentType,
    documentId,
  };
}
