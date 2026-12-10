import { describe, expect, it } from "vitest";
import { B2C_LARGE_THRESHOLD_PAISE } from "../gst-config";
import {
  computeGstinChecksum,
  computeIndicativeUtilisation,
  formatReturnPeriodMMYYYY,
  getDefaultLastCompletedMonth,
  isB2clEligible,
  isValidGstin,
  validateGstin,
  validateGstPeriod,
} from "../gst-math";

describe("GST math & rules", () => {
  it("validates GSTIN format, state code, and checksum", () => {
    const prefix = "29ABCDE1234F1Z";
    const check = computeGstinChecksum(prefix);
    const validGstin = `${prefix}${check}`;
    expect(isValidGstin(validGstin)).toBe(true);
    expect(validateGstin(validGstin.toLowerCase()).valid).toBe(true);

    // Wrong checksum character
    const wrongCheck = check === "A" ? "B" : "A";
    const badChecksumGstin = `${prefix}${wrongCheck}`;
    expect(isValidGstin(badChecksumGstin)).toBe(false);
    expect(validateGstin(badChecksumGstin).reason).toContain("checksum");

    // Invalid state code 99
    expect(isValidGstin(`99ABCDE1234F1Z${computeGstinChecksum("99ABCDE1234F1Z")}`)).toBe(false);

    // Malformed pattern
    expect(isValidGstin("29ABC")).toBe(false);
    expect(isValidGstin("")).toBe(false);
  });

  it("enforces B2CL threshold strictly above 2,50,000 rupees", () => {
    expect(B2C_LARGE_THRESHOLD_PAISE).toBe(25_000_000);
    // Exactly at limit -> NOT B2CL
    expect(
      isB2clEligible({
        isRegistered: false,
        isInterState: true,
        invoiceTotalPaise: 25_000_000,
      })
    ).toBe(false);
    // 1 paisa above -> B2CL
    expect(
      isB2clEligible({
        isRegistered: false,
        isInterState: true,
        invoiceTotalPaise: 25_000_001,
      })
    ).toBe(true);
    // Intra-state above limit -> NOT B2CL
    expect(
      isB2clEligible({
        isRegistered: false,
        isInterState: false,
        invoiceTotalPaise: 30_000_000,
      })
    ).toBe(false);
    // Registered customer above limit -> NOT B2CL (goes to B2B)
    expect(
      isB2clEligible({
        isRegistered: true,
        isInterState: true,
        invoiceTotalPaise: 30_000_000,
      })
    ).toBe(false);
  });

  it("validates GST period within single financial year and <= 12 months", () => {
    expect(validateGstPeriod("2026-04-01", "2027-03-31", 4)).toEqual({
      from: "2026-04-01",
      to: "2027-03-31",
    });
    expect(() => validateGstPeriod("2026-03-01", "2026-04-30", 4)).toThrow(
      "single financial year"
    );
    expect(() => validateGstPeriod("2026-05-01", "2026-04-01", 4)).toThrow(
      "from date cannot be after to date"
    );
    expect(getDefaultLastCompletedMonth("2026-01-15")).toEqual({
      from: "2025-12-01",
      to: "2025-12-31",
    });
    expect(formatReturnPeriodMMYYYY("2026-11-01")).toBe("112026");
  });

  it("computes indicative GSTR-3B cross-head ITC utilisation in standard order", () => {
    // Case 1: IGST credit surplus offsets CGST and SGST payable
    const c1 = computeIndicativeUtilisation({
      taxPayable: { igst: 10000, cgst: 20000, sgst: 20000 },
      itcAvailable: { igst: 35000, cgst: 5000, sgst: 5000 },
    });
    expect(c1.igstUsedFor).toEqual({ igst: 10000, cgst: 20000, sgst: 5000 });
    expect(c1.cashPayable).toEqual({ igst: 0, cgst: 0, sgst: 10000, total: 10000 });
    expect(c1.carryForwardItc).toEqual({ igst: 0, cgst: 5000, sgst: 0, total: 5000 });

    // Case 2: CGST credit surplus can offset IGST payable, but never SGST payable
    const c2 = computeIndicativeUtilisation({
      taxPayable: { igst: 10000, cgst: 5000, sgst: 10000 },
      itcAvailable: { igst: 0, cgst: 20000, sgst: 0 },
    });
    expect(c2.cgstUsedFor).toEqual({ igst: 10000, cgst: 5000 });
    expect(c2.cashPayable).toEqual({ igst: 0, cgst: 0, sgst: 10000, total: 10000 });
    expect(c2.carryForwardItc).toEqual({ igst: 0, cgst: 5000, sgst: 0, total: 5000 });
  });
});
