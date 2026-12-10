import { describe, expect, it } from "vitest";
import {
  classifyCashFlowCounter,
  classifyPnlAccount,
  computeChangePercent,
  computeMarginPercent,
  getFinancialYearStart,
  splitByLargestRemainder,
} from "../statements";

describe("statements pure helpers", () => {
  it("classifies P&L accounts by type and subtype", () => {
    expect(classifyPnlAccount("income", "sales")).toBe("operating_income");
    expect(classifyPnlAccount("income", "other_income")).toBe("non_operating_income");
    expect(classifyPnlAccount("income", "round_off")).toBe("non_operating_income");
    expect(classifyPnlAccount("expense", "cogs")).toBe("cogs");
    expect(classifyPnlAccount("expense", "operating_expense")).toBe("operating_expenses");
    expect(classifyPnlAccount("expense", "round_off")).toBe("non_operating_expenses");
    expect(classifyPnlAccount("asset", "cash")).toBeNull();
  });

  it("classifies cash flow counter lines by type and subtype", () => {
    expect(classifyCashFlowCounter("asset", "receivable")).toBe("customers");
    expect(classifyCashFlowCounter("liability", "payable")).toBe("vendors");
    expect(classifyCashFlowCounter("income", "sales")).toBe("other_income");
    expect(classifyCashFlowCounter("expense", "operating_expense")).toBe("expenses");
    expect(classifyCashFlowCounter("asset", "tax")).toBe("taxes");
    expect(classifyCashFlowCounter("liability", "tax")).toBe("taxes");
    expect(classifyCashFlowCounter("equity", "capital")).toBe("equity");
    expect(classifyCashFlowCounter("asset", "inventory")).toBe("inventory");
    expect(classifyCashFlowCounter("asset", "advance")).toBe("other");
  });

  it("computes margins and change percent with integer basis-point half-up math", () => {
    expect(computeMarginPercent(50000, 100000)).toBe("50.00");
    expect(computeMarginPercent(10000, 30000)).toBe("33.33");
    expect(computeMarginPercent(20000, 30000)).toBe("66.67");
    expect(computeMarginPercent(-5000, 20000)).toBe("-25.00");
    expect(computeMarginPercent(5000, 0)).toBe("-");
    expect(computeChangePercent(15000, 10000)).toBe("50.00");
    expect(computeChangePercent(10000, 0)).toBe("-");
  });

  it("computes financial year start for any date and start month", () => {
    expect(getFinancialYearStart("2026-04-01", 4)).toBe("2026-04-01");
    expect(getFinancialYearStart("2027-03-31", 4)).toBe("2026-04-01");
    expect(getFinancialYearStart("2026-03-15", 4)).toBe("2025-04-01");
    expect(getFinancialYearStart("2026-06-15", 1)).toBe("2026-01-01");
  });

  it("splits cash flow counter lines using largest remainder so parts sum exactly", () => {
    const parts = splitByLargestRemainder(100, [1, 1, 1]);
    expect(parts).toEqual([34, 33, 33]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(100);

    const oddParts = splitByLargestRemainder(10000, [3333, 3333, 3334]);
    expect(oddParts.reduce((a, b) => a + b, 0)).toBe(10000);
  });
});
