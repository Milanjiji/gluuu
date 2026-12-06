# Testing Guide (`apps/web`)

## Unit Tests (Default)
Run the fast unit tests (no database required):

```bash
npm test
```

## Full Database Regression Suite
The end-to-end accounting regression suite (`lib/accounting/__tests__/accounting.regression.test.ts`) runs against the real Postgres database configured in `apps/web/.env`, creates a dedicated temporary user, exercises the full business cycle (opening balances, stock movements, intra/inter-state invoices, payments, expenses, transfers, manual journals, edits, cancellations, deletions, lock dates, and rollback proof), verifies all ledger/stock/receivable/cash invariants after every step, and cleans up its temporary user afterwards.

Run it with:

```bash
RUN_DB_TESTS=1 npm test -w apps/web
```
