import type { UserRole } from "@/auth";
import { getReceivablesAging, getPayablesAging } from "@/lib/accounting/aging";
import { fromPaise, sumPaise, toPaise } from "@/lib/accounting/money";
import {
  addDaysYmd,
  computeBasisPointChange,
  resolveDashboardPeriod,
  zeroFillDailySeries,
  type DashboardPeriod,
} from "@/lib/accounting/owner-dashboard-math";
import { getCurrentPosSession, getPosSessionReport } from "@/lib/accounting/pos";
import { todayInTimezone } from "@/lib/accounting/recurrence";
import { getDashboardSummary, ReportValidationError } from "@/lib/accounting/reports";
import { getProfitAndLoss } from "@/lib/accounting/statements";
import { query } from "@/lib/db";

const DASHBOARD_CACHE_TTL_MS = 30_000;
const dashboardCache = new Map<string, { payload: Record<string, unknown>; cachedAtMs: number }>();

export function clearOwnerDashboardCacheForTests() {
  dashboardCache.clear();
}

function validateAsOfDate(raw: string | undefined, today: string): string {
  if (!raw || !raw.trim()) return today;
  const val = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) {
    throw new ReportValidationError("asOf must be a valid YYYY-MM-DD date");
  }
  const maxAllowed = addDaysYmd(today, 1);
  if (val > maxAllowed) {
    throw new ReportValidationError("asOf cannot be later than tomorrow");
  }
  return val;
}

export async function getOwnerDashboard(
  businessId: string,
  role: UserRole,
  actorId: string,
  options: { period?: string; asOf?: string; bypassCache?: boolean } = {}
) {
  const periodRaw = (options.period || "month").trim().toLowerCase();
  if (!["today", "7d", "month", "fy"].includes(periodRaw)) {
    throw new ReportValidationError("period must be one of today, 7d, month, fy");
  }
  const period = periodRaw as DashboardPeriod;

  // Cashier gets ONLY their own open session totals and nothing else
  if (role === "cashier") {
    const openSession = await getCurrentPosSession(businessId, actorId);
    if (!openSession) {
      return {
        role: "cashier" as const,
        updatedAt: new Date().toISOString(),
        session: null,
      };
    }
    const rep = await getPosSessionReport({
      userId: businessId,
      sessionId: String(openSession.id),
      actorId,
      role,
    });
    return {
      role: "cashier" as const,
      updatedAt: new Date().toISOString(),
      session: rep
        ? {
            sessionId: rep.session.id,
            openedAt: rep.session.opened_at,
            openingCash: fromPaise(rep.session.opening_cash_paise),
            salesCount: rep.salesCount,
            voidCount: rep.voidCount,
            totalSales: rep.totalSalesFormatted,
            expectedCash: rep.expectedCashFormatted,
            totalsByMethod: {
              cash: rep.totalsByMethod.cash_formatted,
              upi: rep.totalsByMethod.upi_formatted,
              card: rep.totalsByMethod.card_formatted,
            },
          }
        : null,
    };
  }

  const settingsRes = await query<{
    financial_year_start_month: number | null;
    timezone: string | null;
    reminder_daily_cap: number | null;
  }>(
    `SELECT financial_year_start_month, timezone, reminder_daily_cap
     FROM accounting_settings
     WHERE user_id = $1
     LIMIT 1`,
    [businessId]
  );
  const settings = settingsRes.rows[0];
  const tz = settings?.timezone || "Asia/Kolkata";
  const fyStartMonth = Number(settings?.financial_year_start_month ?? 4);
  const reminderCap = Number(settings?.reminder_daily_cap ?? 20);
  const today = todayInTimezone(tz);
  const asOf = validateAsOfDate(options.asOf, today);

  const cacheKey = `${businessId}:${period}:${asOf}:${role}`;
  if (!options.bypassCache) {
    const hit = dashboardCache.get(cacheKey);
    if (hit && Date.now() - hit.cachedAtMs < DASHBOARD_CACHE_TTL_MS) {
      return hit.payload;
    }
  }

  const range = resolveDashboardPeriod(period, asOf, fyStartMonth);
  const plus7d = addDaysYmd(asOf, 7);
  const minus30d = addDaysYmd(asOf, -30);
  const isOwnerOrAccountant = role === "owner" || role === "accountant";

  const [
    invAggRes,
    cnAggRes,
    dailyInvRes,
    dailyCnRes,
    topItemsByValRes,
    topItemsByQtyRes,
    todayMethodRes,
    billsDue7Res,
    overdueBillsRes,
    attentionRes,
    lowStockRes,
    summary,
    receivablesAging,
    payablesAging,
    pl,
  ] = await Promise.all([
    // Sales invoices by source in current & previous periods (taxable = total - tax_total)
    query<{
      bucket: string;
      source: string;
      cnt: number;
      taxable_paise: string;
    }>(
      `SELECT
         CASE WHEN issue_date >= $2::date THEN 'cur' ELSE 'prev' END AS bucket,
         source,
         COUNT(*)::int AS cnt,
         COALESCE(SUM(ROUND((total - tax_total) * 100)::bigint), 0)::bigint::text AS taxable_paise
       FROM accounting_invoices
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status IN ('sent', 'partially_paid', 'paid')
         AND issue_date >= $4::date
         AND issue_date <= $3::date
       GROUP BY 1, 2`,
      [businessId, range.from, range.to, range.prevFrom]
    ),
    // Credit notes in current & previous periods
    query<{
      bucket: string;
      source: string;
      taxable_paise: string;
    }>(
      `SELECT
         CASE WHEN cn.credit_note_date >= $2::date THEN 'cur' ELSE 'prev' END AS bucket,
         COALESCE(inv.source, 'web') AS source,
         COALESCE(SUM(ROUND((cn.total - cn.tax_total) * 100)::bigint), 0)::bigint::text AS taxable_paise
       FROM accounting_credit_notes cn
       LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id
       WHERE cn.user_id = $1
         AND cn.deleted_at IS NULL
         AND cn.status IN ('open', 'closed')
         AND cn.credit_note_date >= $4::date
         AND cn.credit_note_date <= $3::date
       GROUP BY 1, 2`,
      [businessId, range.from, range.to, range.prevFrom]
    ),
    // Daily sales invoices
    query<{ dt: string; taxable_paise: string }>(
      `SELECT
         issue_date::text AS dt,
         COALESCE(SUM(ROUND((total - tax_total) * 100)::bigint), 0)::bigint::text AS taxable_paise
       FROM accounting_invoices
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status IN ('sent', 'partially_paid', 'paid')
         AND issue_date >= $2::date
         AND issue_date <= $3::date
       GROUP BY issue_date`,
      [businessId, range.prevFrom, range.to]
    ),
    // Daily credit notes
    query<{ dt: string; taxable_paise: string }>(
      `SELECT
         credit_note_date::text AS dt,
         COALESCE(SUM(ROUND((total - tax_total) * 100)::bigint), 0)::bigint::text AS taxable_paise
       FROM accounting_credit_notes
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status IN ('open', 'closed')
         AND credit_note_date >= $2::date
         AND credit_note_date <= $3::date
       GROUP BY credit_note_date`,
      [businessId, range.prevFrom, range.to]
    ),
    // Top 5 items by sales value (net of credit note lines)
    query<{
      item_id: string;
      name: string;
      qty: string;
      sales_paise: string;
    }>(
      `WITH net_lines AS (
         SELECT ii.item_id,
                i.name,
                ii.quantity::numeric(14,3) AS qty,
                ROUND(COALESCE(ii.taxable_value, ii.line_total - ii.tax_amount) * 100)::bigint AS val_paise
         FROM accounting_invoice_items ii
         JOIN accounting_invoices inv ON inv.id = ii.invoice_id
         JOIN accounting_items i ON i.id = ii.item_id
         WHERE inv.user_id = $1
           AND inv.deleted_at IS NULL
           AND ii.deleted_at IS NULL
           AND inv.status IN ('sent', 'partially_paid', 'paid')
           AND inv.issue_date >= $2::date
           AND inv.issue_date <= $3::date
         UNION ALL
         SELECT ci.item_id,
                i.name,
                -ci.quantity::numeric(14,3) AS qty,
                -ROUND(COALESCE(ci.taxable_value, ci.line_total - COALESCE(ci.cgst_amount,0) - COALESCE(ci.sgst_amount,0) - COALESCE(ci.igst_amount,0)) * 100)::bigint AS val_paise
         FROM accounting_credit_note_items ci
         JOIN accounting_credit_notes cn ON cn.id = ci.credit_note_id
         JOIN accounting_items i ON i.id = ci.item_id
         WHERE cn.user_id = $1
           AND cn.deleted_at IS NULL
           AND ci.deleted_at IS NULL
           AND cn.status IN ('open', 'closed')
           AND cn.credit_note_date >= $2::date
           AND cn.credit_note_date <= $3::date
       )
       SELECT item_id, name,
              COALESCE(SUM(qty), 0)::numeric(14,3)::text AS qty,
              COALESCE(SUM(val_paise), 0)::bigint::text AS sales_paise
       FROM net_lines
       GROUP BY item_id, name
       HAVING SUM(val_paise) > 0
       ORDER BY SUM(val_paise) DESC, name ASC
       LIMIT 5`,
      [businessId, range.from, range.to]
    ),
    // Top 5 items by quantity
    query<{
      item_id: string;
      name: string;
      qty: string;
      sales_paise: string;
    }>(
      `WITH net_lines AS (
         SELECT ii.item_id,
                i.name,
                ii.quantity::numeric(14,3) AS qty,
                ROUND(COALESCE(ii.taxable_value, ii.line_total - ii.tax_amount) * 100)::bigint AS val_paise
         FROM accounting_invoice_items ii
         JOIN accounting_invoices inv ON inv.id = ii.invoice_id
         JOIN accounting_items i ON i.id = ii.item_id
         WHERE inv.user_id = $1
           AND inv.deleted_at IS NULL
           AND ii.deleted_at IS NULL
           AND inv.status IN ('sent', 'partially_paid', 'paid')
           AND inv.issue_date >= $2::date
           AND inv.issue_date <= $3::date
         UNION ALL
         SELECT ci.item_id,
                i.name,
                -ci.quantity::numeric(14,3) AS qty,
                -ROUND(COALESCE(ci.taxable_value, ci.line_total - COALESCE(ci.cgst_amount,0) - COALESCE(ci.sgst_amount,0) - COALESCE(ci.igst_amount,0)) * 100)::bigint AS val_paise
         FROM accounting_credit_note_items ci
         JOIN accounting_credit_notes cn ON cn.id = ci.credit_note_id
         JOIN accounting_items i ON i.id = ci.item_id
         WHERE cn.user_id = $1
           AND cn.deleted_at IS NULL
           AND ci.deleted_at IS NULL
           AND cn.status IN ('open', 'closed')
           AND cn.credit_note_date >= $2::date
           AND cn.credit_note_date <= $3::date
       )
       SELECT item_id, name,
              COALESCE(SUM(qty), 0)::numeric(14,3)::text AS qty,
              COALESCE(SUM(val_paise), 0)::bigint::text AS sales_paise
       FROM net_lines
       GROUP BY item_id, name
       HAVING SUM(qty) > 0
       ORDER BY SUM(qty) DESC, name ASC
       LIMIT 5`,
      [businessId, range.from, range.to]
    ),
    // Today's collection by payment method
    query<{ method: string; total_amount: string }>(
      `SELECT method, COALESCE(SUM(amount), 0)::text AS total_amount
       FROM accounting_payments
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND direction = 'received'
         AND payment_date = $2::date
       GROUP BY method`,
      [businessId, asOf]
    ),
    // Bills due in 7 days
    query<{ cnt: number; due_paise: string }>(
      `SELECT COUNT(*)::int AS cnt,
              COALESCE(SUM(GREATEST(0, ROUND((total - amount_paid - credits_applied) * 100)::bigint)), 0)::bigint::text AS due_paise
       FROM accounting_bills
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status IN ('open', 'partially_paid')
         AND due_date IS NOT NULL
         AND due_date >= $2::date
         AND due_date <= $3::date`,
      [businessId, asOf, plus7d]
    ),
    // Overdue bills count & amount
    query<{ cnt: number; overdue_paise: string }>(
      `SELECT COUNT(*)::int AS cnt,
              COALESCE(SUM(GREATEST(0, ROUND((total - amount_paid - credits_applied) * 100)::bigint)), 0)::bigint::text AS overdue_paise
       FROM accounting_bills
       WHERE user_id = $1
         AND deleted_at IS NULL
         AND status IN ('open', 'partially_paid')
         AND COALESCE(due_date, bill_date) < $2::date`,
      [businessId, asOf]
    ),
    // Attention counts
    query<{
      new_store_orders: number;
      confirmed_sales_orders: number;
      expiring_estimates: number;
      reminders_sent_today: number;
    }>(
      `SELECT
         (SELECT COUNT(*)::int FROM store_orders WHERE user_id = $1 AND status = 'new') AS new_store_orders,
         (SELECT COUNT(*)::int FROM accounting_sales_orders WHERE user_id = $1 AND deleted_at IS NULL AND status = 'confirmed') AS confirmed_sales_orders,
         (SELECT COUNT(*)::int FROM accounting_estimates WHERE user_id = $1 AND deleted_at IS NULL AND status IN ('draft', 'sent') AND valid_until IS NOT NULL AND valid_until >= $2::date AND valid_until <= $3::date) AS expiring_estimates,
         (SELECT COUNT(*)::int FROM accounting_reminder_logs WHERE user_id = $1 AND status = 'sent' AND created_at::date = $2::date) AS reminders_sent_today`,
      [businessId, asOf, plus7d]
    ),
    // Low stock (max 10)
    query<{
      id: string;
      name: string;
      unit: string;
      stock_qty: string;
      reorder_level: string | null;
    }>(
      `SELECT i.id, i.name, i.unit, i.stock_qty::text, i.reorder_level::text
       FROM accounting_items i
       WHERE i.user_id = $1
         AND i.deleted_at IS NULL
         AND i.is_active = true
         AND i.track_stock = true
         AND (
           (i.reorder_level IS NOT NULL AND i.stock_qty <= i.reorder_level)
           OR (
             i.reorder_level IS NULL
             AND i.stock_qty <= 0
             AND EXISTS (
               SELECT 1
               FROM accounting_invoice_items ii
               JOIN accounting_invoices inv ON inv.id = ii.invoice_id
               WHERE ii.item_id = i.id
                 AND inv.user_id = $1
                 AND inv.deleted_at IS NULL
                 AND inv.status IN ('sent', 'partially_paid', 'paid')
                 AND inv.issue_date >= $2::date
                 AND inv.issue_date <= $3::date
             )
           )
         )
       ORDER BY i.stock_qty ASC, i.name ASC
       LIMIT 10`,
      [businessId, minus30d, asOf]
    ),
    getDashboardSummary(businessId, { from: range.from, to: range.to }),
    getReceivablesAging(businessId, { asOf, basis: "due", page: 1, pageSize: 500 }),
    getPayablesAging(businessId, { asOf, basis: "due", page: 1, pageSize: 500 }),
    getProfitAndLoss(businessId, { from: range.from, to: range.to }),
  ]);

  // Aggregate sales by source & period
  let curSalesPaise = 0;
  let prevSalesPaise = 0;
  let curCount = 0;
  let curCounterPaise = 0;
  let curStorePaise = 0;
  let curWebOtherPaise = 0;

  for (const r of invAggRes.rows) {
    const p = Number(r.taxable_paise);
    if (r.bucket === "cur") {
      curSalesPaise += p;
      curCount += r.cnt;
      if (r.source === "pos") curCounterPaise += p;
      else if (r.source === "store") curStorePaise += p;
      else curWebOtherPaise += p;
    } else {
      prevSalesPaise += p;
    }
  }
  for (const r of cnAggRes.rows) {
    const p = Number(r.taxable_paise);
    if (r.bucket === "cur") {
      curSalesPaise -= p;
      if (r.source === "pos") curCounterPaise -= p;
      else if (r.source === "store") curStorePaise -= p;
      else curWebOtherPaise -= p;
    } else {
      prevSalesPaise -= p;
    }
  }

  const averageSalePaise = curCount > 0 ? Math.round(curSalesPaise / curCount) : 0;
  const salesChange = computeBasisPointChange(curSalesPaise, prevSalesPaise);

  // Daily series net of credit notes
  const dailyMap = new Map<string, number>();
  for (const r of dailyInvRes.rows) {
    dailyMap.set(r.dt, (dailyMap.get(r.dt) ?? 0) + Number(r.taxable_paise));
  }
  for (const r of dailyCnRes.rows) {
    dailyMap.set(r.dt, (dailyMap.get(r.dt) ?? 0) - Number(r.taxable_paise));
  }
  const curDailyRows: Array<{ date: string; salesPaise: number }> = [];
  const prevDailyRows: Array<{ date: string; salesPaise: number }> = [];
  for (const [dt, val] of dailyMap.entries()) {
    if (dt >= range.from && dt <= range.to) {
      curDailyRows.push({ date: dt, salesPaise: val });
    } else if (dt >= range.prevFrom && dt <= range.prevTo) {
      prevDailyRows.push({ date: dt, salesPaise: val });
    }
  }
  const dailySeries = zeroFillDailySeries(range, curDailyRows, prevDailyRows);

  // Receivables overdue from existing aging math
  const overdueParties = receivablesAging.rows
    .map((r) => {
      const overduePaise =
        r.b1_30Paise + r.b31_60Paise + r.b61_90Paise + r.over90Paise;
      return {
        contactId: r.contactId,
        name: r.contactName,
        overduePaise,
        overdue: fromPaise(overduePaise),
        totalDue: r.total,
      };
    })
    .filter((p) => p.overduePaise > 0)
    .sort((a, b) => b.overduePaise - a.overduePaise);

  const overdueRecPaise = sumPaise(overdueParties.map((p) => p.overduePaise));
  const overdueRecCount = overdueParties.length;
  const topOverdueCustomers = overdueParties.slice(0, 5);

  const billsDue7Row = billsDue7Res.rows[0];
  const billsDue7Paise = Number(billsDue7Row?.due_paise ?? 0);
  const overdueBillsRow = overdueBillsRes.rows[0];
  const overdueBillsPaise = Number(overdueBillsRow?.overdue_paise ?? 0);

  const todayCollectionByMethod: Record<string, string> = {};
  for (const r of todayMethodRes.rows) {
    todayCollectionByMethod[r.method] = fromPaise(toPaise(r.total_amount));
  }

  const att = attentionRes.rows[0];
  const plSalesPaise = pl.operatingIncome.totalPaise;
  const grossProfitPaise = pl.grossProfit.amountPaise;
  const recTotalPaise = receivablesAging.totals.totalPaise;
  const arLedgerPaise = receivablesAging.ledgerTotalPaise;

  const cashBankAccountsSumPaise = sumPaise(
    summary.cashAndBankAccounts.map((a) => a.balancePaise)
  );
  // Ledger cash+bank balance from DB directly for integrity check
  const cashBankLedgerRes = await query<{ bal: string }>(
    `SELECT COALESCE(SUM(l.debit_paise - l.credit_paise), 0)::bigint::text AS bal
     FROM accounting_ledger_lines l
     JOIN accounting_ledger_entries e ON e.id = l.entry_id
     JOIN accounting_accounts a ON a.id = l.account_id AND a.user_id = l.user_id
     WHERE l.user_id = $1
       AND a.deleted_at IS NULL
       AND a.is_active = TRUE
       AND (a.subtype IN ('cash', 'bank') OR a.system_key IN ('cash', 'bank', 'upi'))
       AND e.entry_date <= $2::date`,
    [businessId, today]
  );
  const cashBankLedgerPaise = Number(cashBankLedgerRes.rows[0]?.bal ?? 0);

  const salesDiffPaise = curSalesPaise - plSalesPaise;
  const recDiffPaise = recTotalPaise - arLedgerPaise;
  const cashBankDiffPaise = cashBankAccountsSumPaise - cashBankLedgerPaise;

  const updatedAt = new Date().toISOString();

  const payload = {
    role,
    updatedAt,
    period: range,
    sales: {
      total: fromPaise(curSalesPaise),
      totalPaise: curSalesPaise,
      count: curCount,
      average: fromPaise(averageSalePaise),
      previousTotal: fromPaise(prevSalesPaise),
      change: salesChange.changeFormatted,
      changePaise: salesChange.changePaise,
      changeBps: salesChange.changeBps,
      changePercent: salesChange.changePercent,
      bySource: {
        counter: fromPaise(curCounterPaise),
        onlineStore: fromPaise(curStorePaise),
        invoicesOther: fromPaise(curWebOtherPaise),
      },
    },
    ...(isOwnerOrAccountant
      ? {
          money: {
            received: summary.received,
            paid: summary.paid,
            todayCollectionByMethod,
            cashAndBankAccounts: summary.cashAndBankAccounts.map((a) => ({
              accountId: a.accountId,
              code: a.code,
              name: a.name,
              balance: a.balance,
            })),
          },
          grossProfit: {
            amount: fromPaise(grossProfitPaise),
            amountPaise: grossProfitPaise,
            marginPercent: pl.grossMargin,
          },
        }
      : {}),
    receivables: {
      total: receivablesAging.totals.total,
      overdueTotal: fromPaise(overdueRecPaise),
      overdueCount: overdueRecCount,
      topOverdueCustomers,
    },
    payables: {
      total: payablesAging.totals.total,
      billsDue7Days: {
        count: billsDue7Row?.cnt ?? 0,
        amount: fromPaise(billsDue7Paise),
      },
      overdueBills: {
        count: overdueBillsRow?.cnt ?? 0,
        amount: fromPaise(overdueBillsPaise),
      },
    },
    attention: {
      newStoreOrders: att?.new_store_orders ?? 0,
      salesOrdersToInvoice: att?.confirmed_sales_orders ?? 0,
      expiringEstimates: att?.expiring_estimates ?? 0,
      remindersToday: {
        sent: att?.reminders_sent_today ?? 0,
        cap: reminderCap,
      },
      lowStockCount: lowStockRes.rows.length,
    },
    lowStock: lowStockRes.rows.map((r) => ({
      id: r.id,
      name: r.name,
      unit: r.unit,
      stockQty: Number(r.stock_qty),
      reorderLevel: r.reorder_level !== null ? Number(r.reorder_level) : null,
    })),
    topItems: {
      byValue: topItemsByValRes.rows.map((r) => ({
        itemId: r.item_id,
        name: r.name,
        quantity: Number(r.qty),
        sales: fromPaise(Number(r.sales_paise)),
      })),
      byQuantity: topItemsByQtyRes.rows.map((r) => ({
        itemId: r.item_id,
        name: r.name,
        quantity: Number(r.qty),
        sales: fromPaise(Number(r.sales_paise)),
      })),
    },
    dailySeries,
    integrity: {
      salesMatches: salesDiffPaise === 0,
      salesDiffPaise,
      receivablesMatches: recDiffPaise === 0,
      receivablesDiffPaise: recDiffPaise,
      cashAndBankMatches: cashBankDiffPaise === 0,
      cashAndBankDiffPaise: cashBankDiffPaise,
      allMatch: salesDiffPaise === 0 && recDiffPaise === 0 && cashBankDiffPaise === 0,
    },
  };

  dashboardCache.set(cacheKey, { payload, cachedAtMs: Date.now() });
  return payload;
}
