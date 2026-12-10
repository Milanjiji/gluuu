import { describe, expect, it } from "vitest";
import { SYSTEM_KEYS } from "../chart";
import { computeInvoicePaise } from "../invoice-math";
import { buildCreditNotePosting } from "../postings";
import {
  classifyCashFlowCounter,
  processCashFlowEntries,
  type CashFlowRawEntry,
} from "../statements";

describe("credit notes math, postings, and cash flow fixes", () => {
  it("computes credit note math with discount, intra/inter state, and 3-decimal qty", () => {
    const intra = computeInvoicePaise({
      items: [
        {
          description: "Steel Coil",
          quantity: 1.333,
          unit_price: 100,
          gst_rate: 18,
        },
      ],
      discount: 10,
      discount_type: "percent",
      is_inter_state: false,
    });
    expect(intra.subtotal_paise).toBe(13330);
    expect(intra.discount_paise).toBe(1333);
    expect(intra.taxable_paise).toBe(11997);
    expect(intra.cgst_paise + intra.sgst_paise).toBe(intra.tax_total_paise);
    expect(intra.igst_paise).toBe(0);

    const inter = computeInvoicePaise({
      items: [
        {
          description: "Steel Coil",
          quantity: 2,
          unit_price: 150,
          gst_rate: 18,
        },
      ],
      discount: 0,
      discount_type: "flat",
      is_inter_state: true,
    });
    expect(inter.taxable_paise).toBe(30000);
    expect(inter.igst_paise).toBe(5400);
    expect(inter.total_paise).toBe(35400);
  });

  it("buildCreditNotePosting debits Sales Returns + GST Output and credits AR", () => {
    const computed = computeInvoicePaise({
      items: [
        {
          description: "Steel Coil",
          quantity: 2,
          unit_price: 100,
          gst_rate: 18,
        },
      ],
      discount: 0,
      discount_type: "flat",
      is_inter_state: false,
    });

    const posting = buildCreditNotePosting({
      creditNoteNumber: "CN-1",
      creditNoteDate: "2026-04-15",
      contactId: "cust-1",
      customerName: "Acme",
      computed,
      createdBy: "u-1",
    });

    expect(posting).not.toBeNull();
    expect(posting!.voucherType).toBe("credit_note");
    expect(posting!.lines).toEqual([
      { systemKey: SYSTEM_KEYS.SALES_RETURNS, debitPaise: 20000 },
      { systemKey: SYSTEM_KEYS.GST_OUTPUT_CGST, debitPaise: 1800 },
      { systemKey: SYSTEM_KEYS.GST_OUTPUT_SGST, debitPaise: 1800 },
      {
        systemKey: SYSTEM_KEYS.ACCOUNTS_RECEIVABLE,
        creditPaise: 23600,
        contactId: "cust-1",
      },
    ]);
  });

  it("excludes reversed+reversal pairs when both are in period and classifies opening balances separately", () => {
    const entries: CashFlowRawEntry[] = [
      {
        entryId: "e-open",
        entryNumber: "1",
        entryDate: "2026-04-01",
        narration: "Opening balance: Cash",
        voucherType: "journal",
        sourceType: "opening_balance",
        reversesEntryId: null,
        reversedByEntryId: null,
        cashLines: [{ debit: 100000, credit: 0 }],
        counterLines: [
          {
            accountName: "Opening Balance Equity",
            type: "equity",
            subtype: "opening",
            debit: 0,
            credit: 100000,
          },
        ],
      },
      {
        entryId: "e-pay",
        entryNumber: "2",
        entryDate: "2026-04-05",
        narration: "Receipt",
        voucherType: "receipt",
        sourceType: "payment",
        reversesEntryId: null,
        reversedByEntryId: "e-rev",
        cashLines: [{ debit: 50000, credit: 0 }],
        counterLines: [
          {
            accountName: "Accounts Receivable",
            type: "asset",
            subtype: "receivable",
            debit: 0,
            credit: 50000,
          },
        ],
      },
      {
        entryId: "e-rev",
        entryNumber: "3",
        entryDate: "2026-04-06",
        narration: "Reversal of #2",
        voucherType: "receipt",
        sourceType: "reversal",
        reversesEntryId: "e-pay",
        reversedByEntryId: null,
        cashLines: [{ debit: 0, credit: 50000 }],
        counterLines: [
          {
            accountName: "Accounts Receivable",
            type: "asset",
            subtype: "receivable",
            debit: 50000,
            credit: 0,
          },
        ],
      },
    ];

    const res = processCashFlowEntries(entries);
    expect(res.totals.get("customers")?.inflowPaise).toBe(0);
    expect(res.totals.get("customers")?.outflowPaise).toBe(0);
    expect(res.totals.get("opening")?.inflowPaise).toBe(100000);
    expect(res.totals.get("equity")?.inflowPaise).toBe(0);
    expect(classifyCashFlowCounter("equity", "opening", "opening_balance")).toBe(
      "opening"
    );
  });
});
