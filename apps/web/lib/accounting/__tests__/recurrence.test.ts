import { describe, expect, it } from "vitest";
import {
  canTransitionRecurringStatus,
  computeNextFailureState,
  listDueDates,
  nextRunAfter,
  nthOccurrence,
  todayInTimezone,
  validateRecurringPayload,
} from "@/lib/accounting/recurrence";

describe("Recurrence date math & rules", () => {
  it("clamps month-end from anchor day across all months and leap years", () => {
    const start = "2024-01-31";
    const expected = [
      "2024-01-31",
      "2024-02-29", // leap year
      "2024-03-31",
      "2024-04-30",
      "2024-05-31",
      "2024-06-30",
      "2024-07-31",
      "2024-08-31",
      "2024-09-30",
      "2024-10-31",
      "2024-11-30",
      "2024-12-31",
      "2025-01-31",
      "2025-02-28", // non-leap year
    ];
    for (let n = 0; n < expected.length; n += 1) {
      expect(nthOccurrence(start, "month", 1, n, 31)).toBe(expected[n]);
    }
  });

  it("handles yearly Feb 29, every 2 months, every 45 days, and interval 1 & 366", () => {
    expect(nthOccurrence("2024-02-29", "year", 1, 0, 29)).toBe("2024-02-29");
    expect(nthOccurrence("2024-02-29", "year", 1, 1, 29)).toBe("2025-02-28");
    expect(nthOccurrence("2024-02-29", "year", 1, 4, 29)).toBe("2028-02-29");

    expect(nthOccurrence("2026-01-31", "month", 2, 1, 31)).toBe("2026-03-31");
    expect(nthOccurrence("2026-01-31", "month", 2, 2, 31)).toBe("2026-05-31");

    expect(nthOccurrence("2026-01-01", "day", 45, 1)).toBe("2026-02-15");
    expect(nthOccurrence("2026-01-01", "day", 1, 5)).toBe("2026-01-06");
    expect(nthOccurrence("2026-01-01", "day", 366, 1)).toBe("2027-01-02");
  });

  it("respects end_date, max_occurrences, future start, today equal, and cap of 12", () => {
    // end_date exactly on a due date
    expect(
      listDueDates(
        {
          start_date: "2026-08-01",
          frequency_unit: "day",
          frequency_interval: 5,
          anchor_day: 1,
          end_date: "2026-08-11",
          max_occurrences: null,
          occurrences_created: 0,
        },
        "2026-08-20",
        12
      )
    ).toEqual(["2026-08-01", "2026-08-06", "2026-08-11"]);

    // max_occurrences reached
    expect(
      nextRunAfter({
        start_date: "2026-08-01",
        frequency_unit: "month",
        frequency_interval: 1,
        anchor_day: 1,
        end_date: null,
        max_occurrences: 2,
        occurrences_created: 2,
      })
    ).toBeNull();

    // start date in future
    expect(
      listDueDates(
        {
          start_date: "2026-09-01",
          frequency_unit: "day",
          frequency_interval: 1,
          anchor_day: 1,
          end_date: null,
          max_occurrences: null,
          occurrences_created: 0,
        },
        "2026-08-31",
        12
      )
    ).toEqual([]);

    // today equal to due date
    expect(
      listDueDates(
        {
          start_date: "2026-08-31",
          frequency_unit: "day",
          frequency_interval: 1,
          anchor_day: 31,
          end_date: null,
          max_occurrences: null,
          occurrences_created: 0,
        },
        "2026-08-31",
        12
      )
    ).toEqual(["2026-08-31"]);

    // cap of 12
    expect(
      listDueDates(
        {
          start_date: "2026-07-01",
          frequency_unit: "day",
          frequency_interval: 1,
          anchor_day: 1,
          end_date: null,
          max_occurrences: null,
          occurrences_created: 0,
        },
        "2026-08-31",
        12
      ).length
    ).toBe(12);
  });

  it("computes todayInTimezone accurately for Asia/Kolkata near UTC midnight", () => {
    const utcMoment = new Date("2026-08-15T20:00:00Z"); // 01:30 AM IST on Aug 16
    expect(todayInTimezone("Asia/Kolkata", utcMoment)).toBe("2026-08-16");
    expect(todayInTimezone("UTC", utcMoment)).toBe("2026-08-15");
  });

  it("validates payloads, status transitions, and 3-failure auto-pause", () => {
    expect(
      validateRecurringPayload("invoice", {
        contact_id: "00000000-0000-4000-8000-000000000001",
        lines: [{ description: "Retainer", quantity: 1, unit_price: 1000, gst_rate: 18 }],
      }).ok
    ).toBe(true);
    expect(
      validateRecurringPayload("invoice", {
        contact_id: "not-a-uuid",
        lines: [],
      }).ok
    ).toBe(false);

    expect(
      validateRecurringPayload("expense", {
        expense_account_id: "00000000-0000-4000-8000-000000000002",
        amount: 500,
        gst_amount: 90,
      }).ok
    ).toBe(true);
    expect(
      validateRecurringPayload("expense", {
        expense_account_id: "00000000-0000-4000-8000-000000000002",
        amount: -10,
      }).ok
    ).toBe(false);

    expect(canTransitionRecurringStatus("active", "paused")).toBe(true);
    expect(canTransitionRecurringStatus("paused", "active")).toBe(true);
    expect(canTransitionRecurringStatus("completed", "active")).toBe(false);

    expect(computeNextFailureState(0)).toEqual({ nextFailures: 1, nextStatus: "active" });
    expect(computeNextFailureState(1)).toEqual({ nextFailures: 2, nextStatus: "active" });
    expect(computeNextFailureState(2)).toEqual({ nextFailures: 3, nextStatus: "paused" });
  });
});
