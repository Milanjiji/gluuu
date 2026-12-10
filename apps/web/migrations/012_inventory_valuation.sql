-- 012_inventory_valuation.sql: Inventory valuation columns, COGS/stock ledger source types, and stock movement reset

-- a. accounting_stock_movements valuation columns and source_type check
ALTER TABLE accounting_stock_movements
  ADD COLUMN IF NOT EXISTS value_paise BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unit_cost_paise BIGINT NULL,
  ADD COLUMN IF NOT EXISTS cost_estimated BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
DECLARE
  c_name TEXT;
BEGIN
  SELECT conname INTO c_name
  FROM pg_constraint
  WHERE conrelid = 'accounting_stock_movements'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%source_type%';
  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE accounting_stock_movements DROP CONSTRAINT %I', c_name);
  END IF;
END $$;

ALTER TABLE accounting_stock_movements
  ADD CONSTRAINT accounting_stock_movements_source_type_check
  CHECK (source_type IN ('invoice', 'adjustment', 'opening', 'bill'));

-- b. accounting_items opening_unit_cost and average_cost cache
ALTER TABLE accounting_items
  ADD COLUMN IF NOT EXISTS opening_unit_cost NUMERIC(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS average_cost NUMERIC(12,2) NULL;

-- c. accounting_ledger_entries source_type check: add 'cogs', 'stock_adjustment', 'opening_stock'
DO $$
DECLARE
  c_name TEXT;
BEGIN
  SELECT conname INTO c_name
  FROM pg_constraint
  WHERE conrelid = 'accounting_ledger_entries'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) ILIKE '%source_type%';
  IF c_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE accounting_ledger_entries DROP CONSTRAINT %I', c_name);
  END IF;
END $$;

ALTER TABLE accounting_ledger_entries
  ADD CONSTRAINT accounting_ledger_entries_source_type_check
  CHECK (
    source_type IN (
      'manual',
      'invoice',
      'payment',
      'expense',
      'transfer',
      'opening_balance',
      'reversal',
      'bill',
      'credit_note',
      'vendor_credit',
      'adjustment',
      'cogs',
      'stock_adjustment',
      'opening_stock'
    )
  );

-- d. Wipe test stock movements and reset stock_qty to 0 (ledger rows are immutable and left intact)
DELETE FROM accounting_stock_movements;
UPDATE accounting_items SET stock_qty = 0, average_cost = NULL;
