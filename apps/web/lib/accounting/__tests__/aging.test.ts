import { describe, expect, it } from "vitest";
import {
  classifyAgingBucket,
  computeBucketPercentages,
  computeDaysOverdue,
  isOnOrBeforeDate,
  validateAgingAsOfDate,
  validateAgingBasis,
} from "../aging-math";

describe("Aging math & bucket boundaries", () => {
  it("classifies boundary days 0, 1, 30, 31, 60, 61, 90, 91 accurately", () => {
    expect(classifyAgingBucket(-5)).toBe("not_due");
    expect(classifyAgingBucket(0)).toBe("not_due");
    expect(classifyAgingBucket(1)).toBe("1_30");
    expect(classifyAgingBucket(30)).toBe("1_30");
    expect(classifyAgingBucket(31)).toBe("31_60");
    expect(classifyAgingBucket(60)).toBe("31_60");
    expect(classifyAgingBucket(61)).toBe("61_90");
    expect(classifyAgingBucket(90)).toBe("61_90");
    expect(classifyAgingBucket(91)).toBe("over_90");
  });

  it("computes calendar day differences across month ends and basis switches", () => {
    expect(computeDaysOverdue("2026-03-31", "2026-02-28")).toBe(31);
    expect(classifyAgingBucket(computeDaysOverdue("2026-03-31", "2026-02-28"))).toBe("31_60");

    // Basis switch: doc date 2026-05-01, due date 2026-05-31, asOf 2026-06-15
    const byDue = computeDaysOverdue("2026-06-15", "2026-05-31");
    const byDoc = computeDaysOverdue("2026-06-15", "2026-05-01");
    expect(byDue).toBe(15);
    expect(byDoc).toBe(45);
    expect(classifyAgingBucket(byDue)).toBe("1_30");
    expect(classifyAgingBucket(byDoc)).toBe("31_60");
  });

  it("filters as-of dates and validates basis/asOf", () => {
    expect(isOnOrBeforeDate("2026-05-31", "2026-05-31")).toBe(true);
    expect(isOnOrBeforeDate("2026-06-01", "2026-05-31")).toBe(false);
    expect(validateAgingBasis("due")).toBe("due");
    expect(validateAgingBasis("date")).toBe("date");
    expect(() => validateAgingBasis("invalid")).toThrow("due");
    expect(() => validateAgingAsOfDate("2099-01-01")).toThrow("later than tomorrow");
  });

  it("computes bucket percentages in integer basis points", () => {
    const pct = computeBucketPercentages(
      { not_due: 10000, "1_30": 20000, "31_60": 30000, "61_90": 0, over_90: 0 },
      60000
    );
    expect(pct).toEqual({
      not_due: "16.67",
      "1_30": "33.33",
      "31_60": "50.00",
      "61_90": "0.00",
      over_90: "0.00",
    });

    const pctExact = computeBucketPercentages(
      { not_due: 500000, "1_30": 370000, "31_60": 300000, "61_90": 200000, over_90: 60000 },
      1430000
    );
    expect(pctExact).toEqual({
      not_due: "34.96",
      "1_30": "25.87",
      "31_60": "20.98",
      "61_90": "13.99",
      over_90: "4.20",
    });
    const bpsSum = Object.values(pctExact).reduce(
      (s, v) => s + Math.round(Number(v) * 100),
      0
    );
    expect(bpsSum).toBe(10000);

    expect(
      computeBucketPercentages(
        { not_due: 0, "1_30": 0, "31_60": 0, "61_90": 0, over_90: 0 },
        0
      )
    ).toEqual({
      not_due: "0.00",
      "1_30": "0.00",
      "31_60": "0.00",
      "61_90": "0.00",
      over_90: "0.00",
    });
  });
});
