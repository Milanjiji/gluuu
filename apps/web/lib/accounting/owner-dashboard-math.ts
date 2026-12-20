import { fromPaise } from "@/lib/accounting/money";

export type DashboardPeriod = "today" | "7d" | "month" | "fy";

export interface DashboardPeriodRange {
  period: DashboardPeriod;
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  daysCount: number;
}

function parseYmd(ymd: string): { y: number; m: number; d: number } {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) throw new Error(`Invalid date: ${ymd}`);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== mo ||
    dt.getUTCDate() !== d
  ) {
    throw new Error(`Non-existent calendar date: ${ymd}`);
  }
  return { y, m: mo, d };
}

function formatYmd(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function addDaysYmd(ymd: string, deltaDays: number): string {
  const { y, m, d } = parseYmd(ymd);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDaysInclusive(from: string, to: string): number {
  const a = parseYmd(from);
  const b = parseYmd(to);
  const msA = Date.UTC(a.y, a.m - 1, a.d);
  const msB = Date.UTC(b.y, b.m - 1, b.d);
  return Math.floor((msB - msA) / 86_400_000) + 1;
}

export function resolveDashboardPeriod(
  period: DashboardPeriod,
  asOf: string,
  fyStartMonth = 4
): DashboardPeriodRange {
  const { y, m } = parseYmd(asOf);
  let from = asOf;
  const to = asOf;

  if (period === "today") {
    from = asOf;
  } else if (period === "7d") {
    from = addDaysYmd(asOf, -6);
  } else if (period === "month") {
    from = formatYmd(y, m, 1);
  } else if (period === "fy") {
    const startYear = m >= fyStartMonth ? y : y - 1;
    from = formatYmd(startYear, fyStartMonth, 1);
  }

  const daysCount = Math.min(366, Math.max(1, diffDaysInclusive(from, to)));
  const clampedFrom = daysCount === 366 && diffDaysInclusive(from, to) > 366
    ? addDaysYmd(to, -365)
    : from;
  const prevTo = addDaysYmd(clampedFrom, -1);
  const prevFrom = addDaysYmd(prevTo, -(daysCount - 1));

  return {
    period,
    from: clampedFrom,
    to,
    prevFrom,
    prevTo,
    daysCount,
  };
}

export interface ChangeMetric {
  changePaise: number;
  changeFormatted: string;
  changeBps: number | null;
  changePercent: string;
}

export function computeBasisPointChange(
  currentPaise: number,
  previousPaise: number
): ChangeMetric {
  const changePaise = currentPaise - previousPaise;
  const changeFormatted = fromPaise(changePaise);
  if (previousPaise === 0) {
    return {
      changePaise,
      changeFormatted,
      changeBps: null,
      changePercent: "-",
    };
  }
  // Exact BigInt half-up rounding for basis points
  const absPrev = BigInt(Math.abs(previousPaise));
  const num = BigInt(Math.abs(changePaise)) * BigInt(10000);
  const magBps = Number((num + absPrev / BigInt(2)) / absPrev);
  const changeBps = changePaise < 0 ? -magBps : magBps;
  const sign = changeBps > 0 ? "+" : changeBps < 0 ? "-" : "";
  const absBps = Math.abs(changeBps);
  const whole = Math.floor(absBps / 100);
  const frac = String(absBps % 100).padStart(2, "0");
  return {
    changePaise,
    changeFormatted,
    changeBps,
    changePercent: `${sign}${whole}.${frac}%`,
  };
}

export interface DailySeriesPoint {
  date: string;
  salesPaise: number;
  sales: string;
  previousSalesPaise: number;
  previousSales: string;
}

export function zeroFillDailySeries(
  range: DashboardPeriodRange,
  currentRows: Array<{ date: string; salesPaise: number }>,
  previousRows: Array<{ date: string; salesPaise: number }>
): DailySeriesPoint[] {
  const curMap = new Map(currentRows.map((r) => [r.date, r.salesPaise]));
  const prevMap = new Map(previousRows.map((r) => [r.date, r.salesPaise]));
  const out: DailySeriesPoint[] = [];

  for (let i = 0; i < range.daysCount; i += 1) {
    const curDate = addDaysYmd(range.from, i);
    const prevDate = addDaysYmd(range.prevFrom, i);
    const curPaise = curMap.get(curDate) ?? 0;
    const prevPaise = prevMap.get(prevDate) ?? 0;
    out.push({
      date: curDate,
      salesPaise: curPaise,
      sales: fromPaise(curPaise),
      previousSalesPaise: prevPaise,
      previousSales: fromPaise(prevPaise),
    });
  }
  return out;
}
