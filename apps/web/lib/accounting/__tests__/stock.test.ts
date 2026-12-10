import { describe, expect, it } from "vitest";
import type { PoolClient } from "pg";
import {
  applyBillStock,
  applyInvoiceStock,
  createStockAdjustment,
  fromMilliQty,
  localTodayIso,
  setOpeningStockMovement,
  StockValidationError,
  toMilliQty,
} from "../stock";

function createMockStockClient(opts?: {
  invoice?: {
    id: string;
    invoice_number: string;
    status: string;
    issue_date: string;
    deleted_at: string | null;
  };
  invoiceLines?: Array<{
    item_id: string | null;
    quantity: string;
    track_stock: boolean;
    item_name: string;
  }>;
  bill?: {
    id: string;
    bill_number: string;
    internal_number: string;
    status: string;
    bill_date: string;
    deleted_at: string | null;
  };
  billLines?: Array<{
    item_id: string | null;
    quantity: string;
    unit_price: string;
    track_stock: boolean;
  }>;
  item?: {
    id: string;
    name: string;
    track_stock: boolean;
    deleted_at: string | null;
  };
  initialMovements?: Array<{
    id: string;
    item_id: string;
    qty_change: string;
    source_type: string;
    source_id: string | null;
    reversed_at: string | null;
  }>;
}) {
  const movements = [...(opts?.initialMovements ?? [])];
  const updatedStock = new Map<string, string>();
  const lastPurchasePrices = new Map<string, string>();
  let seq = 0;

  const client = {
    async query(sql: string, params: unknown[] = []) {
      if (sql.includes("SELECT DISTINCT item_id") && sql.includes("accounting_stock_movements")) {
        const sourceId = params[1] as string;
        const expectedType = sql.includes("source_type = 'bill'") ? "bill" : "invoice";
        const ids = Array.from(
          new Set(
            movements
              .filter(
                (m) =>
                  m.source_type === expectedType &&
                  m.source_id === sourceId &&
                  m.reversed_at === null
              )
              .map((m) => m.item_id)
          )
        );
        return { rows: ids.map((item_id) => ({ item_id })) };
      }

      if (sql.includes("UPDATE accounting_stock_movements") && sql.includes("SET reversed_at = NOW()")) {
        if (sql.includes("source_type = 'invoice'")) {
          const sourceId = params[1] as string;
          for (const m of movements) {
            if (m.source_type === "invoice" && m.source_id === sourceId && m.reversed_at === null) {
              m.reversed_at = "now";
            }
          }
        } else if (sql.includes("source_type = 'bill'")) {
          const sourceId = params[1] as string;
          for (const m of movements) {
            if (m.source_type === "bill" && m.source_id === sourceId && m.reversed_at === null) {
              m.reversed_at = "now";
            }
          }
        } else if (sql.includes("source_type = 'opening'")) {
          const itemId = params[1] as string;
          for (const m of movements) {
            if (m.item_id === itemId && m.source_type === "opening" && m.reversed_at === null) {
              m.reversed_at = "now";
            }
          }
        }
        return { rows: [] };
      }

      if (sql.includes("FROM accounting_invoices")) {
        return { rows: opts?.invoice ? [opts.invoice] : [] };
      }

      if (sql.includes("FROM accounting_invoice_items")) {
        return { rows: opts?.invoiceLines ?? [] };
      }

      if (sql.includes("FROM accounting_bills")) {
        return { rows: opts?.bill ? [opts.bill] : [] };
      }

      if (sql.includes("FROM accounting_bill_items")) {
        return { rows: opts?.billLines ?? [] };
      }

      if (sql.includes("FROM accounting_items") && sql.includes("FOR UPDATE")) {
        return { rows: opts?.item ? [opts.item] : [] };
      }

      if (sql.includes("INSERT INTO accounting_stock_movements")) {
        seq += 1;
        const id = `mov-${seq}`;
        if (sql.includes("'invoice'")) {
          const itemId = params[1] as string;
          const qty = Number(params[2]);
          movements.push({
            id,
            item_id: itemId,
            qty_change: (-qty).toFixed(3),
            source_type: "invoice",
            source_id: params[3] as string,
            reversed_at: null,
          });
        } else if (sql.includes("'bill'")) {
          const itemId = params[1] as string;
          const qty = Number(params[2]);
          movements.push({
            id,
            item_id: itemId,
            qty_change: qty.toFixed(3),
            source_type: "bill",
            source_id: params[3] as string,
            reversed_at: null,
          });
        } else if (sql.includes("'opening'")) {
          movements.push({
            id,
            item_id: params[1] as string,
            qty_change: String(params[2]),
            source_type: "opening",
            source_id: null,
            reversed_at: null,
          });
        } else {
          movements.push({
            id,
            item_id: params[1] as string,
            qty_change: String(params[2]),
            source_type: "adjustment",
            source_id: null,
            reversed_at: null,
          });
        }
        return { rows: [{ id }] };
      }

      if (sql.includes("COALESCE(SUM(qty_change), 0)")) {
        const itemId = params[1] as string;
        const sumMilli = movements
          .filter((m) => m.item_id === itemId && m.reversed_at === null)
          .reduce((acc, m) => acc + toMilliQty(m.qty_change), 0);
        return { rows: [{ total_qty: fromMilliQty(sumMilli) }] };
      }

      if (sql.includes("UPDATE accounting_items") && sql.includes("SET stock_qty")) {
        updatedStock.set(params[1] as string, String(params[0]));
        return { rows: [] };
      }

      if (sql.includes("UPDATE accounting_items") && sql.includes("SET last_purchase_price")) {
        lastPurchasePrices.set(params[1] as string, String(params[0]));
        return { rows: [] };
      }

      return { rows: [] };
    },
  };

  return { client: client as unknown as PoolClient, movements, updatedStock, lastPurchasePrices };
}

describe("stock helpers and movements", () => {
  it("converts milli-quantities and formats local dates without UTC shift", () => {
    expect(toMilliQty("12.345")).toBe(12345);
    expect(toMilliQty("-2.5")).toBe(-2500);
    expect(fromMilliQty(12345)).toBe("12.345");
    expect(fromMilliQty(-2500)).toBe("-2.500");
    expect(localTodayIso(new Date(2026, 11, 6, 0, 15, 0))).toBe("2026-12-06");
  });

  it("applies invoice stock for sent invoices and warns without blocking when stock goes negative", async () => {
    const { client, updatedStock } = createMockStockClient({
      invoice: {
        id: "inv-1",
        invoice_number: "INV-1",
        status: "sent",
        issue_date: "2026-04-05",
        deleted_at: null,
      },
      invoiceLines: [
        { item_id: "item-1", quantity: "5.000", track_stock: true, item_name: "Widget" },
      ],
      initialMovements: [
        {
          id: "m0",
          item_id: "item-1",
          qty_change: "3.000",
          source_type: "opening",
          source_id: null,
          reversed_at: null,
        },
      ],
    });

    const warnings = await applyInvoiceStock(client, {
      userId: "u1",
      invoiceId: "inv-1",
    });

    expect(updatedStock.get("item-1")).toBe("-2.000");
    expect(warnings.length).toBe(1);
    expect(warnings[0].message).toContain("Only 3.000 in stock");
  });

  it("reverses invoice stock when invoice is cancelled or draft", async () => {
    const { client, updatedStock } = createMockStockClient({
      invoice: {
        id: "inv-1",
        invoice_number: "INV-1",
        status: "cancelled",
        issue_date: "2026-04-05",
        deleted_at: null,
      },
      initialMovements: [
        {
          id: "m0",
          item_id: "item-1",
          qty_change: "10.000",
          source_type: "opening",
          source_id: null,
          reversed_at: null,
        },
        {
          id: "m1",
          item_id: "item-1",
          qty_change: "-4.000",
          source_type: "invoice",
          source_id: "inv-1",
          reversed_at: null,
        },
      ],
    });

    const warnings = await applyInvoiceStock(client, {
      userId: "u1",
      invoiceId: "inv-1",
    });
    expect(warnings).toEqual([]);
    expect(updatedStock.get("item-1")).toBe("10.000");
  });

  it("blocks negative stock adjustment unless allowNegative is true, and updates opening stock", async () => {
    const { client, updatedStock } = createMockStockClient({
      item: {
        id: "item-1",
        name: "Widget",
        track_stock: true,
        deleted_at: null,
      },
    });

    await setOpeningStockMovement(client, {
      userId: "u1",
      itemId: "item-1",
      quantity: "4.000",
      movementDate: "2026-04-01",
    });
    expect(updatedStock.get("item-1")).toBe("4.000");

    await expect(
      createStockAdjustment(client, {
        userId: "u1",
        itemId: "item-1",
        quantity: "-6.000",
        date: "2026-04-02",
        allowNegative: false,
      })
    ).rejects.toThrow(StockValidationError);

    const adj = await createStockAdjustment(client, {
      userId: "u1",
      itemId: "item-1",
      quantity: "-6.000",
      date: "2026-04-02",
      allowNegative: true,
    });
    expect(adj.stockQty).toBe("-2.000");
  });

  it("applies positive stock movement on open bill and reverses on cancel", async () => {
    const { client, updatedStock, lastPurchasePrices } = createMockStockClient({
      bill: {
        id: "bill-1",
        bill_number: "SUP-1",
        internal_number: "BILL-1",
        status: "open",
        bill_date: "2026-04-05",
        deleted_at: null,
      },
      billLines: [
        { item_id: "item-1", quantity: "6.500", unit_price: "120.00", track_stock: true },
      ],
      initialMovements: [
        {
          id: "m0",
          item_id: "item-1",
          qty_change: "2.000",
          source_type: "opening",
          source_id: null,
          reversed_at: null,
        },
      ],
    });

    await applyBillStock(client, { userId: "u1", billId: "bill-1" });
    expect(updatedStock.get("item-1")).toBe("8.500");
    expect(lastPurchasePrices.get("item-1")).toBe("120.00");

    // Now cancel the bill
    const { client: cancelClient, updatedStock: cancelStock } = createMockStockClient({
      bill: {
        id: "bill-1",
        bill_number: "SUP-1",
        internal_number: "BILL-1",
        status: "cancelled",
        bill_date: "2026-04-05",
        deleted_at: null,
      },
      initialMovements: [
        {
          id: "m0",
          item_id: "item-1",
          qty_change: "2.000",
          source_type: "opening",
          source_id: null,
          reversed_at: null,
        },
        {
          id: "m1",
          item_id: "item-1",
          qty_change: "6.500",
          source_type: "bill",
          source_id: "bill-1",
          reversed_at: null,
        },
      ],
    });

    await applyBillStock(cancelClient, { userId: "u1", billId: "bill-1" });
    expect(cancelStock.get("item-1")).toBe("2.000");
  });
});
