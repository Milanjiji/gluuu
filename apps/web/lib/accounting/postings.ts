import type { PoolClient } from "pg";
import { SYSTEM_KEYS, type SystemAccountKey } from "@/lib/accounting/chart";
import type { ComputedInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  postEntry,
  repostSource,
  type PostEntryInput,
  type PostLineInput,
} from "@/lib/accounting/ledger";
import { fromPaise, toPaise } from "@/lib/accounting/money";

export function buildInvoicePosting(params: {
  invoiceNumber: string;
  issueDate: string;
  contactId: string;
  customerName: string;
  computed: ComputedInvoicePaise;
  createdBy?: string | null;
}): Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> | null {
  const { computed } = params;
  if (computed.total_paise <= 0) {
    return null;
  }

  const lines: PostLineInput[] = [
    {
      systemKey: SYSTEM_KEYS.ACCOUNTS_RECEIVABLE,
      debitPaise: computed.total_paise,
      contactId: params.contactId,
    },
  ];

  if (computed.taxable_paise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.SALES,
      creditPaise: computed.taxable_paise,
    });
  }
  if (computed.cgst_paise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_OUTPUT_CGST,
      creditPaise: computed.cgst_paise,
    });
  }
  if (computed.sgst_paise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_OUTPUT_SGST,
      creditPaise: computed.sgst_paise,
    });
  }
  if (computed.igst_paise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_OUTPUT_IGST,
      creditPaise: computed.igst_paise,
    });
  }

  return {
    entryDate: params.issueDate,
    narration: `Invoice ${params.invoiceNumber} to ${params.customerName}`,
    voucherType: "sales",
    createdBy: params.createdBy,
    lines,
  };
}

export interface BillPostingLineMeta {
  trackStock: boolean;
  expenseAccountId: string | null;
  itcEligible: boolean;
}

/**
 * Builds the purchase ledger posting for an open/partially_paid/paid bill.
 * Cost of goods sold (COGS) is NOT posted in Bills A; it will be added in Bills B.
 */
export function buildBillPosting(params: {
  billNumber: string;
  billDate: string;
  contactId: string;
  vendorName: string;
  computed: ComputedInvoicePaise;
  lineMeta: BillPostingLineMeta[];
  isFromGrn?: boolean;
  createdBy?: string | null;
}): Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> | null {
  const { computed, lineMeta } = params;
  if (computed.total_paise <= 0) {
    return null;
  }

  let inventoryDebitPaise = 0;
  let purchasesDebitPaise = 0;
  const expenseAccountDebits = new Map<string, number>();
  let itcCgstPaise = 0;
  let itcSgstPaise = 0;
  let itcIgstPaise = 0;

  for (let i = 0; i < computed.items.length; i++) {
    const line = computed.items[i];
    const meta = lineMeta[i] ?? {
      trackStock: false,
      expenseAccountId: null,
      itcEligible: true,
    };
    const baseDebitPaise =
      line.taxable_paise + (meta.itcEligible ? 0 : line.tax_paise);

    if (baseDebitPaise > 0) {
      if (meta.trackStock) {
        inventoryDebitPaise += baseDebitPaise;
      } else if (meta.expenseAccountId) {
        expenseAccountDebits.set(
          meta.expenseAccountId,
          (expenseAccountDebits.get(meta.expenseAccountId) ?? 0) + baseDebitPaise
        );
      } else {
        purchasesDebitPaise += baseDebitPaise;
      }
    }

    if (meta.itcEligible) {
      itcCgstPaise += line.cgst_paise;
      itcSgstPaise += line.sgst_paise;
      itcIgstPaise += line.igst_paise;
    }
  }

  const lines: PostLineInput[] = [];
  if (inventoryDebitPaise > 0) {
    lines.push({
      systemKey: params.isFromGrn ? SYSTEM_KEYS.GRNI : SYSTEM_KEYS.INVENTORY,
      debitPaise: inventoryDebitPaise,
    });
  }
  if (purchasesDebitPaise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.PURCHASES,
      debitPaise: purchasesDebitPaise,
    });
  }
  for (const [accountId, debitPaise] of expenseAccountDebits.entries()) {
    if (debitPaise > 0) {
      lines.push({ accountId, debitPaise });
    }
  }
  if (itcCgstPaise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_INPUT_CGST,
      debitPaise: itcCgstPaise,
    });
  }
  if (itcSgstPaise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_INPUT_SGST,
      debitPaise: itcSgstPaise,
    });
  }
  if (itcIgstPaise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_INPUT_IGST,
      debitPaise: itcIgstPaise,
    });
  }

  lines.push({
    systemKey: SYSTEM_KEYS.ACCOUNTS_PAYABLE,
    creditPaise: computed.total_paise,
    contactId: params.contactId,
  });

  return {
    entryDate: params.billDate,
    narration: `Bill ${params.billNumber} from ${params.vendorName}`,
    voucherType: "purchase",
    createdBy: params.createdBy,
    lines,
  };
}

export function buildGrnPosting(params: {
  grnNumber: string;
  grnDate: string;
  contactId: string;
  vendorName: string;
  totalPaise: number;
  createdBy?: string | null;
}): Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> | null {
  if (params.totalPaise <= 0) return null;
  return {
    entryDate: params.grnDate,
    narration: `GRN ${params.grnNumber} from ${params.vendorName}`,
    voucherType: "journal",
    createdBy: params.createdBy,
    lines: [
      {
        systemKey: SYSTEM_KEYS.INVENTORY,
        debitPaise: params.totalPaise,
      },
      {
        systemKey: SYSTEM_KEYS.GRNI,
        creditPaise: params.totalPaise,
        contactId: params.contactId,
      },
    ],
  };
}

export function buildCreditNotePosting(params: {
  creditNoteNumber: string;
  creditNoteDate: string;
  contactId: string;
  customerName: string;
  computed: ComputedInvoicePaise;
  createdBy?: string | null;
}): Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> | null {
  if (params.computed.total_paise <= 0) return null;

  const lines: PostLineInput[] = [];
  if (params.computed.taxable_paise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.SALES_RETURNS,
      debitPaise: params.computed.taxable_paise,
    });
  }
  if (params.computed.cgst_paise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_OUTPUT_CGST,
      debitPaise: params.computed.cgst_paise,
    });
  }
  if (params.computed.sgst_paise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_OUTPUT_SGST,
      debitPaise: params.computed.sgst_paise,
    });
  }
  if (params.computed.igst_paise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_OUTPUT_IGST,
      debitPaise: params.computed.igst_paise,
    });
  }
  lines.push({
    systemKey: SYSTEM_KEYS.ACCOUNTS_RECEIVABLE,
    creditPaise: params.computed.total_paise,
    contactId: params.contactId,
  });

  return {
    entryDate: params.creditNoteDate,
    narration: `Credit note ${params.creditNoteNumber} to ${params.customerName}`,
    voucherType: "credit_note",
    createdBy: params.createdBy,
    lines,
  };
}

export interface VendorCreditPostingLineMeta {
  trackStock: boolean;
  returnToStock: boolean;
  expenseAccountId: string | null;
  itcEligible: boolean;
}

/**
 * Builds the ledger posting for an open/closed Vendor Credit.
 * Voucher: debit_note, source: vendor_credit.
 *
 * Debits Accounts Payable for the grand total (with contactId).
 * Credits Inventory (when return_to_stock && track_stock), or expense_account_id,
 * or Purchase Returns (SYSTEM_KEYS.PURCHASE_RETURNS) for taxable (+ GST if not ITC-eligible).
 * Credits GST Input CGST / SGST / IGST for ITC-eligible GST.
 * Combines credit lines into one line per account.
 */
export function buildVendorCreditPosting(params: {
  vendorCreditNumber: string;
  vendorCreditDate: string;
  contactId: string;
  vendorName: string;
  computed: ComputedInvoicePaise;
  lineMeta: VendorCreditPostingLineMeta[];
  createdBy?: string | null;
}): Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> | null {
  const { computed, lineMeta } = params;
  if (computed.total_paise <= 0) {
    return null;
  }

  let inventoryCreditPaise = 0;
  let purchaseReturnsCreditPaise = 0;
  const expenseAccountCredits = new Map<string, number>();
  let itcCgstPaise = 0;
  let itcSgstPaise = 0;
  let itcIgstPaise = 0;

  for (let i = 0; i < computed.items.length; i++) {
    const line = computed.items[i];
    const meta = lineMeta[i] ?? {
      trackStock: false,
      returnToStock: false,
      expenseAccountId: null,
      itcEligible: true,
    };
    const baseCreditPaise =
      line.taxable_paise + (meta.itcEligible ? 0 : line.tax_paise);

    if (baseCreditPaise > 0) {
      if (meta.returnToStock && meta.trackStock) {
        inventoryCreditPaise += baseCreditPaise;
      } else if (meta.expenseAccountId) {
        expenseAccountCredits.set(
          meta.expenseAccountId,
          (expenseAccountCredits.get(meta.expenseAccountId) ?? 0) + baseCreditPaise
        );
      } else {
        purchaseReturnsCreditPaise += baseCreditPaise;
      }
    }

    if (meta.itcEligible) {
      itcCgstPaise += line.cgst_paise;
      itcSgstPaise += line.sgst_paise;
      itcIgstPaise += line.igst_paise;
    }
  }

  const lines: PostLineInput[] = [
    {
      systemKey: SYSTEM_KEYS.ACCOUNTS_PAYABLE,
      debitPaise: computed.total_paise,
      contactId: params.contactId,
    },
  ];

  if (inventoryCreditPaise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.INVENTORY,
      creditPaise: inventoryCreditPaise,
    });
  }
  if (purchaseReturnsCreditPaise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.PURCHASE_RETURNS,
      creditPaise: purchaseReturnsCreditPaise,
    });
  }
  for (const [accountId, creditPaise] of expenseAccountCredits.entries()) {
    if (creditPaise > 0) {
      lines.push({ accountId, creditPaise });
    }
  }
  if (itcCgstPaise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_INPUT_CGST,
      creditPaise: itcCgstPaise,
    });
  }
  if (itcSgstPaise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_INPUT_SGST,
      creditPaise: itcSgstPaise,
    });
  }
  if (itcIgstPaise > 0) {
    lines.push({
      systemKey: SYSTEM_KEYS.GST_INPUT_IGST,
      creditPaise: itcIgstPaise,
    });
  }

  return {
    entryDate: params.vendorCreditDate,
    narration: `Vendor credit ${params.vendorCreditNumber} from ${params.vendorName}`,
    voucherType: "debit_note",
    createdBy: params.createdBy,
    lines,
  };
}

export async function validateCashBankUpiAccount(
  client: PoolClient,
  params: { userId: string; accountId: string }
): Promise<{ id: string; name: string; subtype: string } | { error: string; status: 400 | 404 }> {
  const res = await client.query<{
    id: string;
    name: string;
    type: string;
    subtype: string | null;
    is_active: boolean;
  }>(
    `SELECT id, name, type, subtype, is_active
     FROM accounting_accounts
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     LIMIT 1`,
    [params.accountId, params.userId]
  );
  const acc = res.rows[0];
  if (!acc) return { error: "Bank/cash account not found", status: 404 };
  if (!acc.is_active) return { error: "Selected bank/cash account is inactive", status: 400 };
  if (acc.type !== "asset" || !["cash", "bank", "upi"].includes(acc.subtype || "")) {
    return {
      error: "Selected account must be an active cash, bank, or UPI asset account",
      status: 400,
    };
  }
  return { id: acc.id, name: acc.name, subtype: acc.subtype! };
}

export async function checkSourceHasReconciledLines(
  client: PoolClient,
  params: { userId: string; sourceType: string; sourceId: string }
): Promise<boolean> {
  const res = await client.query<{ id: string }>(
    `SELECT mll.id
     FROM accounting_ledger_entries e
     INNER JOIN accounting_ledger_lines l ON l.entry_id = e.id
     INNER JOIN accounting_bank_match_ledger_lines mll ON mll.ledger_line_id = l.id
     INNER JOIN accounting_bank_matches m ON m.id = mll.match_id
     WHERE e.user_id = $1
       AND e.source_type = $2
       AND e.source_id = $3
       AND e.reversed_by_entry_id IS NULL
       AND m.removed_at IS NULL
       AND m.reconciliation_id IS NOT NULL
     LIMIT 1`,
    [params.userId, params.sourceType, params.sourceId]
  );
  return Boolean(res.rows[0]);
}

export const RECONCILED_EDIT_WARNING =
  "This transaction was already reconciled. The correction will appear as a new item to match.";

export function buildPaymentPosting(params: {
  direction: "received" | "paid";
  paymentDate: string;
  amountPaise: number;
  method: string;
  bankAccountId?: string | null;
  contactId: string;
  contactName: string;
  invoiceNumber?: string | null;
  billNumber?: string | null;
  creditNoteNumber?: string | null;
  vendorCreditNumber?: string | null;
  reference?: string | null;
  createdBy?: string | null;
}): Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> {
  const cashAccountKey: SystemAccountKey =
    params.method === "cash"
      ? SYSTEM_KEYS.CASH
      : params.method === "upi"
        ? SYSTEM_KEYS.UPI
        : SYSTEM_KEYS.BANK;

  const bankLine = (side: "debit" | "credit"): PostLineInput =>
    params.bankAccountId
      ? {
          accountId: params.bankAccountId,
          ...(side === "debit"
            ? { debitPaise: params.amountPaise }
            : { creditPaise: params.amountPaise }),
        }
      : {
          systemKey: cashAccountKey,
          ...(side === "debit"
            ? { debitPaise: params.amountPaise }
            : { creditPaise: params.amountPaise }),
        };

  const refSuffix = params.reference ? ` (${params.reference})` : "";

  if (params.direction === "received") {
    if (params.vendorCreditNumber) {
      return {
        entryDate: params.paymentDate,
        narration: `Refund for Vendor Credit ${params.vendorCreditNumber} from ${params.contactName}${refSuffix}`,
        voucherType: "receipt",
        createdBy: params.createdBy,
        lines: [
          bankLine("debit"),
          {
            systemKey: SYSTEM_KEYS.ACCOUNTS_PAYABLE,
            creditPaise: params.amountPaise,
            contactId: params.contactId,
          },
        ],
      };
    }

    const narration = params.invoiceNumber
      ? `Receipt for ${params.invoiceNumber} from ${params.contactName}${refSuffix}`
      : `Receipt from ${params.contactName}${refSuffix}`;
    return {
      entryDate: params.paymentDate,
      narration,
      voucherType: "receipt",
      createdBy: params.createdBy,
      lines: [
        bankLine("debit"),
        {
          systemKey: SYSTEM_KEYS.ACCOUNTS_RECEIVABLE,
          creditPaise: params.amountPaise,
          contactId: params.contactId,
        },
      ],
    };
  }

  if (params.creditNoteNumber) {
    return {
      entryDate: params.paymentDate,
      narration: `Refund for Credit Note ${params.creditNoteNumber} to ${params.contactName}${refSuffix}`,
      voucherType: "payment",
      createdBy: params.createdBy,
      lines: [
        {
          systemKey: SYSTEM_KEYS.ACCOUNTS_RECEIVABLE,
          debitPaise: params.amountPaise,
          contactId: params.contactId,
        },
        bankLine("credit"),
      ],
    };
  }

  const paidNarration = params.billNumber
    ? `Payment for Bill ${params.billNumber} to ${params.contactName}${refSuffix}`
    : `Payment to ${params.contactName}${refSuffix}`;

  return {
    entryDate: params.paymentDate,
    narration: paidNarration,
    voucherType: "payment",
    createdBy: params.createdBy,
    lines: [
      {
        systemKey: SYSTEM_KEYS.ACCOUNTS_PAYABLE,
        debitPaise: params.amountPaise,
        contactId: params.contactId,
      },
      bankLine("credit"),
    ],
  };
}

/**
 * Recomputes invoice amount_paid, credits_applied, and derived status (sent / partially_paid / paid)
 * from live payments and live credit note allocations using exact integer paise.
 */
export async function recalculateInvoicePaymentStatePaise(
  client: PoolClient,
  userId: string,
  invoiceId: string
): Promise<{ paidPaise: number; creditsAppliedPaise: number; totalPaise: number; status: string }> {
  const invRes = await client.query<{
    id: string;
    total: string | number;
    status: string;
  }>(
    `SELECT id, total, status
     FROM accounting_invoices
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [invoiceId, userId]
  );

  const inv = invRes.rows[0];
  if (!inv) {
    return { paidPaise: 0, creditsAppliedPaise: 0, totalPaise: 0, status: "draft" };
  }

  const [payRes, allocRes] = await Promise.all([
    client.query<{ total_paid: string | number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_paid
       FROM accounting_payments
       WHERE invoice_id = $1
         AND user_id = $2
         AND direction = 'received'
         AND deleted_at IS NULL`,
      [invoiceId, userId]
    ),
    client.query<{ total_applied: string | number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_applied
       FROM accounting_credit_note_allocations
       WHERE invoice_id = $1
         AND user_id = $2
         AND deleted_at IS NULL`,
      [invoiceId, userId]
    ),
  ]);

  const paidPaise = toPaise(payRes.rows[0]?.total_paid ?? "0");
  const creditsAppliedPaise = toPaise(allocRes.rows[0]?.total_applied ?? "0");
  const totalSettledPaise = paidPaise + creditsAppliedPaise;
  const totalPaise = toPaise(inv.total);

  let nextStatus = inv.status;
  if (inv.status !== "cancelled" && inv.status !== "draft") {
    if (totalPaise > 0 && totalSettledPaise >= totalPaise) {
      nextStatus = "paid";
    } else if (totalSettledPaise > 0) {
      nextStatus = "partially_paid";
    } else {
      nextStatus = "sent";
    }
  }

  await client.query(
    `UPDATE accounting_invoices
     SET amount_paid = $1, credits_applied = $2, status = $3, updated_at = NOW()
     WHERE id = $4 AND user_id = $5`,
    [fromPaise(paidPaise), fromPaise(creditsAppliedPaise), nextStatus, invoiceId, userId]
  );

  return { paidPaise, creditsAppliedPaise, totalPaise, status: nextStatus };
}

/**
 * Recomputes credit note amount_applied, amount_refunded, and derived status (open / closed)
 * from live allocations and live refund payments using exact integer paise.
 */
export async function recalculateCreditNoteStatePaise(
  client: PoolClient,
  userId: string,
  creditNoteId: string
): Promise<{
  appliedPaise: number;
  refundedPaise: number;
  totalPaise: number;
  balancePaise: number;
  status: string;
}> {
  const cnRes = await client.query<{
    id: string;
    total: string | number;
    status: string;
  }>(
    `SELECT id, total, status
     FROM accounting_credit_notes
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [creditNoteId, userId]
  );

  const cn = cnRes.rows[0];
  if (!cn) {
    return {
      appliedPaise: 0,
      refundedPaise: 0,
      totalPaise: 0,
      balancePaise: 0,
      status: "draft",
    };
  }

  const [allocRes, refRes] = await Promise.all([
    client.query<{ total_applied: string | number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_applied
       FROM accounting_credit_note_allocations
       WHERE credit_note_id = $1
         AND user_id = $2
         AND deleted_at IS NULL`,
      [creditNoteId, userId]
    ),
    client.query<{ total_refunded: string | number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_refunded
       FROM accounting_payments
       WHERE credit_note_id = $1
         AND user_id = $2
         AND direction = 'paid'
         AND deleted_at IS NULL`,
      [creditNoteId, userId]
    ),
  ]);

  const appliedPaise = toPaise(allocRes.rows[0]?.total_applied ?? "0");
  const refundedPaise = toPaise(refRes.rows[0]?.total_refunded ?? "0");
  const totalPaise = toPaise(cn.total);
  const balancePaise = Math.max(0, totalPaise - appliedPaise - refundedPaise);

  let nextStatus = cn.status;
  if (cn.status === "open" || cn.status === "closed") {
    nextStatus = balancePaise <= 0 ? "closed" : "open";
  }

  await client.query(
    `UPDATE accounting_credit_notes
     SET amount_applied = $1, amount_refunded = $2, status = $3, updated_at = NOW()
     WHERE id = $4 AND user_id = $5`,
    [
      fromPaise(appliedPaise),
      fromPaise(refundedPaise),
      nextStatus,
      creditNoteId,
      userId,
    ]
  );

  return { appliedPaise, refundedPaise, totalPaise, balancePaise, status: nextStatus };
}

/**
 * Recomputes bill amount_paid, credits_applied, and derived status (open / partially_paid / paid)
 * from live payments and live vendor credit allocations using exact integer paise.
 */
export async function recalculateBillPaymentStatePaise(
  client: PoolClient,
  userId: string,
  billId: string
): Promise<{
  paidPaise: number;
  creditsAppliedPaise: number;
  totalPaise: number;
  status: string;
}> {
  const billRes = await client.query<{
    id: string;
    total: string | number;
    status: string;
  }>(
    `SELECT id, total, status
     FROM accounting_bills
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [billId, userId]
  );

  const bill = billRes.rows[0];
  if (!bill) {
    return { paidPaise: 0, creditsAppliedPaise: 0, totalPaise: 0, status: "draft" };
  }

  const [payRes, allocRes] = await Promise.all([
    client.query<{ total_paid: string | number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_paid
       FROM accounting_payments
       WHERE bill_id = $1
         AND user_id = $2
         AND direction = 'paid'
         AND deleted_at IS NULL`,
      [billId, userId]
    ),
    client.query<{ total_credited: string | number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_credited
       FROM accounting_vendor_credit_allocations
       WHERE bill_id = $1
         AND user_id = $2
         AND deleted_at IS NULL`,
      [billId, userId]
    ),
  ]);

  const paidPaise = toPaise(payRes.rows[0]?.total_paid ?? "0");
  const creditsAppliedPaise = toPaise(allocRes.rows[0]?.total_credited ?? "0");
  const settledPaise = paidPaise + creditsAppliedPaise;
  const totalPaise = toPaise(bill.total);

  let nextStatus = bill.status;
  if (bill.status !== "cancelled" && bill.status !== "draft") {
    if (totalPaise > 0 && settledPaise >= totalPaise) {
      nextStatus = "paid";
    } else if (settledPaise > 0) {
      nextStatus = "partially_paid";
    } else {
      nextStatus = "open";
    }
  }

  await client.query(
    `UPDATE accounting_bills
     SET amount_paid = $1, credits_applied = $2, status = $3, updated_at = NOW()
     WHERE id = $4 AND user_id = $5`,
    [fromPaise(paidPaise), fromPaise(creditsAppliedPaise), nextStatus, billId, userId]
  );

  return { paidPaise, creditsAppliedPaise, totalPaise, status: nextStatus };
}

/**
 * Recomputes vendor credit amount_applied, amount_refunded, and derived status (open / closed)
 * from live allocations and live refund payments using exact integer paise.
 */
export async function recalculateVendorCreditStatePaise(
  client: PoolClient,
  userId: string,
  vendorCreditId: string
): Promise<{
  appliedPaise: number;
  refundedPaise: number;
  totalPaise: number;
  balancePaise: number;
  status: string;
}> {
  const vcRes = await client.query<{
    id: string;
    total: string | number;
    status: string;
  }>(
    `SELECT id, total, status
     FROM accounting_vendor_credits
     WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
     FOR UPDATE`,
    [vendorCreditId, userId]
  );

  const vc = vcRes.rows[0];
  if (!vc) {
    return {
      appliedPaise: 0,
      refundedPaise: 0,
      totalPaise: 0,
      balancePaise: 0,
      status: "draft",
    };
  }

  const [allocRes, refRes] = await Promise.all([
    client.query<{ total_applied: string | number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_applied
       FROM accounting_vendor_credit_allocations
       WHERE vendor_credit_id = $1
         AND user_id = $2
         AND deleted_at IS NULL`,
      [vendorCreditId, userId]
    ),
    client.query<{ total_refunded: string | number }>(
      `SELECT COALESCE(SUM(amount), 0) AS total_refunded
       FROM accounting_payments
       WHERE vendor_credit_id = $1
         AND user_id = $2
         AND direction = 'received'
         AND deleted_at IS NULL`,
      [vendorCreditId, userId]
    ),
  ]);

  const appliedPaise = toPaise(allocRes.rows[0]?.total_applied ?? "0");
  const refundedPaise = toPaise(refRes.rows[0]?.total_refunded ?? "0");
  const totalPaise = toPaise(vc.total);
  const balancePaise = Math.max(0, totalPaise - appliedPaise - refundedPaise);

  let nextStatus = vc.status;
  if (vc.status === "open" || vc.status === "closed") {
    nextStatus = balancePaise <= 0 ? "closed" : "open";
  }

  await client.query(
    `UPDATE accounting_vendor_credits
     SET amount_applied = $1, amount_refunded = $2, status = $3, updated_at = NOW()
     WHERE id = $4 AND user_id = $5`,
    [
      fromPaise(appliedPaise),
      fromPaise(refundedPaise),
      nextStatus,
      vendorCreditId,
      userId,
    ]
  );

  return { appliedPaise, refundedPaise, totalPaise, balancePaise, status: nextStatus };
}

export function isAfterTomorrow(dateStr: string): boolean {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  return dateStr > tomorrow;
}

export async function getOpeningBalanceDate(
  client: PoolClient,
  userId: string
): Promise<string> {
  const res = await client.query<{
    opening_balance_date: string | null;
    financial_year_start_month: number;
  }>(
    `SELECT opening_balance_date::text AS opening_balance_date,
            financial_year_start_month
     FROM accounting_settings
     WHERE user_id = $1 AND deleted_at IS NULL
     LIMIT 1`,
    [userId]
  );
  const row = res.rows[0];
  if (row?.opening_balance_date) {
    return row.opening_balance_date.slice(0, 10);
  }
  const fyStartMonth = Number(row?.financial_year_start_month ?? 4);
  const safeMonth =
    Number.isFinite(fyStartMonth) && fyStartMonth >= 1 && fyStartMonth <= 12
      ? Math.floor(fyStartMonth)
      : 4;
  const today = new Date();
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth() + 1;
  const fyYear = month >= safeMonth ? year : year - 1;
  return `${fyYear}-${String(safeMonth).padStart(2, "0")}-01`;
}

export function buildExpensePosting(params: {
  expenseDate: string;
  expenseAccountId: string;
  expenseAccountName: string;
  amountPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  paymentMethod: string;
  bankAccountId?: string | null;
  vendorId?: string | null;
  vendorName?: string | null;
  createdBy?: string | null;
}): Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> {
  const cashAccountKey: SystemAccountKey =
    params.paymentMethod === "cash"
      ? SYSTEM_KEYS.CASH
      : params.paymentMethod === "upi"
        ? SYSTEM_KEYS.UPI
        : SYSTEM_KEYS.BANK;

  const totalPaise =
    params.amountPaise + params.cgstPaise + params.sgstPaise + params.igstPaise;

  const lines: PostLineInput[] = [
    {
      accountId: params.expenseAccountId,
      debitPaise: params.amountPaise,
    },
  ];
  if (params.cgstPaise > 0) {
    lines.push({ systemKey: SYSTEM_KEYS.GST_INPUT_CGST, debitPaise: params.cgstPaise });
  }
  if (params.sgstPaise > 0) {
    lines.push({ systemKey: SYSTEM_KEYS.GST_INPUT_SGST, debitPaise: params.sgstPaise });
  }
  if (params.igstPaise > 0) {
    lines.push({ systemKey: SYSTEM_KEYS.GST_INPUT_IGST, debitPaise: params.igstPaise });
  }
  lines.push(
    params.bankAccountId
      ? {
          accountId: params.bankAccountId,
          creditPaise: totalPaise,
          contactId: params.vendorId ?? null,
        }
      : {
          systemKey: cashAccountKey,
          creditPaise: totalPaise,
          contactId: params.vendorId ?? null,
        }
  );

  const narration = params.vendorName
    ? `Expense: ${params.expenseAccountName} (${params.vendorName})`
    : `Expense: ${params.expenseAccountName}`;

  return {
    entryDate: params.expenseDate,
    narration,
    voucherType: "payment",
    createdBy: params.createdBy,
    lines,
  };
}

export function buildTransferPosting(params: {
  transferDate: string;
  fromAccountId: string;
  fromAccountName: string;
  toAccountId: string;
  toAccountName: string;
  amountPaise: number;
  notes?: string | null;
  createdBy?: string | null;
}): Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> {
  const suffix = params.notes ? ` (${params.notes})` : "";
  return {
    entryDate: params.transferDate,
    narration: `Transfer: ${params.fromAccountName} → ${params.toAccountName}${suffix}`,
    voucherType: "contra",
    createdBy: params.createdBy,
    lines: [
      { accountId: params.toAccountId, debitPaise: params.amountPaise },
      { accountId: params.fromAccountId, creditPaise: params.amountPaise },
    ],
  };
}

export function buildContactOpeningPosting(params: {
  entryDate: string;
  contactId: string;
  contactName: string;
  side: "receivable" | "payable";
  amountPaise: number;
  createdBy?: string | null;
}): Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> | null {
  if (params.amountPaise <= 0) return null;
  const lines: PostLineInput[] =
    params.side === "receivable"
      ? [
          {
            systemKey: SYSTEM_KEYS.ACCOUNTS_RECEIVABLE,
            debitPaise: params.amountPaise,
            contactId: params.contactId,
          },
          {
            systemKey: SYSTEM_KEYS.OPENING_BALANCE_EQUITY,
            creditPaise: params.amountPaise,
          },
        ]
      : [
          {
            systemKey: SYSTEM_KEYS.OPENING_BALANCE_EQUITY,
            debitPaise: params.amountPaise,
          },
          {
            systemKey: SYSTEM_KEYS.ACCOUNTS_PAYABLE,
            creditPaise: params.amountPaise,
            contactId: params.contactId,
          },
        ];

  return {
    entryDate: params.entryDate,
    narration: `Opening balance: ${params.contactName}`,
    voucherType: "journal",
    createdBy: params.createdBy,
    lines,
  };
}

export function buildAccountOpeningPosting(params: {
  entryDate: string;
  accountId: string;
  accountName: string;
  side: "debit" | "credit";
  amountPaise: number;
  createdBy?: string | null;
}): Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> | null {
  if (params.amountPaise <= 0) return null;
  const lines: PostLineInput[] =
    params.side === "debit"
      ? [
          { accountId: params.accountId, debitPaise: params.amountPaise },
          { systemKey: SYSTEM_KEYS.OPENING_BALANCE_EQUITY, creditPaise: params.amountPaise },
        ]
      : [
          { systemKey: SYSTEM_KEYS.OPENING_BALANCE_EQUITY, debitPaise: params.amountPaise },
          { accountId: params.accountId, creditPaise: params.amountPaise },
        ];

  return {
    entryDate: params.entryDate,
    narration: `Opening balance: ${params.accountName}`,
    voucherType: "journal",
    createdBy: params.createdBy,
    lines,
  };
}

export { postEntry, repostSource };
