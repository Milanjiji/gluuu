import {
  AGING_BUCKETS,
  type AgingBasis,
  type AgingBucketKey,
  type AgingSide,
} from "@/lib/accounting/aging-config";
import {
  classifyAgingBucket,
  computeBucketPercentages,
  computeDaysOverdue,
  validateAgingAsOfDate,
  validateAgingBasis,
} from "@/lib/accounting/aging-math";
import { getAccountBySystemKey, SYSTEM_KEYS } from "@/lib/accounting/chart";
import { fromPaise } from "@/lib/accounting/money";
import {
  ReportValidationError,
  todayIsoDate,
  validateDateRange,
} from "@/lib/accounting/reports";
import { getFinancialYearStart, getPreviousDateIso } from "@/lib/accounting/statements";
import { query } from "@/lib/db";

export interface AgingPartyRow {
  contactId: string;
  contactName: string;
  notDuePaise: number;
  b1_30Paise: number;
  b31_60Paise: number;
  b61_90Paise: number;
  over90Paise: number;
  openingBalancePaise: number;
  unusedCreditsPaise: number;
  advancesPaise: number;
  otherAdjustmentsPaise: number;
  totalPaise: number;
  notDue: string;
  b1_30: string;
  b31_60: string;
  b61_90: string;
  over90: string;
  openingBalance: string;
  unusedCredits: string;
  advances: string;
  otherAdjustments: string;
  total: string;
  oldestOverdueDays: number;
  docCount: number;
}

export interface AgingResult {
  side: AgingSide;
  asOf: string;
  basis: AgingBasis;
  accountId: string;
  rows: AgingPartyRow[];
  totals: {
    notDuePaise: number;
    b1_30Paise: number;
    b31_60Paise: number;
    b61_90Paise: number;
    over90Paise: number;
    openingBalancePaise: number;
    unusedCreditsPaise: number;
    advancesPaise: number;
    otherAdjustmentsPaise: number;
    totalPaise: number;
    notDue: string;
    b1_30: string;
    b31_60: string;
    b61_90: string;
    over90: string;
    openingBalance: string;
    unusedCredits: string;
    advances: string;
    otherAdjustments: string;
    total: string;
    docCount: number;
    percentages: Record<AgingBucketKey, string>;
  };
  unassignedPaise: number;
  unassigned: string;
  ledgerTotalPaise: number;
  ledgerTotal: string;
  reconciliationDifferencePaise: number;
  reconciliationDifference: string;
  matchesBooks: boolean;
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

async function getPartyAgingAll(
  userId: string,
  side: AgingSide,
  asOf: string,
  basis: AgingBasis
) {
  const accountKey =
    side === "receivable"
      ? SYSTEM_KEYS.ACCOUNTS_RECEIVABLE
      : SYSTEM_KEYS.ACCOUNTS_PAYABLE;
  const account = await getAccountBySystemKey(userId, accountKey);

  const ledgerSignExpr =
    side === "receivable"
      ? "l.debit_paise - l.credit_paise"
      : "l.credit_paise - l.debit_paise";

  const [ledgerByContactRes, docsByContactRes, openingByContactRes, creditsByContactRes, advancesByContactRes] =
    await Promise.all([
      // 1. Ledger balance per contact_id (including NULL as unassigned)
      query<{
        contact_id: string | null;
        contact_name: string | null;
        balance_paise: string;
      }>(
        `SELECT l.contact_id,
                c.name AS contact_name,
                COALESCE(SUM(${ledgerSignExpr}), 0)::bigint::text AS balance_paise
         FROM accounting_ledger_lines l
         INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
         LEFT JOIN accounting_contacts c ON c.id = l.contact_id
         WHERE l.user_id = $1
           AND l.account_id = $2
           AND e.entry_date <= $3::date
         GROUP BY l.contact_id, c.name`,
        [userId, account.id, asOf]
      ),
      // 2. Unpaid invoices or bills aggregated into buckets per contact in SQL
      side === "receivable"
        ? query<{
            contact_id: string;
            contact_name: string;
            not_due_paise: string;
            b1_30_paise: string;
            b31_60_paise: string;
            b61_90_paise: string;
            over_90_paise: string;
            oldest_overdue_days: string;
            doc_count: string;
          }>(
            `WITH inv_due AS (
               SELECT
                 i.contact_id,
                 ($2::date - CASE WHEN $3 = 'due' THEN COALESCE(i.due_date, i.issue_date) ELSE i.issue_date END) AS days_overdue,
                 (ROUND(i.total * 100)::bigint
                   - COALESCE((SELECT SUM(ROUND(p.amount * 100)::bigint) FROM accounting_payments p WHERE p.invoice_id = i.id AND p.direction = 'received' AND p.deleted_at IS NULL AND p.payment_date <= $2::date), 0)
                   - COALESCE((SELECT SUM(ROUND(a.amount * 100)::bigint) FROM accounting_credit_note_allocations a WHERE a.invoice_id = i.id AND a.deleted_at IS NULL AND a.allocation_date <= $2::date), 0)
                 ) AS due_paise
               FROM accounting_invoices i
               WHERE i.user_id = $1
                 AND i.deleted_at IS NULL
                 AND i.status IN ('sent', 'partially_paid', 'paid')
                 AND i.issue_date <= $2::date
             )
             SELECT
               d.contact_id,
               c.name AS contact_name,
               COALESCE(SUM(CASE WHEN d.days_overdue <= 0 THEN d.due_paise ELSE 0 END), 0)::bigint::text AS not_due_paise,
               COALESCE(SUM(CASE WHEN d.days_overdue BETWEEN 1 AND 30 THEN d.due_paise ELSE 0 END), 0)::bigint::text AS b1_30_paise,
               COALESCE(SUM(CASE WHEN d.days_overdue BETWEEN 31 AND 60 THEN d.due_paise ELSE 0 END), 0)::bigint::text AS b31_60_paise,
               COALESCE(SUM(CASE WHEN d.days_overdue BETWEEN 61 AND 90 THEN d.due_paise ELSE 0 END), 0)::bigint::text AS b61_90_paise,
               COALESCE(SUM(CASE WHEN d.days_overdue >= 91 THEN d.due_paise ELSE 0 END), 0)::bigint::text AS over_90_paise,
               COALESCE(MAX(GREATEST(0, d.days_overdue)), 0)::int::text AS oldest_overdue_days,
               COUNT(*)::int::text AS doc_count
             FROM inv_due d
             INNER JOIN accounting_contacts c ON c.id = d.contact_id
             WHERE d.due_paise > 0
             GROUP BY d.contact_id, c.name`,
            [userId, asOf, basis]
          )
        : query<{
            contact_id: string;
            contact_name: string;
            not_due_paise: string;
            b1_30_paise: string;
            b31_60_paise: string;
            b61_90_paise: string;
            over_90_paise: string;
            oldest_overdue_days: string;
            doc_count: string;
          }>(
            `WITH bill_due AS (
               SELECT
                 b.contact_id,
                 ($2::date - CASE WHEN $3 = 'due' THEN COALESCE(b.due_date, b.bill_date) ELSE b.bill_date END) AS days_overdue,
                 (ROUND(b.total * 100)::bigint
                   - COALESCE((SELECT SUM(ROUND(p.amount * 100)::bigint) FROM accounting_payments p WHERE p.bill_id = b.id AND p.direction = 'paid' AND p.deleted_at IS NULL AND p.payment_date <= $2::date), 0)
                   - COALESCE((SELECT SUM(ROUND(a.amount * 100)::bigint) FROM accounting_vendor_credit_allocations a WHERE a.bill_id = b.id AND a.deleted_at IS NULL AND a.allocation_date <= $2::date), 0)
                 ) AS due_paise
               FROM accounting_bills b
               WHERE b.user_id = $1
                 AND b.deleted_at IS NULL
                 AND b.status IN ('open', 'partially_paid', 'paid')
                 AND b.bill_date <= $2::date
             )
             SELECT
               d.contact_id,
               c.name AS contact_name,
               COALESCE(SUM(CASE WHEN d.days_overdue <= 0 THEN d.due_paise ELSE 0 END), 0)::bigint::text AS not_due_paise,
               COALESCE(SUM(CASE WHEN d.days_overdue BETWEEN 1 AND 30 THEN d.due_paise ELSE 0 END), 0)::bigint::text AS b1_30_paise,
               COALESCE(SUM(CASE WHEN d.days_overdue BETWEEN 31 AND 60 THEN d.due_paise ELSE 0 END), 0)::bigint::text AS b31_60_paise,
               COALESCE(SUM(CASE WHEN d.days_overdue BETWEEN 61 AND 90 THEN d.due_paise ELSE 0 END), 0)::bigint::text AS b61_90_paise,
               COALESCE(SUM(CASE WHEN d.days_overdue >= 91 THEN d.due_paise ELSE 0 END), 0)::bigint::text AS over_90_paise,
               COALESCE(MAX(GREATEST(0, d.days_overdue)), 0)::int::text AS oldest_overdue_days,
               COUNT(*)::int::text AS doc_count
             FROM bill_due d
             INNER JOIN accounting_contacts c ON c.id = d.contact_id
             WHERE d.due_paise > 0
             GROUP BY d.contact_id, c.name`,
            [userId, asOf, basis]
          ),
      // 3. Opening balance postings on AR/AP per contact
      query<{ contact_id: string; contact_name: string | null; opening_paise: string }>(
        `SELECT l.contact_id, c.name AS contact_name,
                COALESCE(SUM(${ledgerSignExpr}), 0)::bigint::text AS opening_paise
         FROM accounting_ledger_lines l
         INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
         LEFT JOIN accounting_contacts c ON c.id = l.contact_id
         WHERE l.user_id = $1
           AND l.account_id = $2
           AND e.entry_date <= $3::date
           AND e.source_type = 'opening_balance'
           AND l.contact_id IS NOT NULL
         GROUP BY l.contact_id, c.name`,
        [userId, account.id, asOf]
      ),
      // 4. Unused credits (open/closed credit notes or vendor credits as of D)
      side === "receivable"
        ? query<{ contact_id: string; contact_name: string; unused_paise: string }>(
            `WITH cn_rem AS (
               SELECT
                 cn.contact_id,
                 GREATEST(0,
                   ROUND(cn.total * 100)::bigint
                   - COALESCE((SELECT SUM(ROUND(a.amount * 100)::bigint) FROM accounting_credit_note_allocations a WHERE a.credit_note_id = cn.id AND a.deleted_at IS NULL AND a.allocation_date <= $2::date), 0)
                   - COALESCE((SELECT SUM(ROUND(p.amount * 100)::bigint) FROM accounting_payments p WHERE p.credit_note_id = cn.id AND p.direction = 'paid' AND p.deleted_at IS NULL AND p.payment_date <= $2::date), 0)
                 ) AS rem_paise
               FROM accounting_credit_notes cn
               WHERE cn.user_id = $1
                 AND cn.deleted_at IS NULL
                 AND cn.status IN ('open', 'closed')
                 AND cn.credit_note_date <= $2::date
             )
             SELECT r.contact_id, c.name AS contact_name,
                    (-COALESCE(SUM(r.rem_paise), 0))::bigint::text AS unused_paise
             FROM cn_rem r
             INNER JOIN accounting_contacts c ON c.id = r.contact_id
             WHERE r.rem_paise > 0
             GROUP BY r.contact_id, c.name`,
            [userId, asOf]
          )
        : query<{ contact_id: string; contact_name: string; unused_paise: string }>(
            `WITH vc_rem AS (
               SELECT
                 vc.contact_id,
                 GREATEST(0,
                   ROUND(vc.total * 100)::bigint
                   - COALESCE((SELECT SUM(ROUND(a.amount * 100)::bigint) FROM accounting_vendor_credit_allocations a WHERE a.vendor_credit_id = vc.id AND a.deleted_at IS NULL AND a.allocation_date <= $2::date), 0)
                   - COALESCE((SELECT SUM(ROUND(p.amount * 100)::bigint) FROM accounting_payments p WHERE p.vendor_credit_id = vc.id AND p.direction = 'received' AND p.deleted_at IS NULL AND p.payment_date <= $2::date), 0)
                 ) AS rem_paise
               FROM accounting_vendor_credits vc
               WHERE vc.user_id = $1
                 AND vc.deleted_at IS NULL
                 AND vc.status IN ('open', 'closed')
                 AND vc.vendor_credit_date <= $2::date
             )
             SELECT r.contact_id, c.name AS contact_name,
                    (-COALESCE(SUM(r.rem_paise), 0))::bigint::text AS unused_paise
             FROM vc_rem r
             INNER JOIN accounting_contacts c ON c.id = r.contact_id
             WHERE r.rem_paise > 0
             GROUP BY r.contact_id, c.name`,
            [userId, asOf]
          ),
      // 5. Advances & unapplied payments as of D
      side === "receivable"
        ? query<{ contact_id: string; contact_name: string; adv_paise: string }>(
            `SELECT p.contact_id, c.name AS contact_name,
                    (-COALESCE(SUM(ROUND(p.amount * 100)::bigint), 0))::bigint::text AS adv_paise
             FROM accounting_payments p
             INNER JOIN accounting_contacts c ON c.id = p.contact_id
             WHERE p.user_id = $1
               AND p.deleted_at IS NULL
               AND p.direction = 'received'
               AND p.invoice_id IS NULL
               AND p.vendor_credit_id IS NULL
               AND p.payment_date <= $2::date
               AND p.contact_id IS NOT NULL
             GROUP BY p.contact_id, c.name`,
            [userId, asOf]
          )
        : query<{ contact_id: string; contact_name: string; adv_paise: string }>(
            `SELECT p.contact_id, c.name AS contact_name,
                    (-COALESCE(SUM(ROUND(p.amount * 100)::bigint), 0))::bigint::text AS adv_paise
             FROM accounting_payments p
             INNER JOIN accounting_contacts c ON c.id = p.contact_id
             WHERE p.user_id = $1
               AND p.deleted_at IS NULL
               AND p.direction = 'paid'
               AND p.bill_id IS NULL
               AND p.credit_note_id IS NULL
               AND p.payment_date <= $2::date
               AND p.contact_id IS NOT NULL
             GROUP BY p.contact_id, c.name`,
            [userId, asOf]
          ),
    ]);

  let unassignedPaise = 0;
  let ledgerTotalPaise = 0;
  const partyMap = new Map<
    string,
    {
      contactId: string;
      contactName: string;
      notDuePaise: number;
      b1_30Paise: number;
      b31_60Paise: number;
      b61_90Paise: number;
      over90Paise: number;
      openingBalancePaise: number;
      unusedCreditsPaise: number;
      advancesPaise: number;
      ledgerBalancePaise: number;
      oldestOverdueDays: number;
      docCount: number;
    }
  >();

  const ensureParty = (id: string, name: string) => {
    let p = partyMap.get(id);
    if (!p) {
      p = {
        contactId: id,
        contactName: name,
        notDuePaise: 0,
        b1_30Paise: 0,
        b31_60Paise: 0,
        b61_90Paise: 0,
        over90Paise: 0,
        openingBalancePaise: 0,
        unusedCreditsPaise: 0,
        advancesPaise: 0,
        ledgerBalancePaise: 0,
        oldestOverdueDays: 0,
        docCount: 0,
      };
      partyMap.set(id, p);
    }
    return p;
  };

  for (const r of ledgerByContactRes.rows) {
    const bal = Number(r.balance_paise);
    ledgerTotalPaise += bal;
    if (!r.contact_id) {
      unassignedPaise += bal;
    } else {
      const p = ensureParty(r.contact_id, r.contact_name || "Unknown");
      p.ledgerBalancePaise += bal;
    }
  }

  for (const r of docsByContactRes.rows) {
    const p = ensureParty(r.contact_id, r.contact_name);
    p.notDuePaise = Number(r.not_due_paise);
    p.b1_30Paise = Number(r.b1_30_paise);
    p.b31_60Paise = Number(r.b31_60_paise);
    p.b61_90Paise = Number(r.b61_90_paise);
    p.over90Paise = Number(r.over_90_paise);
    p.oldestOverdueDays = Number(r.oldest_overdue_days);
    p.docCount = Number(r.doc_count);
  }

  for (const r of openingByContactRes.rows) {
    const p = ensureParty(r.contact_id, r.contact_name || "Unknown");
    p.openingBalancePaise = Number(r.opening_paise);
  }

  for (const r of creditsByContactRes.rows) {
    const p = ensureParty(r.contact_id, r.contact_name);
    p.unusedCreditsPaise = Number(r.unused_paise);
  }

  for (const r of advancesByContactRes.rows) {
    const p = ensureParty(r.contact_id, r.contact_name);
    p.advancesPaise = Number(r.adv_paise);
  }

  const allRows: AgingPartyRow[] = [];
  for (const p of partyMap.values()) {
    const bucketsSum =
      p.notDuePaise + p.b1_30Paise + p.b31_60Paise + p.b61_90Paise + p.over90Paise;
    const knownSum =
      bucketsSum + p.openingBalancePaise + p.unusedCreditsPaise + p.advancesPaise;
    const otherAdjustmentsPaise = p.ledgerBalancePaise - knownSum;
    const totalPaise = p.ledgerBalancePaise;

    const hasActivity =
      bucketsSum !== 0 ||
      p.openingBalancePaise !== 0 ||
      p.unusedCreditsPaise !== 0 ||
      p.advancesPaise !== 0 ||
      otherAdjustmentsPaise !== 0 ||
      totalPaise !== 0;

    if (!hasActivity) continue;

    allRows.push({
      contactId: p.contactId,
      contactName: p.contactName,
      notDuePaise: p.notDuePaise,
      b1_30Paise: p.b1_30Paise,
      b31_60Paise: p.b31_60Paise,
      b61_90Paise: p.b61_90Paise,
      over90Paise: p.over90Paise,
      openingBalancePaise: p.openingBalancePaise,
      unusedCreditsPaise: p.unusedCreditsPaise,
      advancesPaise: p.advancesPaise,
      otherAdjustmentsPaise,
      totalPaise,
      notDue: fromPaise(p.notDuePaise),
      b1_30: fromPaise(p.b1_30Paise),
      b31_60: fromPaise(p.b31_60Paise),
      b61_90: fromPaise(p.b61_90Paise),
      over90: fromPaise(p.over90Paise),
      openingBalance: fromPaise(p.openingBalancePaise),
      unusedCredits: fromPaise(p.unusedCreditsPaise),
      advances: fromPaise(p.advancesPaise),
      otherAdjustments: fromPaise(otherAdjustmentsPaise),
      total: fromPaise(totalPaise),
      oldestOverdueDays: p.oldestOverdueDays,
      docCount: p.docCount,
    });
  }

  allRows.sort((a, b) => b.totalPaise - a.totalPaise || a.contactName.localeCompare(b.contactName));

  return {
    accountId: account.id,
    allRows,
    unassignedPaise,
    ledgerTotalPaise,
  };
}

async function buildAgingReport(
  userId: string,
  side: AgingSide,
  options?: {
    asOf?: string;
    basis?: string;
    contactId?: string;
    q?: string;
    page?: number;
    pageSize?: number;
  }
): Promise<AgingResult> {
  const asOf = validateAgingAsOfDate(options?.asOf);
  const basis = validateAgingBasis(options?.basis);
  const page = Math.max(1, options?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options?.pageSize ?? 25));

  const { accountId, allRows, unassignedPaise, ledgerTotalPaise } =
    await getPartyAgingAll(userId, side, asOf, basis);

  const qLower = options?.q?.trim().toLowerCase() || "";
  const filteredRows = allRows.filter((r) => {
    if (options?.contactId && r.contactId !== options.contactId) return false;
    if (qLower && !r.contactName.toLowerCase().includes(qLower)) return false;
    return true;
  });

  // Grand totals over the whole filtered result
  const tNotDue = filteredRows.reduce((s, r) => s + r.notDuePaise, 0);
  const t1_30 = filteredRows.reduce((s, r) => s + r.b1_30Paise, 0);
  const t31_60 = filteredRows.reduce((s, r) => s + r.b31_60Paise, 0);
  const t61_90 = filteredRows.reduce((s, r) => s + r.b61_90Paise, 0);
  const tOver90 = filteredRows.reduce((s, r) => s + r.over90Paise, 0);
  const tOpening = filteredRows.reduce((s, r) => s + r.openingBalancePaise, 0);
  const tUnused = filteredRows.reduce((s, r) => s + r.unusedCreditsPaise, 0);
  const tAdvances = filteredRows.reduce((s, r) => s + r.advancesPaise, 0);
  const tOther = filteredRows.reduce((s, r) => s + r.otherAdjustmentsPaise, 0);
  const tTotal = filteredRows.reduce((s, r) => s + r.totalPaise, 0);
  const tDocCount = filteredRows.reduce((s, r) => s + r.docCount, 0);

  const bucketsSum = tNotDue + t1_30 + t31_60 + t61_90 + tOver90;
  const percentages = computeBucketPercentages(
    {
      not_due: tNotDue,
      "1_30": t1_30,
      "31_60": t31_60,
      "61_90": t61_90,
      over_90: tOver90,
    },
    bucketsSum
  );

  // Reconciliation against ledger (across ALL rows, unfiltered)
  const fullTotalPaise = allRows.reduce((s, r) => s + r.totalPaise, 0);
  const diffPaise = fullTotalPaise + unassignedPaise - ledgerTotalPaise;

  const totalCount = filteredRows.length;
  const offset = (page - 1) * pageSize;
  const pagedRows = filteredRows.slice(offset, offset + pageSize);

  return {
    side,
    asOf,
    basis,
    accountId,
    rows: pagedRows,
    totals: {
      notDuePaise: tNotDue,
      b1_30Paise: t1_30,
      b31_60Paise: t31_60,
      b61_90Paise: t61_90,
      over90Paise: tOver90,
      openingBalancePaise: tOpening,
      unusedCreditsPaise: tUnused,
      advancesPaise: tAdvances,
      otherAdjustmentsPaise: tOther,
      totalPaise: tTotal,
      notDue: fromPaise(tNotDue),
      b1_30: fromPaise(t1_30),
      b31_60: fromPaise(t31_60),
      b61_90: fromPaise(t61_90),
      over90: fromPaise(tOver90),
      openingBalance: fromPaise(tOpening),
      unusedCredits: fromPaise(tUnused),
      advances: fromPaise(tAdvances),
      otherAdjustments: fromPaise(tOther),
      total: fromPaise(tTotal),
      docCount: tDocCount,
      percentages,
    },
    unassignedPaise,
    unassigned: fromPaise(unassignedPaise),
    ledgerTotalPaise,
    ledgerTotal: fromPaise(ledgerTotalPaise),
    reconciliationDifferencePaise: diffPaise,
    reconciliationDifference: fromPaise(diffPaise),
    matchesBooks: diffPaise === 0,
    pagination: {
      page,
      pageSize,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    },
  };
}

export async function getReceivablesAging(
  userId: string,
  options?: {
    asOf?: string;
    basis?: string;
    contactId?: string;
    q?: string;
    page?: number;
    pageSize?: number;
  }
) {
  return buildAgingReport(userId, "receivable", options);
}

export async function getPayablesAging(
  userId: string,
  options?: {
    asOf?: string;
    basis?: string;
    contactId?: string;
    q?: string;
    page?: number;
    pageSize?: number;
  }
) {
  return buildAgingReport(userId, "payable", options);
}

export async function getAgingDocuments(
  userId: string,
  options: {
    side: AgingSide;
    contactId: string;
    asOf?: string;
    basis?: string;
  }
) {
  const asOf = validateAgingAsOfDate(options.asOf);
  const basis = validateAgingBasis(options.basis);

  const rows =
    options.side === "receivable"
      ? (
          await query<{
            id: string;
            doc_number: string;
            doc_date: string;
            due_date: string | null;
            total_paise: string;
            paid_paise: string;
            credits_paise: string;
            due_paise: string;
          }>(
            `SELECT * FROM (
               SELECT
                 i.id,
                 i.invoice_number AS doc_number,
                 i.issue_date::text AS doc_date,
                 i.due_date::text AS due_date,
                 ROUND(i.total * 100)::bigint AS total_paise,
                 COALESCE((SELECT SUM(ROUND(p.amount * 100)::bigint) FROM accounting_payments p WHERE p.invoice_id = i.id AND p.direction = 'received' AND p.deleted_at IS NULL AND p.payment_date <= $3::date), 0)::bigint AS paid_paise,
                 COALESCE((SELECT SUM(ROUND(a.amount * 100)::bigint) FROM accounting_credit_note_allocations a WHERE a.invoice_id = i.id AND a.deleted_at IS NULL AND a.allocation_date <= $3::date), 0)::bigint AS credits_paise,
                 (ROUND(i.total * 100)::bigint
                   - COALESCE((SELECT SUM(ROUND(p.amount * 100)::bigint) FROM accounting_payments p WHERE p.invoice_id = i.id AND p.direction = 'received' AND p.deleted_at IS NULL AND p.payment_date <= $3::date), 0)
                   - COALESCE((SELECT SUM(ROUND(a.amount * 100)::bigint) FROM accounting_credit_note_allocations a WHERE a.invoice_id = i.id AND a.deleted_at IS NULL AND a.allocation_date <= $3::date), 0)
                 ) AS due_paise
               FROM accounting_invoices i
               WHERE i.user_id = $1
                 AND i.contact_id = $2
                 AND i.deleted_at IS NULL
                 AND i.status IN ('sent', 'partially_paid', 'paid')
                 AND i.issue_date <= $3::date
             ) t
             WHERE t.due_paise > 0
             ORDER BY t.doc_date ASC, t.doc_number ASC`,
            [userId, options.contactId, asOf]
          )
        ).rows
      : (
          await query<{
            id: string;
            doc_number: string;
            doc_date: string;
            due_date: string | null;
            total_paise: string;
            paid_paise: string;
            credits_paise: string;
            due_paise: string;
          }>(
            `SELECT * FROM (
               SELECT
                 b.id,
                 b.bill_number AS doc_number,
                 b.bill_date::text AS doc_date,
                 b.due_date::text AS due_date,
                 ROUND(b.total * 100)::bigint AS total_paise,
                 COALESCE((SELECT SUM(ROUND(p.amount * 100)::bigint) FROM accounting_payments p WHERE p.bill_id = b.id AND p.direction = 'paid' AND p.deleted_at IS NULL AND p.payment_date <= $3::date), 0)::bigint AS paid_paise,
                 COALESCE((SELECT SUM(ROUND(a.amount * 100)::bigint) FROM accounting_vendor_credit_allocations a WHERE a.bill_id = b.id AND a.deleted_at IS NULL AND a.allocation_date <= $3::date), 0)::bigint AS credits_paise,
                 (ROUND(b.total * 100)::bigint
                   - COALESCE((SELECT SUM(ROUND(p.amount * 100)::bigint) FROM accounting_payments p WHERE p.bill_id = b.id AND p.direction = 'paid' AND p.deleted_at IS NULL AND p.payment_date <= $3::date), 0)
                   - COALESCE((SELECT SUM(ROUND(a.amount * 100)::bigint) FROM accounting_vendor_credit_allocations a WHERE a.bill_id = b.id AND a.deleted_at IS NULL AND a.allocation_date <= $3::date), 0)
                 ) AS due_paise
               FROM accounting_bills b
               WHERE b.user_id = $1
                 AND b.contact_id = $2
                 AND b.deleted_at IS NULL
                 AND b.status IN ('open', 'partially_paid', 'paid')
                 AND b.bill_date <= $3::date
             ) t
             WHERE t.due_paise > 0
             ORDER BY t.doc_date ASC, t.doc_number ASC`,
            [userId, options.contactId, asOf]
          )
        ).rows;

  const bucketLabelMap = new Map(AGING_BUCKETS.map((b) => [b.key, b.label]));

  return {
    side: options.side,
    contactId: options.contactId,
    asOf,
    basis,
    documents: rows.map((r) => {
      const basisDate = basis === "due" ? r.due_date || r.doc_date : r.doc_date;
      const daysOverdue = computeDaysOverdue(asOf, basisDate);
      const bucket = classifyAgingBucket(daysOverdue);
      const totalPaise = Number(r.total_paise);
      const paidPaise = Number(r.paid_paise);
      const creditsPaise = Number(r.credits_paise);
      const duePaise = Number(r.due_paise);
      return {
        id: r.id,
        docType: options.side === "receivable" ? ("invoice" as const) : ("bill" as const),
        number: r.doc_number,
        date: r.doc_date,
        dueDate: r.due_date,
        totalPaise,
        paidPaise,
        creditsAppliedPaise: creditsPaise,
        amountDuePaise: duePaise,
        total: fromPaise(totalPaise),
        paid: fromPaise(paidPaise),
        creditsApplied: fromPaise(creditsPaise),
        amountDue: fromPaise(duePaise),
        daysOverdue,
        bucket,
        bucketLabel: bucketLabelMap.get(bucket) ?? bucket,
        href:
          options.side === "receivable"
            ? `/accounting/invoices/${r.id}`
            : `/accounting/bills/${r.id}`,
      };
    }),
  };
}

export async function getAgingReconciliation(
  userId: string,
  options: { side: AgingSide; asOf?: string }
) {
  const asOf = validateAgingAsOfDate(options.asOf);
  const { accountId, allRows, unassignedPaise, ledgerTotalPaise } =
    await getPartyAgingAll(userId, options.side, asOf, "due");

  const partyTotalPaise = allRows.reduce((s, r) => s + r.totalPaise, 0);
  const reportTotalWithUnassignedPaise = partyTotalPaise + unassignedPaise;
  const differencePaise = reportTotalWithUnassignedPaise - ledgerTotalPaise;

  return {
    side: options.side,
    asOf,
    accountId,
    partyTotalPaise,
    unassignedPaise,
    reportTotalPaise: reportTotalWithUnassignedPaise,
    ledgerTotalPaise,
    differencePaise,
    partyTotal: fromPaise(partyTotalPaise),
    unassigned: fromPaise(unassignedPaise),
    reportTotal: fromPaise(reportTotalWithUnassignedPaise),
    ledgerTotal: fromPaise(ledgerTotalPaise),
    difference: fromPaise(differencePaise),
    matches: differencePaise === 0,
  };
}

export async function getPartyStatement(
  userId: string,
  options: {
    side: AgingSide;
    contactId: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  }
) {
  const settingsRes = await query<{
    business_name: string | null;
    business_address: string | null;
    financial_year_start_month: number;
  }>(
    `SELECT business_name, business_address, financial_year_start_month
     FROM accounting_settings WHERE user_id = $1 LIMIT 1`,
    [userId]
  );
  const settings = settingsRes.rows[0];
  const today = todayIsoDate();
  const fyStart = getFinancialYearStart(
    today,
    Number(settings?.financial_year_start_month ?? 4)
  );
  const range = validateDateRange(
    options.from?.trim() || fyStart,
    options.to?.trim() || today
  );
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 50));
  const offset = (page - 1) * pageSize;

  const contactRes = await query<{
    id: string;
    name: string;
    type: string;
    email: string | null;
    phone: string | null;
    address: string | null;
    gstin: string | null;
  }>(
    `SELECT id, name, type, email, phone, billing_address AS address, gstin
     FROM accounting_contacts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [options.contactId, userId]
  );
  const contact = contactRes.rows[0];
  if (!contact) {
    throw new ReportValidationError("Contact not found");
  }

  const accountKey =
    options.side === "receivable"
      ? SYSTEM_KEYS.ACCOUNTS_RECEIVABLE
      : SYSTEM_KEYS.ACCOUNTS_PAYABLE;
  const account = await getAccountBySystemKey(userId, accountKey);
  const signExpr =
    options.side === "receivable"
      ? "l.debit_paise - l.credit_paise"
      : "l.credit_paise - l.debit_paise";

  const dayBefore = getPreviousDateIso(range.from);

  const [openRes, countRes, linesRes, aging] = await Promise.all([
    query<{ bal_paise: string }>(
      `SELECT COALESCE(SUM(${signExpr}), 0)::bigint::text AS bal_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       WHERE l.user_id = $1
         AND l.account_id = $2
         AND l.contact_id = $3
         AND e.entry_date < $4::date`,
      [userId, account.id, options.contactId, range.from]
    ),
    query<{ total: string }>(
      `SELECT COUNT(*)::int::text AS total
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       WHERE l.user_id = $1
         AND l.account_id = $2
         AND l.contact_id = $3
         AND e.entry_date >= $4::date
         AND e.entry_date <= $5::date`,
      [userId, account.id, options.contactId, range.from, range.to]
    ),
    query<{
      line_id: string;
      entry_id: string;
      entry_number: string;
      entry_date: string;
      voucher_type: string;
      source_type: string;
      source_id: string | null;
      narration: string;
      is_reversal: boolean;
      reversed_by_entry_id: string | null;
      debit_paise: string;
      credit_paise: string;
      running_delta: string;
    }>(
      `WITH ordered AS (
         SELECT
           l.id AS line_id,
           e.id AS entry_id,
           e.entry_number::text AS entry_number,
           e.entry_date::text AS entry_date,
           e.voucher_type,
           e.source_type,
           e.source_id,
           e.narration,
           e.is_reversal,
           e.reversed_by_entry_id,
           l.debit_paise,
           l.credit_paise,
           SUM(${signExpr}) OVER (
             ORDER BY e.entry_date ASC, e.entry_number ASC, l.id ASC
           )::bigint AS running_delta
         FROM accounting_ledger_lines l
         INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
         WHERE l.user_id = $1
           AND l.account_id = $2
           AND l.contact_id = $3
           AND e.entry_date >= $4::date
           AND e.entry_date <= $5::date
       )
       SELECT line_id, entry_id, entry_number, entry_date, voucher_type,
              source_type, source_id, narration, is_reversal, reversed_by_entry_id,
              debit_paise::text, credit_paise::text, running_delta::text
       FROM ordered
       ORDER BY entry_date ASC, entry_number::bigint ASC, line_id ASC
       LIMIT $6 OFFSET $7`,
      [userId, account.id, options.contactId, range.from, range.to, pageSize, offset]
    ),
    buildAgingReport(userId, options.side, {
      asOf: range.to,
      basis: "due",
      contactId: options.contactId,
      page: 1,
      pageSize: 1,
    }),
  ]);

  const openingBalancePaise = Number(openRes.rows[0]?.bal_paise ?? 0);
  const totalCount = Number(countRes.rows[0]?.total ?? 0);

  const sourceHref = (sourceType: string, sourceId: string | null, entryId: string): string => {
    if (sourceType === "invoice" && sourceId) return `/accounting/invoices/${sourceId}`;
    if (sourceType === "bill" && sourceId) return `/accounting/bills/${sourceId}`;
    if (sourceType === "credit_note" && sourceId) return `/accounting/credit-notes/${sourceId}`;
    if (sourceType === "vendor_credit" && sourceId) return `/accounting/vendor-credits/${sourceId}`;
    if (sourceType === "payment") return "/accounting/payments";
    return `/accounting/journal/${entryId}`;
  };

  const rows = linesRes.rows.map((r) => {
    const debitPaise = Number(r.debit_paise);
    const creditPaise = Number(r.credit_paise);
    const runningBalancePaise = openingBalancePaise + Number(r.running_delta);
    return {
      lineId: r.line_id,
      entryId: r.entry_id,
      entryNumber: r.entry_number,
      entryDate: r.entry_date,
      voucherType: r.voucher_type,
      sourceType: r.source_type,
      sourceId: r.source_id,
      narration: r.narration,
      isReversal: r.is_reversal,
      isReversed: Boolean(r.reversed_by_entry_id),
      debitPaise,
      creditPaise,
      runningBalancePaise,
      debit: fromPaise(debitPaise),
      credit: fromPaise(creditPaise),
      runningBalance: fromPaise(runningBalancePaise),
      href: sourceHref(r.source_type, r.source_id, r.entry_id),
    };
  });

  // Exact closing balance as of range.to
  const closingRes = await query<{ bal_paise: string }>(
    `SELECT COALESCE(SUM(${signExpr}), 0)::bigint::text AS bal_paise
     FROM accounting_ledger_lines l
     INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
     WHERE l.user_id = $1
       AND l.account_id = $2
       AND l.contact_id = $3
       AND e.entry_date <= $4::date`,
    [userId, account.id, options.contactId, range.to]
  );
  const closingBalancePaise = Number(closingRes.rows[0]?.bal_paise ?? 0);

  return {
    side: options.side,
    from: range.from,
    to: range.to,
    openingDate: dayBefore,
    business: {
      name: settings?.business_name ?? null,
      address: settings?.business_address ?? null,
    },
    contact,
    openingBalancePaise,
    openingBalance: fromPaise(openingBalancePaise),
    closingBalancePaise,
    closingBalance: fromPaise(closingBalancePaise),
    rows,
    aging: aging.rows[0] ?? null,
    pagination: {
      page,
      pageSize,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    },
  };
}
