import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

/**
 * Static guard: no file under app/api, lib/accounting, or app/(app) may call
 * auth() or read session.user.id for scoping outside resolveBusinessContext,
 * except the explicit allowlist below with a documented reason per entry.
 */
const WEB_ROOT = path.resolve(__dirname, "../../..");

const ALLOWLIST: Record<string, string> = {
  "lib/accounting/business-context.ts":
    "Central resolveBusinessContext() resolver; sole place reading auth() for business/actor scope.",
  "app/api/account/delete/route.ts":
    "Self-account deletion endpoint; identifies the signed-in person deleting their own auth_users row.",
  "app/api/whatsapp/events/route.ts":
    "Personal WhatsApp SSE stream; signs x-user-token with the signed-in person's own id.",
  "app/api/auth/[...nextauth]/route.ts":
    "NextAuth route handler.",
};

function walk(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__tests__" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) out.push(full);
  }
  return out;
}

describe("Team access static auth/scoping guard", () => {
  it("forbids direct auth() or session.user.id outside the explicit allowlist", () => {
    const scanRoots = ["app/api", "lib/accounting", "app/(app)"];
    const files = scanRoots.flatMap((r) => walk(path.join(WEB_ROOT, r)));
    expect(files.length).toBeGreaterThan(50);

    const violations: Array<{ file: string; reason: string }> = [];
    for (const f of files) {
      const rel = path.relative(WEB_ROOT, f).split(path.sep).join("/");
      if (ALLOWLIST[rel]) continue;
      const src = fs.readFileSync(f, "utf8");
      if (/\bauth\s*\(/.test(src)) {
        violations.push({ file: rel, reason: "direct auth() call" });
      }
      if (/session\.user\.id/.test(src)) {
        violations.push({ file: rel, reason: "direct session.user.id read" });
      }
    }

    expect(violations).toEqual([]);
  });

  it("allowlist entries all exist (no stale entries)", () => {
    for (const rel of Object.keys(ALLOWLIST)) {
      expect(fs.existsSync(path.join(WEB_ROOT, rel)), rel).toBe(true);
    }
  });
});
