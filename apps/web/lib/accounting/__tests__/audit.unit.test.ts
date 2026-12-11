import { describe, expect, it, vi } from "vitest";

vi.mock("@/auth", () => ({
  auth: async () => null,
  normalizeUserRole: (r: unknown) => (r === "accountant" || r === "staff" ? r : "owner"),
}));
import {
  AUDIT_SIZE_LIMIT, capAuditPayload, computeChanges, csvEscape, csvSafeCell,
  decodeAuditCursor, diffLines, encodeAuditCursor, formatAuditDate,
  formatAuditValue, formatIndianRupees, maskIp, truncateUserAgent,
} from "@/lib/accounting/audit-math";
import {
  isPhoneLikeKey, isRedactedKey, maskPhone, redactForAudit, redactSnapshot,
} from "@/lib/accounting/audit-redact";
import { clampAuditLimit } from "@/lib/accounting/audit";

describe("computeChanges", () => {
  it("detects scalar changes with rupee-string money compare (no floats)", () => {
    const r = computeChanges(
      { total: "100.00", status: "draft", name: "Acme" },
      { total: "125.50", status: "draft", name: "Acme" }
    );
    expect(r.isNoop).toBe(false);
    expect(r.summary).toContain("Rs 100.00");
    expect(r.summary).toContain("Rs 125.50");
    expect((r.changes as Record<string, { from: string; to: string }>).total).toEqual({ from: "100.00", to: "125.50" });
  });

  it("treats equal money in different string forms as a no-op", () => {
    expect(computeChanges({ amount: "100" }, { amount: "100.00" }).isNoop).toBe(true);
  });

  it("ignores updated_at noise", () => {
    const r = computeChanges({ name: "A", updated_at: "2026-01-01" }, { name: "A", updated_at: "2026-01-02" });
    expect(r.isNoop).toBe(true);
  });

  it("formats dates in summaries", () => {
    const r = computeChanges({ due_date: "2026-01-15" }, { due_date: "2026-02-01" });
    expect(r.summary).toContain("15 Jan 2026");
    expect(formatAuditDate("2026-02-01")).toBe("01 Feb 2026");
  });

  it("diffs lines: added, removed, changed", () => {
    const before = [
      { id: "1", description: "Widget", quantity: "2", rate: "10.00", amount: "20.00" },
      { id: "2", description: "Gadget", quantity: "1", rate: "5.00", amount: "5.00" },
    ];
    const after = [
      { id: "1", description: "Widget", quantity: "3", rate: "10.00", amount: "30.00" },
      { id: "3", description: "New", quantity: "1", rate: "7.00", amount: "7.00" },
    ];
    const d = diffLines(before, after);
    expect(d.added).toHaveLength(1);
    expect(d.removed).toHaveLength(1);
    expect(d.changed).toHaveLength(1);
    const r = computeChanges({ lines: before }, { lines: after }, { linesKey: "lines" });
    expect(r.summary.toLowerCase()).toContain("line");
  });

  it("redacts secret fields from changes", () => {
    const r = computeChanges({ password_hash: "x", name: "A" }, { password_hash: "y", name: "B" });
    expect(JSON.stringify(r.changes ?? {})).not.toContain("password_hash");
  });

describe("formatting", () => {
  it("formats Indian rupees from strings without floats", () => {
    expect(formatIndianRupees("1234567.89")).toBe("Rs 12,34,567.89");
    expect(formatIndianRupees(0)).toBe("Rs 0.00");
    expect(formatAuditValue("amount_paise", "15050")).toContain("150.50");
    expect(formatAuditValue("reminders_enabled", true)).toBe("Yes");
    expect(formatAuditValue("reminders_enabled", false)).toBe("No");
  });
});

describe("capAuditPayload", () => {
  it("truncates oversized payloads with marker under the limit", () => {
    const big: Record<string, unknown> = {};
    for (let i = 0; i < 200; i++) big[`k${i}`] = "x".repeat(500);
    const capped = capAuditPayload(big) as Record<string, unknown>;
    expect(capped.truncated).toBe(true);
    expect(Buffer.byteLength(JSON.stringify(capped), "utf8")).toBeLessThanOrEqual(AUDIT_SIZE_LIMIT);
  });
  it("passes small payloads through unchanged", () => {
    expect(capAuditPayload({ a: 1 })).toEqual({ a: 1 });
  });
});

describe("masking", () => {
  it("masks IPv4 to /24 and IPv6 to /48", () => {
    expect(maskIp("203.0.113.87")).toBe("203.0.113.0");
    expect(maskIp("2001:db8:abcd:1234::1")).toBe("2001:db8:abcd::");
    expect(maskIp("")).toBeNull();
    expect(maskIp("not-an-ip")).toBeNull();
  });
  it("truncates user agent", () => {
    expect(truncateUserAgent("x".repeat(500))).toHaveLength(200);
  });
  it("masks phones to last 4 digits", () => {
    expect(maskPhone("+91 98765 43210")).toMatch(/3210$/);
    expect(maskPhone("+91 98765 43210")).not.toContain("98765");
    expect(isPhoneLikeKey("whatsapp_number")).toBe(true);
  });
});

describe("cursor + limit", () => {
  it("round-trips seq cursors and rejects garbage", () => {
    expect(decodeAuditCursor(encodeAuditCursor(42))).toBe(42);
    expect(decodeAuditCursor("!!!")).toBeNull();
    expect(decodeAuditCursor(encodeAuditCursor(0))).toBeNull();
  });
  it("clamps list limit to 100", () => {
    expect(clampAuditLimit(500)).toBe(100);
    expect(clampAuditLimit(undefined)).toBe(50);
    expect(clampAuditLimit(0)).toBe(50);
  });
});

describe("csv injection guard", () => {
  it("quote-prefixes formula-leading cells", () => {
    expect(csvSafeCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvSafeCell("+cmd")).toBe("'+cmd");
    expect(csvSafeCell("-2+3")).toBe("'-2+3");
    expect(csvSafeCell("@SUM(1)")).toBe("'@SUM(1)");
    expect(csvSafeCell("plain")).toBe("plain");
    expect(csvEscape('a,"b"')).toBe('"a,""b"""');
  });
});

describe("redaction", () => {
  it("drops secrets, masks phones, drops reminder message text", () => {
    const out = redactForAudit({
      name: "Acme",
      password_hash: "hash",
      api_key: "k",
      phone: "+919876543210",
      whatsapp_number: "+919876543210",
      reminder_message: "hey pay me",
      nested: { token: "t", note: "ok" },
    }) as Record<string, unknown>;
    expect(out.name).toBe("Acme");
    expect(out.password_hash).toBeUndefined();
    expect(out.api_key).toBeUndefined();
    expect(String(out.phone)).not.toContain("98765");
    expect(String(out.whatsapp_number)).toMatch(/3210$/);
    expect(out.reminder_message).toBeUndefined();
    expect((out.nested as Record<string, unknown>).token).toBeUndefined();
    expect(isRedactedKey("access_token")).toBe(true);
    expect(redactSnapshot(null)).toBeNull();
  });
});

});
