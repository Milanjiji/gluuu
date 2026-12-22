-- 033_po_advance_and_delivery.sql
-- Adds advance_details and delivery_address to accounting_purchase_orders.

ALTER TABLE accounting_purchase_orders
  ADD COLUMN IF NOT EXISTS advance_details text null,
  ADD COLUMN IF NOT EXISTS delivery_address text null;
