import { describe, expect, it } from "vitest";
import {
  buildGenericInvalidInvite,
  checkMemberLimit,
  checkPendingInviteLimit,
  computeInviteExpiry,
  escapeHtml,
  generateInviteToken,
  hashInviteToken,
  isInviteExpired,
  isValidInviteEmail,
  maskEmail,
  normalizeInviteEmail,
} from "@/lib/accounting/team-invites-math";
import {
  INVALID_INVITE_MESSAGE,
  INVITE_TTL_DAYS,
  MAX_MEMBERS,
  MAX_PENDING_INVITES,
} from "@/lib/accounting/team-config";

describe("Team Invites pure helpers (team-invites-math)", () => {
  it("generates unique 32-byte base64url tokens and deterministic sha256 hex hashes", () => {
    const a = generateInviteToken();
    const b = generateInviteToken();
    expect(a.rawToken).not.toBe(b.rawToken);
    expect(a.rawToken.length).toBeGreaterThanOrEqual(40);
    expect(a.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(hashInviteToken(a.rawToken)).toBe(a.tokenHash);
  });

  it("normalizes, validates, and masks emails cleanly", () => {
    expect(normalizeInviteEmail("  Alice.Smith@Example.COM ")).toBe("alice.smith@example.com");
    expect(isValidInviteEmail("alice@example.com")).toBe(true);
    expect(isValidInviteEmail("bad-email")).toBe(false);
    expect(isValidInviteEmail(`${"a".repeat(250)}@b.com`)).toBe(false);

    expect(maskEmail("alice@gmail.com")).toBe("a***@gmail.com");
    expect(maskEmail("x@domain.co")).toBe("x***@domain.co");
    expect(maskEmail("invalid")).toBe("***");
  });

  it("derives expiry cleanly from INVITE_TTL_DAYS", () => {
    const now = new Date("2026-08-01T10:00:00.000Z");
    const exp = computeInviteExpiry(now);
    expect(exp.getTime() - now.getTime()).toBe(INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);
    expect(isInviteExpired(exp, new Date("2026-08-08T09:59:59.000Z"))).toBe(false);
    expect(isInviteExpired(exp, new Date("2026-08-08T10:00:00.000Z"))).toBe(true);
    expect(isInviteExpired("2026-07-01T00:00:00.000Z", now)).toBe(true);
  });

  it("enforces member and pending invite limits and generic error uniformity", () => {
    expect(checkMemberLimit(MAX_MEMBERS - 1)).toBeNull();
    expect(checkMemberLimit(MAX_MEMBERS)).toContain(String(MAX_MEMBERS));
    expect(checkPendingInviteLimit(MAX_PENDING_INVITES - 1)).toBeNull();
    expect(checkPendingInviteLimit(MAX_PENDING_INVITES)).toContain(String(MAX_PENDING_INVITES));
    expect(buildGenericInvalidInvite()).toEqual({ valid: false, error: INVALID_INVITE_MESSAGE });
  });

  it("escapes HTML special characters in user-supplied text", () => {
    expect(escapeHtml(`<script>alert("x&y'z")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&amp;y&#39;z&quot;)&lt;/script&gt;"
    );
  });
});
