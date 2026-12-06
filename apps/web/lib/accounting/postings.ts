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
  createdBy: string;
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

export function buildPaymentPosting(params: {
  direction: "received" | "paid";
  paymentDate: string;
  amountPaise: number;
  method: string;
  contactId: string;
  contactName: string;
  invoiceNumber?: string | null;
  reference?: string | null;
  createdBy: string;
}): Omit<PostEntryInput, "userId" | "sourceType" | "sourceId"> {
  const cashAccountKey: SystemAccountKey =
    params.method === "cash"
      ? SYSTEM_KEYS.CASH
      : params.method === "upi"
        ? SYSTEM_KEYS.UPI
        : SYSTEM_KEYS.BANK;

  const refSuffix = params.reference ? ` (${params.reference})` : "";

  if (params.direction === "received") {
    const narration = params.invoiceNumber
      ? `Receipt for ${params.invoiceNumber} from ${params.contactName}${refSuffix}`
      : `Receipt from ${params.contactName}${refSuffix}`;
    return {
      entryDate: params.paymentDate,
      narration,
      voucherType: "receipt",
      createdBy: params.createdBy,
      lines: [
        {
          systemKey: cashAccountKey,
          debitPaise: params.amountPaise,
        },
        {
          systemKey: SYSTEM_KEYS.ACCOUNTS_RECEIVABLE,
          creditPaise: params.amountPaise,
          contactId: params.contactId,
        },
      ],
    };
  }

  return {
    entryDate: params.paymentDate,
    narration: `Payment to ${params.contactName}${refSuffix}`,
    voucherType: "payment",
    createdBy: params.createdBy,
    lines: [
      {
        systemKey: SYSTEM_KEYS.ACCOUNTS_PAYABLE,
        debitPaise: params.amountPaise,
        contactId: params.contactId,
      },
      {
        systemKey: cashAccountKey,
        creditPaise: params.amountPaise,
      },
    ],
  };
}

/**
 * Recomputes invoice amount_paid and derived status (sent / partially_paid / paid)
 * from live payments using exact integer paise.
 */
export async function recalculateInvoicePaymentStatePaise(
  client: PoolClient,
  userId: string,
  invoiceId: string
): Promise<{ paidPaise: number; totalPaise: number; status: string }> {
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
    return { paidPaise: 0, totalPaise: 0, status: "draft" };
  }

  const payRes = await client.query<{ total_paid: string | number }>(
    `SELECT COALESCE(SUM(amount), 0) AS total_paid
     FROM accounting_payments
     WHERE invoice_id = $1
       AND user_id = $2
       AND direction = 'received'
       AND deleted_at IS NULL`,
    [invoiceId, userId]
  );

  const paidPaise = toPaise(payRes.rows[0]?.total_paid ?? "0");
  const totalPaise = toPaise(inv.total);

  let nextStatus = inv.status;
  if (inv.status !== "cancelled" && inv.status !== "draft") {
    if (totalPaise > 0 && paidPaise >= totalPaise) {
      nextStatus = "paid";
    } else if (paidPaise > 0) {
      nextStatus = "partially_paid";
    } else {
      nextStatus = "sent";
    }
  }

  await client.query(
    `UPDATE accounting_invoices
     SET amount_paid = $1, status = $2, updated_at = NOW()
     WHERE id = $3 AND user_id = $4`,
    [fromPaise(paidPaise), nextStatus, invoiceId, userId]
  );

  return { paidPaise, totalPaise, status: nextStatus };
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
  vendorId?: string | null;
  vendorName?: string | null;
  createdBy: string;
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
  lines.push({
    systemKey: cashAccountKey,
    creditPaise: totalPaise,
    contactId: params.vendorId ?? null,
  });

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
  createdBy: string;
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
  createdBy: string;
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
  createdBy: string;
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
