# Handoff — Gluuu Accounting

Last updated: 2026-12-11. This document records the current state of the
accounting module so a new developer (or agent) can continue safely.

## 1. Layout

- `apps/web/` — Next.js app (App Router). All accounting API routes live in
  `apps/web/app/api/accounting/`, libs in `apps/web/lib/accounting/`,
  components in `apps/web/components/accounting/`.
- `apps/server/` — separate WhatsApp (Baileys) HTTP server. The web app calls
  it via `sendViaWhatsAppServer` in `lib/accounting/reminders.ts`. No audit
  changes were made in `apps/server`.
- Migrations live in **two copies that must stay in sync**:
  `migrations/` (repo root) and `apps/web/migrations/`. Both contain
  `023_audit_log.sql`. Apply with `npm run migrate` from `apps/web`
  (tsx `scripts/migrate.ts`, tracks applied files in `schema_migrations`).

## 2. Migrations 001–023

| # | File | Purpose |
|---|------|---------|
| 001 | `001_auth.sql` | `auth_users`, email/password + OAuth fields |
| 002 | `002_accounting.sql` | Core accounting tables (contacts, items, documents) |
| 003 | `003_accounting_roles.sql` | `role` on `auth_users` (`owner|accountant|staff`) |
| 004 | `004_manual_entries.sql` | Manual journal entry support |
| 005 | `005_chart_of_accounts.sql` | Chart of accounts + `system_key` |
| 006 | `006_ledger.sql` | Ledger entries/lines + immutability triggers |
| 007 | `007_post_invoices_payments.sql` | Invoice/payment posting columns |
| 008 | `008_post_expenses_transfers_opening.sql` | Expense/transfer/opening-balance posting |
| 009 | `009_report_indexes.sql` | Report query indexes |
| 010 | `010_stock_and_integrity.sql` | Stock movements + integrity checks |
| 011 | `011_bills.sql` | Vendor bills |
| 012 | `012_inventory_valuation.sql` | Inventory valuation support |
| 013 | `013_account_grouping.sql` | Account groups/subtypes |
| 014 | `014_credit_notes.sql` | Customer credit notes |
| 015 | `015_vendor_credits.sql` | Vendor credits |
| 016 | `016_gst_reports.sql` | GST return (GSTR-1/3B) reporting columns |
| 017 | `017_aging.sql` | Receivables/payables aging |
| 018 | `018_estimates.sql` | Estimates (quotes) |
| 019 | `019_recurring.sql` | Recurring profiles + generation bookkeeping |
| 020 | `020_bank_reconciliation.sql` | Bank imports, statement lines, matches, reconciliations |
| 021 | `021_reminders.sql` | Reminder logs + settings columns |
| 022 | `022_reminder_queue_index.sql` | Reminder queue index |
| 023 | `023_audit_log.sql` | Immutable accounting audit trail (see §4) |
| 024 | `024_orders.sql` | Sales orders, purchase orders, and invoice/bill links (see §7) |

## 3. Money & posting rules (do not break)

- **Never float money.** All amounts are paise integers in TS (`number`
  validated as integers) and `bigint`/string in SQL. Rupee strings are
  2-decimal (`"212.40"`). Use `lib/accounting/money.ts`
  (`toPaise`, `fromPaise`, `parsePaiseString`) — never `parseFloat` on money.
- **Literal account names.** Reports print the stored account names
  verbatim; do not rename seeded system accounts.
- **No GST-report behaviour changes** were made in audit work; GSTR routes
  are untouched except one audit hook on the JSON export.
- **Audit writes never post to ledger/stock/documents.** `recordAudit`
  only INSERTs into `accounting_audit_log`. The DB regression test
  (`audit.db.test.ts` "nothing changes") proves trial balance / AR / AP /
  inventory snapshots are identical before and after an audit-only write.
- Identity: `requireAuthUser()` → `session.user.id` is both the business
  scope (`user_id` on every row) and the audit actor. Role comes from
  `auth_users.role` via the JWT (`owner|accountant|staff`,
  `normalizeUserRole` in `lib/accounting/permissions.ts`).

## 4. Audit trail (migration 023)

Table `accounting_audit_log`:
`id uuid`, `seq bigint identity` (global ordering), `user_id` FK to
`auth_users` (**no cascade** — deletion is explicit, see
`app/api/account/delete/route.ts`), actor fields (`actor_user_id`,
`actor_label`, `actor_role`), `source` (`web|system|recurring|auth|api|import`),
`action`, `entity_type`, `entity_id`, `entity_label`, `summary`,
`changes`/`snapshot`/`related` jsonb, masked `ip_address` (IPv4 → `.0`,
IPv6 → /48), `request_id`, truncated `user_agent`, `created_at`.
DB CHECKs cap jsonb payload sizes (~16KB); the app caps at 12KB and marks
`truncated:true`. RLS is enabled with **no policies** (app connects as
owner). Triggers block UPDATE/DELETE/TRUNCATE **except** DELETE inside a
transaction with `set_config('app.tenant_purge','on',true)` set — only the
account-deletion route sets that (tx-local).

Two write modes (`lib/accounting/audit.ts`):
- **In-transaction (accounting mutations):** routes pass an optional
  `audit` context into the existing `withTransaction`; `recordAudit` runs
  inside the same tx before `afterWriteHook`. If the audit INSERT fails,
  the whole mutation rolls back (proven in `audit.db.test.ts`).
- **Best-effort separate tx (never blocks the action):** sign-in,
  password reset, GSTR-1 JSON export, `recurring.run_now`,
  `audit.export`, and blocked-attempt logs (`recordBlockedAttempt`,
  capped at 20/business/hour).

Summaries are literal strings (e.g. `Invoice INV-1 created for Audit
Customer`, `Reminders Enabled changed from Yes to No`). `computeChanges`
(`audit-math.ts`) renders money as INR strings, dates as `DD Mon YYYY`,
and ignores `updated_at`-only noise; secret keys are dropped by
`audit-redact.ts`, phones masked to last 4 digits, reminder message text
dropped.

Owner-only APIs (all `requireRole(["owner"])`, `user_id`-scoped):
`GET /api/accounting/audit` (filters + keyset cursor, max 100),
`GET /api/accounting/audit/filters`, `GET /api/accounting/audit/[id]`,
`GET /api/accounting/audit/entity/[entityType]/[entityId]`,
`GET /api/accounting/audit/export` (CSV ≤50k rows, formula-injection
guarded via `csvEscape`, self-audits `audit.export`).
UI: `/accounting/audit` page + `AuditEntityHistory` sections on invoice,
bill, credit-note, vendor-credit, estimate, journal-entry, and recurring
detail screens (owner-only, hidden in print mode where applicable).

Coverage guard: `lib/accounting/__tests__/audit.coverage.test.ts` scans
every mutating route under `api/accounting`, `api/me`, `api/account`,
`api/internal` and fails if a route has no audit marker
(`recordAudit`/`buildAuditContext`/`audit:`/`recordBlockedAttempt`/…)
and is not in its EXEMPT map (read-only POST previews, the cron runner —
whose lib records `recurring.generated`/`failed` — and WhatsApp proxies).

Known limits:
- Sign-in audit rows (`auth.sign_in`) are recorded from the NextAuth
  callbacks, which have no HTTP request handy, so `ip_address`/`user_agent`
  are usually NULL for those rows.
- There is no role-update route in the app (`UPDATE auth_users SET role`
  appears nowhere), so role changes are not audited — there is no surface
  to hook.
- The audit UI is owner-only by design (403 for accountant/staff); there
  is no per-accountant read model.
- **"One user = one business" limitation:** Today `auth_users.id` is used
  directly as `user_id` on every accounting table (`user_id` = tenant scope
  AND actor). Supporting multiple staff/accountant logins per business will
  require a `businesses` + `business_memberships(business_id, user_id, role)`
  model where documents scope by `business_id` while `actor_user_id` on
  `accounting_audit_log` continues to record the individual user who performed
  the action.

## 7. Sales Orders & Purchase Orders (migration 024)

- **No ledger, stock, or lock-date effect on orders:** Creating, editing,
  confirming, closing, cancelling, duplicating, or deleting an order writes
  only to `accounting_sales_orders` / `accounting_purchase_orders` (+ their
  item tables) and `accounting_audit_log`.
- **Shared conversion path:** `convertSalesOrderInTx` calls `createInvoiceInTx`
  and `convertPurchaseOrderInTx` calls `createBillInTx` inside the same
  transaction (`FOR UPDATE` on the order row), inheriting numbering, math,
  posting, stock, valuation, and lock-date enforcement (`409` on locked dates).
- **Derived fulfilment:** `invoiced_quantity` / `billed_quantity` and
  `remaining_quantity` are derived from live non-deleted, non-cancelled
  linked invoice/bill lines (drafts count). Partial conversions spread the
  remaining order discount using `computePartialConversionDiscountPaise` so
  all parts sum to the order totals in integer paise.
- **Auto-close / auto-reopen:** Completing all remaining quantities closes
  the order (`sales_order.auto_close` / `purchase_order.auto_close`); deleting
  or cancelling a linked invoice/bill reopens a closed order (`*.auto_reopen`).
- **Audit actions:** `sales_order.create`, `.update`, `.status_change`,
  `.delete`, `.convert`, `.duplicate`, `.auto_close`, `.auto_reopen`, and
  the corresponding 8 `purchase_order.*` actions.

## 5. Tests & commands

```bash
cd apps/web
npm test                                   # unit tests (no DB)
npm run typecheck                          # tsc --noEmit
npm run lint                               # eslint (must be zero warnings)

# DB tests — ONLY against the test database, never the live one:
RUN_DB_TESTS=1 TEST_DATABASE_URL='postgres://postgres@127.0.0.1:5433/gluuu_test' \
  npx vitest run lib/accounting/__tests__/audit.db.test.ts \
                 lib/accounting/__tests__/audit.routes.test.ts \
                 lib/accounting/__tests__/audit.reminders.test.ts \
                 lib/accounting/__tests__/audit.bank.test.ts

# Perf (200k audit rows, EXPLAIN, invoice-create overhead):
RUN_PERF_TESTS=1 TEST_DATABASE_URL='postgres://postgres@127.0.0.1:5433/gluuu_test' \
  npx vitest run lib/accounting/__tests__/audit.perf.test.ts
```

Audit test files (all under `apps/web/lib/accounting/__tests__/`):
`audit.unit.test.ts` (diff/masking/cursor/CSV), `audit.coverage.test.ts`
(route wiring guard), `audit.db.test.ts` (atomicity, immutability,
purge, nothing-changes, blocked cap, reminders switch),
`audit.routes.test.ts` (401/403/400/404, CSV injection, export self-audit),
`audit.reminders.test.ts` (§9 proofs), `audit.bank.test.ts` (§9 proofs),
`audit.perf.test.ts` (200k rows + overhead).

Pre-existing suites: `accounting.regression.test.ts`,
`accounting.perf.test.ts` (RUN_PERF_TESTS gated) — see `apps/web/TESTING.md`.

## 6. Live-DB leftover inventory (read-only, 2026-12-11)

No data was deleted. Counts on the live database:
`auth_users` 6, `accounting_invoices` 4, `accounting_payments` 5,
`accounting_expenses` 2, `accounting_contacts` 3,
`accounting_bank_imports` 4, `accounting_bank_matches` 7,
`accounting_transfers` 0, `accounting_bank_reconciliations` 0,
`accounting_reminder_logs` 0, `accounting_recurring_profiles` 0.
`accounting_audit_log` does not exist on the live DB yet — migration 023
has **not** been applied there. Run `npm run migrate` (in `apps/web`)
against the live `DATABASE_URL` when ready to ship the audit trail;
nothing else is required (no backfill — the log starts empty).


## 7. Team access A (migration 025)

Migration `apps/web/migrations/025_team_members.sql` introduces multi-user business access without renaming existing tenant columns:

- **Design (`business_id = owner's auth_users.id`)**: Every accounting table's `user_id` column continues to represent the business (tenant) ID, equal to the owner's `auth_users.id`. `accounting_business_members` (`business_id`, `member_user_id`, `role`, `added_by`) governs who may act in which business and with which role (`owner`, `accountant`, `staff`). Exactly one `owner` row exists per business (`business_id = member_user_id`), protected by a `BEFORE UPDATE OR DELETE` trigger unless `app.tenant_purge = 'on'`.
- **`businessId` vs `actorId` rule**: `resolveBusinessContext(request)` (and `requireAuthUser(request)`) returns `{ actorId, businessId, role, actorLabel, businessOwnerLabel }`, resolving the `active_business` httpOnly cookie against `accounting_business_members` on every request (never cached in the JWT). **Rule for all new code**: data scoping and `user_id` queries MUST use `businessId`; "who did this" columns (`created_by`, `sent_by`, `completed_by`, `undone_by`, `audit.actorUserId`) MUST use `actorId`. Direct `auth()` or `session.user.id` calls outside the resolver are blocked by `team-guard.test.ts`.
- **Membership rules**: `lib/accounting/team.ts` (`addMember`, `changeRole`, `removeMember`, `leaveBusiness`, `listMembers`) enforces one-owner-per-business, role checks (`owner` only for role changes/removals; `staff` <-> `accountant` only), and writes `team.member_added`, `team.role_changed`, `team.member_removed`, and `team.member_left` audit rows in the same transaction. `auth_users.role` is deprecated for authorization.
- **Personal WhatsApp rule**: The WhatsApp Manager page and `/api/whatsapp/*` routes remain personal to the signed-in person (`actorId`). Payment reminder queues, history, and settings are business-scoped (`businessId`), while sending uses the sending person's (`actorId`) linked WhatsApp accounts (or `wa.me` fallback) and stores `sent_by = actorId`.
- **Account deletion**: Deleting an owner's account purges their business (`app.tenant_purge = 'on'`), cascades all memberships of that business, and removes any memberships they held elsewhere; settings require typing their email to confirm and warn that team members will lose access. Deleting a member-only account removes only their memberships and personal rows; all non-tenant actor FKs (`created_by`, `sent_by`, `completed_by`, `undone_by`) become `NULL` (`ON DELETE SET NULL`), leaving business documents, ledger lines, and audit `actor_label` snapshots intact.
- **Next step (Team access B)**: Invitations (email invite tokens, accept/revoke) and team management UI screens.

## 8. Team access B — invitations and team screens (migration 026)

Migration `apps/web/migrations/026_team_invites.sql` adds `accounting_business_invites` (RLS enabled, no policies):

- **Invitation security rules**:
  - Tokens are 32-byte `crypto.randomBytes(32)` (`base64url`); only the `sha256` hex hash (`token_hash`) is stored. Raw tokens are never stored, logged, or placed in audit rows, and are returned only once in the `createInvite` / `resendInvite` HTTP response to the owner (for optional "Copy link").
  - Single-use (`FOR UPDATE` row lock on accept; concurrent accepts allow at most one winner), 7-day TTL (`INVITE_TTL_DAYS = 7`), derived expiry check (`expires_at <= now()`).
  - Accepting requires a signed-in person whose **verified** email matches the invited email (case-insensitive). Unverified users get `403 "Verify your email address first."`; mismatched emails get the generic `"This invite link is not valid or has expired."` (`404`) without consuming the invite.
  - All invalid/expired/revoked/accepted/wrong-email lookups return the same generic message and increment IP + token-prefix failed-lookup rate limits (`10` per `15` minutes -> `429`).
  - Limits (`lib/accounting/team-config.ts`): `MAX_MEMBERS = 10` (excluding owner), `MAX_PENDING_INVITES = 20`, `INVITES_PER_HOUR_PER_BUSINESS = 20`, `INVITES_PER_DAY_PER_EMAIL = 3`, `MAX_SENDS_PER_INVITE = 5`.
- **Team screen & banner**:
  - `/accounting/team` (accessible to all roles; invite/role-change/remove/revoke actions shown and permitted for `owner` only; `"Leave this business"` for non-owners).
  - `/invite/[token]` (publicly reachable via `proxy.ts`; prompts sign-in / sign-up with `callbackUrl` preserved, shows masked invited email and role explanation, and switches `active_business` on accept).
  - Slim persistent banner across accounting pages when working in another owner's business (`"You are working in <owner's business> as <Role>"` with `"Switch to my business"`).
- **What members can and cannot do**:
  - `owner`: full access including delete, settings, lock date, audit trail, team invites/roles/removals.
  - `accountant`: view, create, edit, convert, send reminders (using their own WhatsApp account or `wa.me`); cannot delete, change settings/lock date, undo reconciliations, view audit trail, or manage team.
  - `staff`: read-only access across accounting screens; cannot write, send, delete, or manage team.
- **Remaining known limits**:
  - One owner per business; no ownership transfer.
  - WhatsApp Manager and `/api/whatsapp/*` remain personal to each signed-in user.
  - No enterprise SSO (Google + credentials only) and no per-module custom permissions.

## 9. Store 1 — public storefront & product showcase (migration 027)

Migration `apps/web/migrations/027_store.sql` adds `store_settings` (RLS enabled, no policies) and store display fields (`image_url`, `shop_description`, `show_in_store`, `store_sort`) on `accounting_items`:

- **Display-only storefront (`/[slug]`)**: No cart, checkout, or orders; never posts to the ledger or changes stock. Public query returns only `store_name`, `slug`, `hero_image_url`, hero text/button labels, `whatsapp_number`, `products_heading`, and per-item `name`, `priceFormatted` (from integer paise), `imageUrl`, `description`, and `inStock` boolean (`track_stock ? stock_qty > 0 : true`). Purchase costs, stock counts, GST rates, and HSN codes are never returned.
- **Caching & security**: `getPublicStoreBySlug` uses `unstable_cache` (60s TTL, revalidated on `PUT /api/store/settings` and `PATCH /api/store/products/[itemId]`). Reserved top-level route slugs (`api`, `login`, `signup`, `settings`, `accounting`, `whatsapp`, `dashboard`, `store`, `admin`, `auth`, `invite`, `forgot-password`, `reset-password`, `_next`, etc.) are rejected, and `next.config.ts` restricts `images.remotePatterns` to the Supabase Storage host.
- **Supabase Storage bucket (`store-images`) setup**:
  - Create a bucket named `store-images` in Supabase Storage with **Public read** enabled (so public `/[slug]` pages and `next/image` can load images) and **No public write** (no anonymous/authenticated client upload policies).
  - All uploads go through `POST /api/store/upload` (`owner` and `accountant` only), which validates JPG/PNG/WebP by magic-byte signature (`<= 3 MB`), writes to `<businessId>/<uuid>.<ext>` using `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`, and returns the public URL.
