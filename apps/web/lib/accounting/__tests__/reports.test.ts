import { describe, expect, it } from "vitest";
import {
  getCurrentFinancialYearRange,
  parseValidDate,
  ReportValidationError,
  validateDateRange,
} from "../reports";

describe("reports date and range validation", () => {
  it("accepts valid YYYY-MM-DD dates and rejects fake calendar dates", () => {
    expect(parseValidDate("2026-04-01")).toBe("2026-04-01");
    expect(() => parseValidDate("2026-02-30")).toThrow(ReportValidationError);
    expect(() => parseValidDate("2026-13-01")).toThrow(ReportValidationError);
    expect(() => parseValidDate("01-04-2026")).toThrow(ReportValidationError);
  });

  it("enforces from <= to and maximum 5-year range", () => {
    expect(validateDateRange("2026-04-01", "2027-03-31")).toEqual({
      from: "2026-04-01",
      to: "2027-03-31",
    });
    expect(validateDateRange("2021-04-01", "2026-04-01")).toEqual({
      from: "2021-04-01",
      to: "2026-04-01",
    });
    expect(() => validateDateRange("2026-05-01", "2026-04-01")).toThrow(
      ReportValidationError
    );
    expect(() => validateDateRange("2021-04-01", "2026-04-02")).toThrow(
      ReportValidationError
    );
  });

  it("computes current financial year range from financial_year_start_month", () => {
    expect(getCurrentFinancialYearRange(4, "2026-12-06")).toEqual({
      from: "2026-04-01",
      to: "2027-03-31",
    });
    expect(getCurrentFinancialYearRange(4, "2026-02-15")).toEqual({
      from: "2025-04-01",
      to: "2026-03-31",
    });
    expect(getCurrentFinancialYearRange(1, "2026-07-10")).toEqual({
      from: "2026-01-01",
      to: "2026-12-31",
    });
  });
});
