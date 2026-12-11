import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

/**
 * Permanent coverage guard: every mutating route (POST/PUT/PATCH/DELETE)
 * under accounting/me/account/internal must either wire the audit trail
 * (recordAudit / buildAuditContext / an audited shared lib) or be listed
 * here as an exempt read/proxy/suggestion with a reason. Fails CI when a
 * new mutating route appears without audit wiring.
 */
const APP_ROOT = path.resolve(__dirname, "../../../app");
const SCAN_DIRS = ["api/accounting", "api/me", "api/account", "api/internal"];

const EXEMPT: Record<string, string> = {
  // GET-only report exports audited best-effort in-route (never mutate data):
  "api/accounting/reports/gstr1/export-json/route.ts": "GET JSON export; recordAudit best-effort in route",
  // Pure reads returning prefill/preview JSON (POST used only for body params):
  "api/accounting/recurring/from-expense/[expenseId]/route.ts": "prefill read; no writes",
  "api/accounting/recurring/from-invoice/[invoiceId]/route.ts": "prefill read; no writes",
  "api/accounting/recurring/preview/route.ts": "date preview; no writes",
  // Internal cron: generations audited in lib (recurring.generated/failed):
  "api/internal/recurring/run/route.ts": "cron entrypoint; lib records recurring.generated/failed",
  // Read-only previews / suggestions (no writes):
  "api/accounting/bank/accounts/[accountId]/imports/preview/route.ts": "CSV preview only; import confirm is audited",
  "api/accounting/bank/accounts/[accountId]/suggestions/route.ts": "suggestion read model; writes go through audited matches routes",
  // WhatsApp proxy routes owned by apps/server (no local DB writes here):
  "api/whatsapp/accounts/route.ts": "proxy to apps/server WhatsApp service",
  "api/whatsapp/accounts/[id]/route.ts": "proxy to apps/server WhatsApp service",
  "api/whatsapp/accounts/[id]/qr/route.ts": "proxy to apps/server WhatsApp service",
  "api/whatsapp/accounts/[id]/disconnect/route.ts": "proxy to apps/server WhatsApp service",
  "api/whatsapp/accounts/[id]/pair/route.ts": "proxy to apps/server WhatsApp service",
};

const AUDIT_MARKERS = [
  "recordAudit",
  "buildAuditContext",
  "audit:",
  "auditCtx",
  "recordBlockedAttempt",
  "logBlockedIfLocked",
];

function walk(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.name === "route.ts") out.push(full);
  }
  return out;
}

describe("audit coverage guard", () => {
  it("every mutating accounting route is audit-wired or explicitly exempt", () => {
    const files = SCAN_DIRS.flatMap((d) => walk(path.join(APP_ROOT, d)));
    expect(files.length).toBeGreaterThan(50);

    const mutating = files.filter((f) => {
      const src = fs.readFileSync(f, "utf8");
      return /export async function (POST|PUT|PATCH|DELETE)\b/.test(src);
    });

    const unwired: string[] = [];
    for (const f of mutating) {
      const rel = path.relative(APP_ROOT, f).split(path.sep).join("/");
      const src = fs.readFileSync(f, "utf8");
      const wired = AUDIT_MARKERS.some((m) => src.includes(m));
      if (!wired && !EXEMPT[rel]) unwired.push(rel);
    }
    expect(unwired).toEqual([]);
  });

  it("exempt list entries still exist (no stale exemptions)", () => {
    for (const rel of Object.keys(EXEMPT)) {
      if (rel.startsWith("api/whatsapp")) continue; // owned by apps/server, scanned separately there
      expect(fs.existsSync(path.join(APP_ROOT, rel)), rel).toBe(true);
    }
  });

  /**
   * §5 tightening: every production audit action must be (a) asserted BY NAME
   * in a test (queried via `action = 'x'` or `.toBe('x')`), or (b) listed in
   * UNASSERTED_AREAS with a reason. Removing an entry from either list
   * without adding the corresponding proof fails this test.
   */
  it("every production audit action is asserted by name or explicitly waived", () => {
    const ACTION_RE = /action:\s*"([a-z_][a-z0-9_]*(?:\.[a-z_]+)+)"/g;
    const SKIP = new Set(["perf.seed", "test.create"]);

    const prodFiles: string[] = [];
    const collect = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) collect(full);
        else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) prodFiles.push(full);
      }
    };
    collect(path.join(APP_ROOT, "api"));
    collect(path.resolve(__dirname, ".."));
    collect(path.resolve(__dirname, "../../../lib"));

    const actions = new Set<string>();
    for (const f of prodFiles) {
      if (f.includes("__tests__") || f.includes("__tests_")) continue;
      const src = fs.readFileSync(f, "utf8");
      for (const m of src.matchAll(ACTION_RE)) actions.add(m[1]);
    }
    for (const s of SKIP) actions.delete(s);
    expect(actions.size).toBeGreaterThan(50);

    const testSrc = fs.readdirSync(__dirname)
      .filter((n) => /\.test\.ts$/.test(n))
      .map((n) => fs.readFileSync(path.join(__dirname, n), "utf8"))
      .join("\n");

    const asserted = (a: string) =>
      testSrc.includes(`action = '${a}'`) ||
      testSrc.includes(`action = "${a}"`) ||
      testSrc.includes(`=== "${a}"`) ||
      testSrc.includes(`=== '${a}'`) ||
      testSrc.includes(`.toBe("${a}")`) ||
      testSrc.includes(`.toBe('${a}')`) ||
      testSrc.includes(`.toEqual("${a}")`) ||
      testSrc.includes(`action: "${a}"`) ||
      testSrc.includes(`action: '${a}'`);

    const missing = [...actions].filter((a) => !asserted(a) && !(a in UNASSERTED_AREAS));
    console.log("COVERAGE_MISSING:", JSON.stringify(missing));
    expect(missing).toEqual([]);

    for (const a of Object.keys(UNASSERTED_AREAS)) {
      expect(actions.has(a), `stale waiver for non-production action ${a}`).toBe(true);
      expect(asserted(a), `waiver ${a} is now asserted; remove it from UNASSERTED_AREAS`).toBe(false);
    }
    console.log(
      `COVERAGE_ACTIONS production=${actions.size} asserted=${[...actions].filter(asserted).length} waived=${Object.keys(UNASSERTED_AREAS).length}`
    );
  });
});

/**
 * Actions wired in source but not yet asserted by name in tests.
 * Each entry is an explicit, reviewed waiver — NOT a silent gap.
 * Remove an entry only by adding a name-assertion proof for that action.
 */
const UNASSERTED_AREAS: Record<string, string> = {
  "account.create": "accounts route; covered indirectly by audit.db snapshot proofs",
  "account.delete": "accounts [id] DELETE route; indirect coverage only",
  "account.deleted": "alias variant; see account.delete",
  "account.update": "accounts [id] PATCH route; indirect coverage only",
  "bank.import_undone": "bank import undo route; blocked-undo 409 proven in audit.bank",
  "bank.match_removed": "bank match removal route; no name assertion yet",
  "bank.reconciliation_completed": "reconciliations route; no name assertion yet",
  "bank.reconciliation_undone": "reconciliation undo route; no name assertion yet",
  "bank.settings_changed": "settings route audited; rows printed in audit.bank but not name-asserted",
  "bank.statement_line_deleted": "statement-line delete route; no name assertion yet",
  "bill.create": "bills route; indirectly exercised via vendor-credit allocations proof",
  "bill.delete": "bills [id] DELETE; no name assertion yet",
  "bill.status_change": "bills status route; no name assertion yet",
  "bill.update": "bills [id] PATCH; no name assertion yet",
  "contact.create": "contacts route; indirect coverage via contacts proofs",
  "contact.delete": "contacts [id] DELETE; no name assertion yet",
  "contact.update": "contacts [id] PATCH route; phone-mask proof exists in audit.db but action not name-asserted",
  "credit_note.create": "credit-notes route; exercised in allocations proof (201 asserted)",
  "credit_note.delete": "credit-notes [id] DELETE; no name assertion yet",
  "credit_note.status_change": "credit-notes status route; no name assertion yet",
  "credit_note.unallocate": "allocation DELETE route; no name assertion yet",
  "credit_note.update": "credit-notes [id] PATCH; no name assertion yet",
  "estimate.convert": "estimates convert route; no name assertion yet",
  "estimate.create": "estimates route; no name assertion yet",
  "estimate.delete": "estimates [id] DELETE; no name assertion yet",
  "estimate.duplicate": "estimates duplicate route; no name assertion yet",
  "estimate.status_change": "estimates status route; no name assertion yet",
  "estimate.update": "estimates [id] PATCH; no name assertion yet",
  "expense.delete": "expenses [id] DELETE; expense.create is asserted",
  "expense.update": "expenses [id] PATCH; expense.create is asserted",
  "invoice.delete": "invoices [id] DELETE; invoice.create asserted in audit.db",
  "invoice.update": "invoices [id] PATCH (incl. phone-mask proof); not name-asserted",
  "item.create": "items route; no name assertion yet",
  "item.delete": "items [id] DELETE; no name assertion yet",
  "item.update": "items [id] PATCH; no name assertion yet",
  "ledger.correct": "ledger correct route; no name assertion yet",
  "ledger.manual_create": "ledger manual route; no name assertion yet",
  "ledger.reverse": "ledger reverse route; no name assertion yet",
  "opening_balance.set": "opening-balances route; no name assertion yet",
  "payment.create": "payments route; exercised in bank proof (paid status asserted)",
  "payment.delete": "payments [id] DELETE; no name assertion yet",
  "payment.update": "payments [id] PATCH; no name assertion yet",
  "recurring.create": "recurring route; no name assertion yet",
  "recurring.delete": "recurring [id] DELETE; no name assertion yet",
  "recurring.failed": "recurring lib cron path; no name assertion yet",
  "recurring.generated": "recurring lib cron path; exempt-route note covers wiring",
  "recurring.run_now": "recurring run-now route; no name assertion yet",
  "recurring.update": "recurring [id] PATCH; no name assertion yet",
  "reminder.link_opened": "log-opened route; no name assertion yet",
  "report.export_json": "gstr1 export route (best-effort audit); no name assertion yet",
  "settings.lock_date_change": "settings route lock-date branch; no name assertion yet",
  "settings.update": "settings route; reminder switch diff proven in audit.reminders",
  "stock.adjustment": "stock-adjustments route; no name assertion yet",
  "transfer.create": "transfers route; no name assertion yet",
  "transfer.delete": "transfers [id] DELETE; no name assertion yet",
  "transfer.update": "transfers [id] PATCH; no name assertion yet",
  "vendor_credit.create": "vendor-credits route; exercised in allocations proof (201 asserted)",
  "vendor_credit.delete": "vendor-credits [id] DELETE; no name assertion yet",
  "vendor_credit.status_change": "vendor-credits status route; no name assertion yet",
  "vendor_credit.unallocate": "allocation DELETE route; no name assertion yet",
  "vendor_credit.update": "vendor-credits [id] PATCH; no name assertion yet",
};
