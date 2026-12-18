import crypto from "node:crypto";
import {
  INVALID_INVITE_MESSAGE,
  INVITE_TTL_DAYS,
  MAX_MEMBERS,
  MAX_PENDING_INVITES,
} from "@/lib/accounting/team-config";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeInviteEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidInviteEmail(email: string): boolean {
  const norm = normalizeInviteEmail(email);
  return norm.length >= 3 && norm.length <= 254 && EMAIL_RE.test(norm);
}

export function maskEmail(email: string): string {
  const norm = normalizeInviteEmail(email);
  const at = norm.indexOf("@");
  if (at <= 0) return "***";
  const local = norm.slice(0, at);
  const domain = norm.slice(at + 1);
  if (local.length <= 1) return `${local[0]}***@${domain}`;
  return `${local[0]}***@${domain}`;
}

export function hashInviteToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateInviteToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashInviteToken(rawToken) };
}

export function computeInviteExpiry(now: Date = new Date()): Date {
  return new Date(now.getTime() + INVITE_TTL_DAYS * 24 * 60 * 60 * 1000);
}

export function isInviteExpired(expiresAt: string | Date, now: Date = new Date()): boolean {
  const expMs = expiresAt instanceof Date ? expiresAt.getTime() : new Date(expiresAt).getTime();
  return !Number.isFinite(expMs) || expMs <= now.getTime();
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function checkMemberLimit(currentNonOwnerMembers: number): string | null {
  if (currentNonOwnerMembers >= MAX_MEMBERS) {
    return `Team member limit reached (maximum ${MAX_MEMBERS} members excluding the owner).`;
  }
  return null;
}

export function checkPendingInviteLimit(currentPendingInvites: number): string | null {
  if (currentPendingInvites >= MAX_PENDING_INVITES) {
    return `Pending invitation limit reached (maximum ${MAX_PENDING_INVITES} pending invites).`;
  }
  return null;
}

export function buildGenericInvalidInvite(): { valid: false; error: string } {
  return { valid: false, error: INVALID_INVITE_MESSAGE };
}
