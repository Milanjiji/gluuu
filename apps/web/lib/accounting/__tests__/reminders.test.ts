import { describe, expect, it } from "vitest";
import {
  DEFAULT_REMINDER_LINE_TEMPLATE,
  DEFAULT_REMINDER_TEMPLATE,
  MAX_MESSAGE_LENGTH,
  REMINDER_LINE_PLACEHOLDERS,
  REMINDER_PLACEHOLDERS,
} from "@/lib/accounting/reminders-config";
import {
  buildWhatsAppLink,
  computeCooldownStatus,
  formatIndianNumberPaise,
  formatReminderDate,
  isWithinQuietHours,
  maskPhone,
  normalizeWhatsAppNumber,
  renderReminderText,
  validatePlaceholders,
} from "@/lib/accounting/reminders-math";

describe("Reminders Math & Eligibility", () => {
  it("formats Indian grouping and DD MMM YYYY dates from paise", () => {
    expect(formatIndianNumberPaise(12500050)).toBe("1,25,000.50");
    expect(formatIndianNumberPaise(99900)).toBe("999.00");
    expect(formatIndianNumberPaise(10000000)).toBe("1,00,000.00");
    expect(formatReminderDate("2026-08-05")).toBe("05 Aug 2026");
  });

  it("renders placeholders, caps invoice list at 10 + 'and N more', caps at 3500 chars, and preserves special chars", () => {
    const invoices = Array.from({ length: 13 }, (_, idx) => ({
      id: `inv-${idx + 1}`,
      invoiceNumber: `INV-${idx + 1}`,
      issueDate: "2026-07-01",
      dueDate: "2026-07-16",
      duePaise: 100000,
      daysOverdue: 15 + idx,
    }));

    const rendered = renderReminderText({
      template: DEFAULT_REMINDER_TEMPLATE,
      lineTemplate: DEFAULT_REMINDER_LINE_TEMPLATE,
      customerName: "A & B <Traders> 'Pvt'",
      businessName: "Gluuu & Co",
      asOfDate: "2026-08-05",
      invoices,
    });

    expect(rendered.invoiceIds.length).toBe(13);
    expect(rendered.text).toContain("Hello A & B <Traders> 'Pvt'");
    expect(rendered.text).toContain("Rs 13,000.00");
    expect(rendered.text).toContain("05 Aug 2026");
    expect(rendered.text).toContain("INV-10 ");
    expect(rendered.text).not.toContain("INV-11 ");
    expect(rendered.text).toContain("and 3 more");
    expect(rendered.text).toContain("Oldest overdue: 27 days.");

    // 3500 char cap
    const longRendered = renderReminderText({
      template: `{customer} ${"X".repeat(4000)}`,
      lineTemplate: DEFAULT_REMINDER_LINE_TEMPLATE,
      customerName: "LongCust",
      businessName: "Biz",
      asOfDate: "2026-08-05",
      invoices: invoices.slice(0, 1),
    });
    expect(longRendered.text.length).toBe(MAX_MESSAGE_LENGTH);
    expect(longRendered.text.endsWith("...")).toBe(true);
  });

  it("rejects unknown placeholders in templates", () => {
    expect(validatePlaceholders(DEFAULT_REMINDER_TEMPLATE, REMINDER_PLACEHOLDERS)).toEqual({
      ok: true,
    });
    expect(
      validatePlaceholders(DEFAULT_REMINDER_LINE_TEMPLATE, REMINDER_LINE_PLACEHOLDERS)
    ).toEqual({ ok: true });
    expect(validatePlaceholders("Hi {customer} {secret_token}", REMINDER_PLACEHOLDERS)).toEqual({
      ok: false,
      unknown: ["secret_token"],
    });
  });

  it("normalizes and validates phone numbers cleanly", () => {
    expect(normalizeWhatsAppNumber("+91 98765-43210")).toEqual({
      ok: true,
      digits: "919876543210",
      e164: "+919876543210",
      jid: "919876543210@s.whatsapp.net",
    });
    expect(normalizeWhatsAppNumber("9876543210")).toEqual({
      ok: true,
      digits: "919876543210",
      e164: "+919876543210",
      jid: "919876543210@s.whatsapp.net",
    });
    expect(normalizeWhatsAppNumber("+1 (415) 555-2671")).toEqual({
      ok: true,
      digits: "14155552671",
      e164: "+14155552671",
      jid: "14155552671@s.whatsapp.net",
    });
    expect(normalizeWhatsAppNumber("12345").ok).toBe(false);
    expect(normalizeWhatsAppNumber("98765abcde").ok).toBe(false);
    expect(normalizeWhatsAppNumber("").ok).toBe(false);
  });

  it("evaluates quiet hours across midnight, cooldown boundary at exactly N days, wa.me links, and masking", () => {
    // Across midnight: 21:00 -> 08:00
    expect(isWithinQuietHours("21:00", "21:00", "08:00")).toBe(true);
    expect(isWithinQuietHours("23:45", "21:00", "08:00")).toBe(true);
    expect(isWithinQuietHours("07:59", "21:00", "08:00")).toBe(true);
    expect(isWithinQuietHours("08:00", "21:00", "08:00")).toBe(false);
    expect(isWithinQuietHours("14:30", "21:00", "08:00")).toBe(false);

    // Cooldown boundary: sent 2026-08-01, cooldownDays = 3
    expect(
      computeCooldownStatus("2026-08-01T10:00:00Z", 3, "2026-08-03", "Asia/Kolkata")
    ).toEqual({ inCooldown: true, cooldownEndsOn: "2026-08-04" });
    expect(
      computeCooldownStatus("2026-08-01T10:00:00Z", 3, "2026-08-04", "Asia/Kolkata")
    ).toEqual({ inCooldown: false, cooldownEndsOn: null });

    // wa.me link and masking
    expect(buildWhatsAppLink("+91 98765 43210", "Pay Rs 1,000.00\nThanks")).toBe(
      "https://wa.me/919876543210?text=Pay%20Rs%201%2C000.00%0AThanks"
    );
    expect(maskPhone("+919876543210")).toBe("********3210");
  });
});
