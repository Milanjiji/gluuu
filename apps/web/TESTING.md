# Testing Guide (`apps/web`)

## Unit Tests (Default)
Run the fast unit tests (no database required):

```bash
npm test
```

## Full Database Regression Suite

> **TEST DATABASE SAFETY:** DB-backed tests require `TEST_DATABASE_URL` to be set and use it **instead of** `DATABASE_URL`. If `RUN_DB_TESTS=1` (or `RUN_PERF_TESTS=1`) is set without `TEST_DATABASE_URL`, the test process refuses to run. Performance tests additionally refuse any Supabase/live URL in `TEST_DATABASE_URL`. Set a disposable local database, e.g.:
>
> ```bash
> export TEST_DATABASE_URL=postgresql://127.0.0.1:5433/gluuu_test
> ```
>
> Create/prepare it with the normal migrations against that URL, e.g. `TEST_DATABASE_URL=... DATABASE_URL=$TEST_DATABASE_URL npm run migrate -w apps/web` (script name per `package.json`), then run tests. Never point `TEST_DATABASE_URL` at the live Supabase project.

The end-to-end accounting regression suite (`lib/accounting/__tests__/accounting.regression.test.ts`) runs against the database in `TEST_DATABASE_URL`, creates a dedicated temporary user, exercises the full business cycle (opening balances, stock movements, intra/inter-state invoices, payments, expenses, transfers, manual journals, edits, cancellations, deletions, lock dates, and rollback proof), verifies all ledger/stock/receivable/cash invariants after every step, and cleans up its temporary user afterwards.

Run it with:

```bash
RUN_DB_TESTS=1 npm test -w apps/web
```

## Performance Tests (opt-in, test database only)

The 20,000-row performance tests live in `lib/accounting/__tests__/accounting.perf.test.ts` and run only when **both** are set:

```bash
RUN_PERF_TESTS=1 TEST_DATABASE_URL=postgresql://127.0.0.1:5433/gluuu_test npm test -w apps/web -- accounting.perf
```

They seed 20,000 invoices / 500 customers (reminders) and 20k ledger lines / 10k statement lines / 5k CSV import (bank), print query counts and `EXPLAIN ANALYZE` timings, and delete only the data they created. Keep `RUN_PERF_TESTS` unset for normal `RUN_DB_TESTS=1` runs so the main suite stays fast and green.
