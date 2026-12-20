import { describe, expect, it } from "vitest";
import {
  computeBasisPointChange,
  resolveDashboardPeriod,
  zeroFillDailySeries,
} from "@/lib/accounting/owner-dashboard-math";

describe("Owner dashboard pure math: period ranges, basis points & series zero-fill", () => {
  it("computes today, 7d, month, and fy across month ends and leap day", () => {
    // Leap day 2024-02-29
    expect(resolveDashboardPeriod("today", "2024-02-29", 4)).toEqual({
      period: "today",
      from: "2024-02-29",
      to: "2024-02-29",
      prevFrom: "2024-02-28",
      prevTo: "2024-02-28",
      daysCount: 1,
    });

    // 7d across month boundary (2024-03-03 -> 2024-02-26..2024-03-03, prev 2024-02-19..2024-02-25)
    expect(resolveDashboardPeriod("7d", "2024-03-03", 4)).toEqual({
      period: "7d",
      from: "2024-02-26",
      to: "2024-03-03",
      prevFrom: "2024-02-19",
      prevTo: "2024-02-25",
      daysCount: 7,
    });

    // month on leap day
    expect(resolveDashboardPeriod("month", "2024-02-29", 4)).toEqual({
      period: "month",
      from: "2024-02-01",
      to: "2024-02-29",
      prevFrom: "2024-01-03",
      prevTo: "2024-01-31",
      daysCount: 29,
    });

    // fy with April start on 2026-06-15
    expect(resolveDashboardPeriod("fy", "2026-06-15", 4)).toEqual({
      period: "fy",
      from: "2026-04-01",
      to: "2026-06-15",
      prevFrom: "2026-01-15",
      prevTo: "2026-03-31",
      daysCount: 76,
    });
  });

  it("computes basis-point changes and returns '-' when previous base is zero", () => {
    expect(computeBasisPointChange(15000, 0)).toEqual({
      changePaise: 15000,
      changeFormatted: "150.00",
      changeBps: null,
      changePercent: "-",
    });

    expect(computeBasisPointChange(11250, 10000)).toEqual({
      changePaise: 1250,
      changeFormatted: "12.50",
      changeBps: 1250,
      changePercent: "+12.50%",
    });

    expect(computeBasisPointChange(7500, 10000)).toEqual({
      changePaise: -2500,
      changeFormatted: "-25.00",
      changeBps: -2500,
      changePercent: "-25.00%",
    });
  });

  it("zero-fills missing days in daily sales series", () => {
    const range = resolveDashboardPeriod("7d", "2026-08-10", 4);
    const series = zeroFillDailySeries(
      range,
      [
        { date: "2026-08-04", salesPaise: 10000 },
        { date: "2026-08-10", salesPaise: 25000 },
      ],
      [{ date: "2026-07-28", salesPaise: 5000 }]
    );
    expect(series).toHaveLength(7);
    expect(series[0]).toEqual({
      date: "2026-08-04",
      salesPaise: 10000,
      sales: "100.00",
      previousSalesPaise: 5000,
      previousSales: "50.00",
    });
    expect(series[1].salesPaise).toBe(0);
    expect(series[6].salesPaise).toBe(25000);
  });
});
