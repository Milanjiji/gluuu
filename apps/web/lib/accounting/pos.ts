import type { PoolClient } from "pg";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import {
  ensureDefaultAccounts,
  getAccountBySystemKey,
  SYSTEM_KEYS,
} from "@/lib/accounting/chart";
import { normalizeStateCode } from "@/lib/accounting/indian-states";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { cancelInvoiceInTx, createInvoiceInTx } from "@/lib/accounting/invoices";
import { postEntry } from "@/lib/accounting/ledger";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { verifyMpinHash } from "@/lib/accounting/mpin";
import { createPaymentInTx, deletePaymentInTx } from "@/lib/accounting/payments";
import {
  computeCashDifferencePaise,
  computeExpectedCashPaise,
  isValidIdempotencyKey,
  POS_HOLD_MAX_LINES,
  POS_HOLD_TTL_HOURS,
  POS_MAX_LINES,
  POS_MAX_QTY,
  POS_MIN_QTY,
  validatePosTenders,
  type PosPaymentMethod,
  type PosTenderInput,
} from "@/lib/accounting/pos-math";
import { todayInTimezone } from "@/lib/accounting/recurrence";
import type { UserRole } from "@/auth";
import { query, withTransaction } from "@/lib/db";

export class PosError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface PosItemSummary {
  id: string;
  name: string;
  unit: string;
  sale_price_paise: number;
  sale_price_formatted: string;
  barcode: string | null;
  sku: string | null;
  bin_location: string | null;
  in_stock: boolean;
  track_stock: boolean;
  stock_qty: number;
  gst_rate: number;
  image_url: string | null;
  mrp_paise?: number | null;
  apparel_brand?: string | null;
  apparel_season?: string | null;
  is_loose_item?: boolean;
  pack_unit?: string | null;
  pack_size?: number | null;
  nearest_expiry_date?: string | null;
  requires_serial?: boolean;
  warranty_months?: number | null;
  coverage_sqft_per_unit?: number | null;
  jewellery_purity?: string | null;
  net_weight_grams?: number | null;
  making_charge_per_gram?: number | null;
  huid_code?: string | null;
  isbn_code?: string | null;
  book_author?: string | null;
  book_publisher?: string | null;
  is_schedule_h?: boolean;
  drug_composition?: string | null;
  wholesale_price_paise?: number | null;
}

export interface PosSaleLineInput {
  itemId: string;
  quantity: number;
  unitPricePaise?: number | null;
  serialNumbers?: string[];
}

export interface CompletePosSaleInput {
  sessionId: string;
  lines: PosSaleLineInput[];
  discount?: number;
  discountType?: "flat" | "percent";
  customerContactId?: string | null;
  payments: PosTenderInput[];
  placeOfSupply?: string | null;
  notes?: string | null;
  idempotencyKey?: string | null;
  overrideMpin?: string | null;
  salespersonName?: string | null;
  contractorName?: string | null;
  contractorCommissionPct?: number | null;
  siteDelivery?: {
    siteAddress: string;
    vehicleInfo?: string | null;
  } | null;
  tradeIn?: {
    deviceName: string;
    serialOrImei?: string | null;
    valueRupees: number;
  } | null;
  oldGold?: {
    description: string;
    weightGrams: number;
    purity?: string | null;
    valueRupees: number;
  } | null;
  voucherCode?: string | null;
  voucherAmountRupees?: number | null;
  doctorName?: string | null;
  patientName?: string | null;
  prescriptionNumber?: string | null;
  staffChangePocket?: {
    amountPaise: number;
    staffName?: string | null;
  } | null;
}

export async function ensureWalkInCustomerInTx(
  client: PoolClient,
  userId: string,
  audit: AuditContext | null
): Promise<string> {
  const existing = await client.query<{ id: string }>(
    `SELECT id FROM accounting_contacts
     WHERE user_id = $1 AND is_walk_in = true AND deleted_at IS NULL
     LIMIT 1`,
    [userId]
  );
  if (existing.rows[0]) {
    return existing.rows[0].id;
  }

  const ins = await client.query<{ id: string }>(
    `INSERT INTO accounting_contacts (
       user_id, type, name, is_walk_in, reminders_enabled, is_active
     )
     VALUES ($1, 'customer', 'Walk-in customer', true, false, true)
     ON CONFLICT (user_id) WHERE is_walk_in = true AND deleted_at IS NULL
     DO UPDATE SET updated_at = accounting_contacts.updated_at
     RETURNING id`,
    [userId]
  );
  const contactId = ins.rows[0].id;

  await recordAudit(client, {
    userId,
    actor: audit,
    action: "contact.create",
    entityType: "contact",
    entityId: contactId,
    entityLabel: "Walk-in customer",
    summary: "Created Walk-in customer for POS",
    after: { type: "customer", name: "Walk-in customer", is_walk_in: true },
  });

  return contactId;
}

export async function getCurrentPosSession(userId: string, actorId: string) {
  const res = await query<Record<string, unknown>>(
    `SELECT s.*, u.name AS opened_by_name, u.email AS opened_by_email
     FROM accounting_pos_sessions s
     LEFT JOIN auth_users u ON u.id = s.opened_by
     WHERE s.user_id = $1 AND s.opened_by = $2 AND s.status = 'open'
     LIMIT 1`,
    [userId, actorId]
  );
  return res.rows[0] ?? null;
}

export async function openPosSession(params: {
  userId: string;
  actorId: string;
  openingCashPaise: number;
  notes?: string | null;
  audit: AuditContext | null;
}) {
  const { userId, actorId, openingCashPaise, notes = null, audit } = params;
  if (!Number.isSafeInteger(openingCashPaise) || openingCashPaise < 0) {
    throw new PosError("Opening cash must be a non-negative integer paise", 400);
  }

  return withTransaction(async (client) => {
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM accounting_pos_sessions
       WHERE user_id = $1 AND opened_by = $2 AND status = 'open'
       LIMIT 1`,
      [userId, actorId]
    );
    if (existing.rows[0]) {
      throw new PosError("You already have an open POS session.", 409);
    }

    const ins = await client.query<Record<string, unknown>>(
      `INSERT INTO accounting_pos_sessions (
         user_id, opened_by, opening_cash_paise, notes, status
       )
       VALUES ($1, $2, $3, $4, 'open')
       RETURNING *`,
      [userId, actorId, openingCashPaise, notes?.trim() || null]
    );
    const session = ins.rows[0];

    await recordAudit(client, {
      userId,
      actor: audit,
      action: "pos_session.open",
      entityType: "pos_session",
      entityId: String(session.id),
      entityLabel: `Session ${String(session.id).slice(0, 8)}`,
      summary: `Opened POS session with ₹${fromPaise(openingCashPaise)}`,
      after: { opening_cash_paise: openingCashPaise, status: "open" },
    });

    return session;
  });
}

async function computeSessionReportInClient(
  client: PoolClient | null,
  userId: string,
  sessionId: string
) {
  const run = client ? client.query.bind(client) : query;
  const sessRes = await run<{
    id: string;
    user_id: string;
    opened_by: string | null;
    opened_at: string;
    opening_cash_paise: string | number;
    closed_by: string | null;
    closed_at: string | null;
    counted_cash_paise: string | number | null;
    expected_cash_paise: string | number | null;
    difference_paise: string | number | null;
    notes: string | null;
    status: "open" | "closed";
  }>(
    `SELECT * FROM accounting_pos_sessions WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [sessionId, userId]
  );
  const s = sessRes.rows[0];
  if (!s) return null;

  const payRes = await run<{
    method: string;
    direction: string;
    total_amount: string;
  }>(
    `SELECT method, direction, COALESCE(SUM(amount), 0)::text AS total_amount
     FROM accounting_payments
     WHERE user_id = $1 AND pos_session_id = $2 AND deleted_at IS NULL
     GROUP BY method, direction`,
    [userId, sessionId]
  );

  let cashReceivedPaise = 0;
  let cashRefundsPaise = 0;
  let upiTotalPaise = 0;
  let cardTotalPaise = 0;
  for (const r of payRes.rows) {
    const p = toPaise(r.total_amount);
    if (r.method === "cash") {
      if (r.direction === "received") cashReceivedPaise += p;
      else cashRefundsPaise += p;
    } else if (r.method === "upi" && r.direction === "received") {
      upiTotalPaise += p;
    } else if (r.method === "card" && r.direction === "received") {
      cardTotalPaise += p;
    }
  }

  const invRes = await run<{
    sales_count: number;
    void_count: number;
    total_sales: string;
    total_discounts: string;
  }>(
    `SELECT
       COUNT(*) FILTER (WHERE status <> 'cancelled')::int AS sales_count,
       COUNT(*) FILTER (WHERE status = 'cancelled')::int AS void_count,
       COALESCE(SUM(total) FILTER (WHERE status <> 'cancelled'), 0)::text AS total_sales,
       COALESCE(SUM(
         CASE WHEN discount_type = 'flat' THEN discount ELSE (subtotal * discount / 100.0) END
       ) FILTER (WHERE status <> 'cancelled'), 0)::text AS total_discounts
     FROM accounting_invoices
     WHERE user_id = $1 AND pos_session_id = $2 AND deleted_at IS NULL`,
    [userId, sessionId]
  );
  const invStats = invRes.rows[0];
  const staffChangeRes = await run<{
    cash_in_paise: string;
    cash_out_paise: string;
  }>(
    `SELECT
       COALESCE(SUM(amount_paise) FILTER (WHERE pos_session_id = $2 AND status <> 'cancelled'), 0)::text AS cash_in_paise,
       COALESCE(SUM(amount_paise) FILTER (WHERE settled_session_id = $2 AND settled_method = 'cash' AND status = 'settled'), 0)::text AS cash_out_paise
     FROM accounting_pos_staff_change
     WHERE user_id = $1`,
    [userId, sessionId]
  );
  const staffChangeInPaise = Number(staffChangeRes.rows[0]?.cash_in_paise ?? 0);
  const staffChangeOutCashPaise = Number(staffChangeRes.rows[0]?.cash_out_paise ?? 0);

  const pendingStaffRes = await run<{
    id: string;
    staff_name: string;
    amount_paise: string | number;
    created_at: string;
  }>(
    `SELECT id, staff_name, amount_paise, created_at
     FROM accounting_pos_staff_change
     WHERE user_id = $1 AND status = 'pending'
     ORDER BY created_at DESC`,
    [userId]
  );
  const pendingStaffChanges = pendingStaffRes.rows.map((r) => ({
    id: r.id,
    staff_name: r.staff_name,
    amount_paise: Number(r.amount_paise),
    amount_formatted: fromPaise(Number(r.amount_paise)),
    created_at: r.created_at,
  }));
  const pendingStaffChangeTotalPaise = pendingStaffChanges.reduce(
    (s, r) => s + r.amount_paise,
    0
  );

  const openingCashPaise = Number(s.opening_cash_paise);
  const expectedCashPaise = computeExpectedCashPaise({
    openingCashPaise,
    cashPaymentsPaise: cashReceivedPaise + staffChangeInPaise,
    cashRefundsPaise: cashRefundsPaise + staffChangeOutCashPaise,
  });

  return {
    session: {
      ...s,
      opening_cash_paise: openingCashPaise,
      counted_cash_paise:
        s.counted_cash_paise !== null ? Number(s.counted_cash_paise) : null,
      expected_cash_paise:
        s.expected_cash_paise !== null ? Number(s.expected_cash_paise) : expectedCashPaise,
      difference_paise: s.difference_paise !== null ? Number(s.difference_paise) : null,
    },
    totalsByMethod: {
      cash_paise: cashReceivedPaise,
      cash_formatted: fromPaise(cashReceivedPaise),
      upi_paise: upiTotalPaise,
      upi_formatted: fromPaise(upiTotalPaise),
      card_paise: cardTotalPaise,
      card_formatted: fromPaise(cardTotalPaise),
    },
    pendingStaffChanges,
    pendingStaffChangeTotalPaise,
    pendingStaffChangeTotalFormatted: fromPaise(pendingStaffChangeTotalPaise),
    salesCount: invStats?.sales_count ?? 0,
    voidCount: invStats?.void_count ?? 0,
    totalSalesPaise: toPaise(invStats?.total_sales ?? "0"),
    totalSalesFormatted: fromPaise(toPaise(invStats?.total_sales ?? "0")),
    totalDiscountsPaise: toPaise(invStats?.total_discounts ?? "0"),
    totalDiscountsFormatted: fromPaise(toPaise(invStats?.total_discounts ?? "0")),
    expectedCashPaise,
    expectedCashFormatted: fromPaise(expectedCashPaise),
  };
}

export async function getPosSessionReport(params: {
  userId: string;
  sessionId: string;
  actorId: string;
  role: UserRole;
}) {
  const { userId, sessionId, actorId, role } = params;
  const rep = await computeSessionReportInClient(null, userId, sessionId);
  if (!rep) return null;
  if (role === "cashier" && rep.session.opened_by !== actorId) {
    throw new PosError("Cashiers can only view their own session report.", 403);
  }
  return rep;
}

export async function closePosSession(params: {
  userId: string;
  actorId: string;
  role: UserRole;
  sessionId?: string | null;
  countedCashPaise: number;
  notes?: string | null;
  audit: AuditContext | null;
}) {
  const { userId, actorId, role, sessionId, countedCashPaise, notes = null, audit } = params;
  if (!Number.isSafeInteger(countedCashPaise) || countedCashPaise < 0) {
    throw new PosError("Counted cash must be a non-negative integer paise", 400);
  }

  return withTransaction(async (client) => {
    const sessRes = sessionId
      ? await client.query<{ id: string; opened_by: string | null; status: string }>(
          `SELECT id, opened_by, status FROM accounting_pos_sessions
           WHERE id = $1 AND user_id = $2 FOR UPDATE`,
          [sessionId, userId]
        )
      : await client.query<{ id: string; opened_by: string | null; status: string }>(
          `SELECT id, opened_by, status FROM accounting_pos_sessions
           WHERE user_id = $1 AND opened_by = $2 AND status = 'open' FOR UPDATE`,
          [userId, actorId]
        );
    const sess = sessRes.rows[0];
    if (!sess) throw new PosError("Open POS session not found.", 404);
    if (sess.status === "closed") {
      throw new PosError("This POS session is already closed.", 409);
    }
    if (role === "cashier" && sess.opened_by !== actorId) {
      throw new PosError("Cashiers can only close their own session.", 403);
    }

    const reportBefore = await computeSessionReportInClient(client, userId, sess.id);
    if (!reportBefore) throw new PosError("Session not found", 404);

    const expectedCashPaise = reportBefore.expectedCashPaise;
    const differencePaise = computeCashDifferencePaise({
      countedCashPaise,
      expectedCashPaise,
    });

    await client.query(
      `UPDATE accounting_pos_sessions
       SET status = 'closed',
           closed_by = $3,
           closed_at = now(),
           counted_cash_paise = $4,
           expected_cash_paise = $5,
           difference_paise = $6,
           notes = COALESCE($7, notes)
       WHERE id = $1 AND user_id = $2`,
      [
        sess.id,
        userId,
        actorId,
        countedCashPaise,
        expectedCashPaise,
        differencePaise,
        notes?.trim() || null,
      ]
    );

    const holdsRes = await client.query<{ c: number }>(
      `SELECT count(*)::int AS c FROM accounting_pos_held_bills
       WHERE user_id = $1 AND pos_session_id = $2
         AND created_at >= now() - ($3 || ' hours')::interval`,
      [userId, sess.id, String(POS_HOLD_TTL_HOURS)]
    );
    const activeHoldsCount = holdsRes.rows[0]?.c ?? 0;

    await recordAudit(client, {
      userId,
      actor: audit,
      action: "pos_session.close",
      entityType: "pos_session",
      entityId: sess.id,
      entityLabel: `Session ${sess.id.slice(0, 8)}`,
      summary: `Closed POS session (counted ₹${fromPaise(countedCashPaise)}, expected ₹${fromPaise(expectedCashPaise)}, diff ₹${fromPaise(differencePaise)})`,
      before: { status: "open" },
      after: {
        status: "closed",
        counted_cash_paise: countedCashPaise,
        expected_cash_paise: expectedCashPaise,
        difference_paise: differencePaise,
      },
    });

    const reportAfter = await computeSessionReportInClient(client, userId, sess.id);
    return {
      report: reportAfter!,
      warnings:
        activeHoldsCount > 0
          ? [`${activeHoldsCount} held bill(s) remain from this session and will expire after 24 hours.`]
          : [],
    };
  });
}

export async function completePosSale(params: {
  userId: string;
  actorId: string;
  role: UserRole;
  audit: AuditContext | null;
  input: CompletePosSaleInput;
  afterWriteHook?: (client: PoolClient, invoiceId: string) => Promise<void>;
}) {
  const { userId, actorId, role, audit, input, afterWriteHook } = params;
  if (!Array.isArray(input.lines) || input.lines.length === 0) {
    throw new PosError("Add at least one item to complete the sale.", 400);
  }
  if (input.lines.length > POS_MAX_LINES) {
    throw new PosError(`Maximum ${POS_MAX_LINES} lines allowed per sale.`, 400);
  }
  for (const line of input.lines) {
    if (!Number.isFinite(line.quantity) || line.quantity < POS_MIN_QTY || line.quantity > POS_MAX_QTY) {
      throw new PosError(`Quantity must be between ${POS_MIN_QTY} and ${POS_MAX_QTY}.`, 400);
    }
  }

  let idempotencyKey: string | null = null;
  if (input.idempotencyKey !== undefined && input.idempotencyKey !== null && input.idempotencyKey !== "") {
    if (!isValidIdempotencyKey(input.idempotencyKey)) {
      throw new PosError("Invalid idempotency key format.", 400);
    }
    idempotencyKey = input.idempotencyKey;
  }

  return withTransaction(async (client) => {
    // Serialize concurrent requests using the same idempotencyKey via advisory lock
    if (idempotencyKey) {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))`, [
        userId,
        idempotencyKey,
      ]);
      const existingInv = await client.query<Record<string, unknown>>(
        `SELECT * FROM accounting_invoices
         WHERE user_id = $1 AND idempotency_key = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [userId, idempotencyKey]
      );
      if (existingInv.rows[0]) {
        const invRow = existingInv.rows[0];
        const pays = await client.query<Record<string, unknown>>(
          `SELECT * FROM accounting_payments
           WHERE user_id = $1 AND invoice_id = $2 AND deleted_at IS NULL
           ORDER BY created_at ASC`,
          [userId, invRow.id]
        );
        return {
          idempotentReplay: true,
          invoice: {
            id: String(invRow.id),
            invoice_number: String(invRow.invoice_number),
            total: Number(invRow.total),
            total_paise: toPaise(String(invRow.total)),
            subtotal_paise: toPaise(String(invRow.subtotal)),
            tax_total_paise: toPaise(String(invRow.tax_total)),
            amount_paid_paise: toPaise(String(invRow.amount_paid ?? 0)),
            status: String(invRow.status),
          },
          payments: pays.rows.map((p) => ({
            id: String(p.id),
            method: String(p.method),
            amount_paise: toPaise(String(p.amount)),
          })),
          changeDuePaise: 0,
          warnings: [],
        };
      }
    }

    // Lock settings row (also needed by createInvoiceInTx; consistent lock order prevents deadlocks)
    await client.query(
      `INSERT INTO accounting_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [userId]
    );
    const settingsRes = await client.query<{
      timezone: string | null;
      business_state: string | null;
      business_sector: string | null;
      pos_allow_price_override: boolean;
      pos_max_sale_paise: string | number | null;
      pos_mpin_hash: string | null;
      gold_rate_24k: string | number | null;
      gold_rate_22k: string | number | null;
      gold_rate_18k: string | number | null;
      silver_rate_gram: string | number | null;
    }>(
      `SELECT timezone, business_state, business_sector, pos_allow_price_override, pos_max_sale_paise, pos_mpin_hash,
              gold_rate_24k, gold_rate_22k, gold_rate_18k, silver_rate_gram
       FROM accounting_settings
       WHERE user_id = $1
       FOR UPDATE`,
      [userId]
    );
    const settings = settingsRes.rows[0];

    // Verify open POS session
    const sessRes = await client.query<{ id: string; opened_by: string | null; status: string }>(
      `SELECT id, opened_by, status FROM accounting_pos_sessions
       WHERE id = $1 AND user_id = $2
       LIMIT 1`,
      [input.sessionId, userId]
    );
    const session = sessRes.rows[0];
    if (!session) throw new PosError("POS session not found.", 404);
    if (session.status !== "open") {
      throw new PosError("POS session is closed. Open a new session to bill.", 400);
    }
    if (role === "cashier" && session.opened_by !== actorId) {
      throw new PosError("Cashiers can only bill in their own open session.", 403);
    }

    // Load items strictly for this business
    const itemIds = Array.from(new Set(input.lines.map((l) => l.itemId)));
    const itemsRes = await client.query<{
      id: string;
      name: string;
      sale_price: string | number;
      mrp: string | number | null;
      gst_rate: string | number;
      hsn_code: string | null;
      is_active: boolean;
      requires_serial: boolean;
      warranty_months: number | null;
      jewellery_purity: string | null;
      net_weight_grams: string | number | null;
      making_charge_per_gram: string | number | null;
      is_schedule_h: boolean;
      wholesale_price: string | number | null;
    }>(
      `SELECT id, name, sale_price, wholesale_price, mrp, gst_rate, hsn_code, is_active, requires_serial, warranty_months,
              jewellery_purity, net_weight_grams, making_charge_per_gram, is_schedule_h
       FROM accounting_items
       WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
      [itemIds, userId]
    );
    const itemMap = new Map(itemsRes.rows.map((r) => [r.id, r]));

    const invoiceItemsInput = [];
    const priceOverrides: Array<{
      item_id: string;
      item_name: string;
      original_price_paise: number;
      new_price_paise: number;
      quantity: number;
    }> = [];
    for (const reqLine of input.lines) {
      const item = itemMap.get(reqLine.itemId);
      if (!item) {
        throw new PosError("One or more selected items were not found.", 404);
      }
      if (!item.is_active) {
        throw new PosError(`Item "${item.name}" is inactive.`, 400);
      }
      if (settings?.business_sector === "pharmacy" && item.is_schedule_h) {
        if (!input.patientName?.trim() || !input.doctorName?.trim()) {
          throw new PosError(
            `Patient Name and Doctor Name are required for Schedule H drug "${item.name}".`,
            400
          );
        }
      }
      const serverPricePaise = toPaise(item.sale_price);
      let liveJewelleryPaise: number | null = null;
      if (settings?.business_sector === "jewellery" && item.net_weight_grams && Number(item.net_weight_grams) > 0) {
        const purity = (item.jewellery_purity || "").toUpperCase();
        const rateRaw =
          purity === "24K"
            ? settings.gold_rate_24k
            : purity === "22K"
              ? settings.gold_rate_22k
              : purity === "18K"
                ? settings.gold_rate_18k
                : purity === "SILVER"
                  ? settings.silver_rate_gram
                  : null;
        if (rateRaw !== null && rateRaw !== undefined && Number(rateRaw) > 0) {
          const perGram = Number(rateRaw) + Number(item.making_charge_per_gram ?? 0);
          liveJewelleryPaise = Math.round(perGram * Number(item.net_weight_grams) * 100);
        }
      }
      const matchesLiveJewelleryRate =
        liveJewelleryPaise !== null &&
        reqLine.unitPricePaise !== undefined &&
        reqLine.unitPricePaise !== null &&
        Math.abs(reqLine.unitPricePaise - liveJewelleryPaise) <= 1;

      const matchesWholesalePrice =
        settings?.business_sector === "wholesale" &&
        item.wholesale_price !== null &&
        item.wholesale_price !== undefined &&
        reqLine.unitPricePaise === toPaise(item.wholesale_price);

      const hasCustomPrice =
        reqLine.unitPricePaise !== undefined &&
        reqLine.unitPricePaise !== null &&
        Number.isSafeInteger(reqLine.unitPricePaise) &&
        reqLine.unitPricePaise >= 0 &&
        reqLine.unitPricePaise !== serverPricePaise &&
        !matchesLiveJewelleryRate &&
        !matchesWholesalePrice;

      if (hasCustomPrice) {
        if (
          settings?.business_sector === "grocery" &&
          item.mrp !== null &&
          item.mrp !== undefined &&
          toPaise(item.mrp) > 0 &&
          (reqLine.unitPricePaise ?? 0) > toPaise(item.mrp)
        ) {
          throw new PosError(
            `Selling price for "${item.name}" cannot exceed MRP (₹${Number(item.mrp).toFixed(2)}).`,
            400
          );
        }
        if (!verifyMpinHash(input.overrideMpin || "", settings?.pos_mpin_hash)) {
          throw new PosError(
            "Valid 4-digit Manager MPIN is required to override item price.",
            403
          );
        }
        priceOverrides.push({
          item_id: item.id,
          item_name: item.name,
          original_price_paise: serverPricePaise,
          new_price_paise: reqLine.unitPricePaise!,
          quantity: reqLine.quantity,
        });
      }

      const effectivePricePaise = hasCustomPrice ? reqLine.unitPricePaise! : serverPricePaise;

      invoiceItemsInput.push({
        item_id: item.id,
        description: item.name,
        quantity: reqLine.quantity,
        unit_price: fromPaiseNumber(effectivePricePaise),
        gst_rate: Number(item.gst_rate ?? 0),
        hsn_code: item.hsn_code,
      });
    }

    // Resolve customer (default to Walk-in customer)
    let contactId: string;
    let isWalkIn = false;
    let customerName: string | null = null;
    let customerStateCode: string | null = null;

    if (input.customerContactId) {
      const cRes = await client.query<{
        id: string;
        name: string;
        is_active: boolean;
        is_walk_in: boolean;
        billing_address: string | null;
        shipping_address: string | null;
      }>(
        `SELECT id, name, is_active, is_walk_in, billing_address, shipping_address
         FROM accounting_contacts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [input.customerContactId, userId]
      );
      const c = cRes.rows[0];
      if (!c) throw new PosError("Customer not found.", 404);
      if (!c.is_active) throw new PosError("Selected customer is inactive.", 400);
      contactId = c.id;
      customerName = c.name;
      isWalkIn = Boolean(c.is_walk_in);
    } else {
      contactId = await ensureWalkInCustomerInTx(client, userId, audit);
      isWalkIn = true;
    }

    const placeOfSupply = input.placeOfSupply ?? settings?.business_state ?? null;
    const bizCode = normalizeStateCode(settings?.business_state);
    const posCode = normalizeStateCode(placeOfSupply);
    if (customerStateCode === null) customerStateCode = posCode;
    const isInterState = Boolean(bizCode && posCode && bizCode !== posCode);

    const hasTradeInDiscount =
      settings?.business_sector === "electronics" &&
      input.tradeIn &&
      input.tradeIn.deviceName.trim() &&
      input.tradeIn.valueRupees > 0;
    const hasOldGoldDiscount =
      settings?.business_sector === "jewellery" &&
      input.oldGold &&
      input.oldGold.description.trim() &&
      input.oldGold.valueRupees > 0;
    const hasVoucherDiscount =
      settings?.business_sector === "bookstore" &&
      input.voucherCode &&
      input.voucherCode.trim() &&
      (input.voucherAmountRupees ?? 0) > 0;
    const discount = hasTradeInDiscount
      ? Math.max(input.discount ?? 0, input.tradeIn!.valueRupees)
      : hasOldGoldDiscount
        ? Math.max(input.discount ?? 0, input.oldGold!.valueRupees)
        : hasVoucherDiscount
          ? Math.max(input.discount ?? 0, input.voucherAmountRupees!)
          : (input.discount ?? 0);
    const discountType =
      hasTradeInDiscount || hasOldGoldDiscount || hasVoucherDiscount
        ? "flat"
        : (input.discountType ?? "flat");

    const computedPreview = computeInvoicePaise({
      items: invoiceItemsInput,
      discount,
      discount_type: discountType,
      is_inter_state: isInterState,
    });

    const maxSalePaise = Number(settings?.pos_max_sale_paise ?? 100_000_000);
    if (computedPreview.total_paise > maxSalePaise) {
      throw new PosError(`Sale total exceeds maximum allowed amount of ₹${fromPaise(maxSalePaise)}.`, 400);
    }

    const tenderCheck = validatePosTenders({
      tenders: input.payments,
      invoiceTotalPaise: computedPreview.total_paise,
      allowPayLater: !isWalkIn,
    });
    if (!tenderCheck.ok) {
      throw new PosError(tenderCheck.error, 400);
    }

    // Check Kirana Khata credit limit for unpaid/credit portion in Grocery mode
    if (
      settings?.business_sector === "grocery" &&
      !isWalkIn &&
      tenderCheck.data.totalAppliedPaise < computedPreview.total_paise
    ) {
      const custLimitRes = await client.query<{ khata_credit_limit: string | number | null }>(
        `SELECT khata_credit_limit FROM accounting_contacts WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [contactId, userId]
      );
      const limitVal = custLimitRes.rows[0]?.khata_credit_limit;
      if (limitVal !== null && limitVal !== undefined && Number(limitVal) > 0) {
        const unpaidRes = await client.query<{ unpaid: string | number }>(
          `SELECT COALESCE(SUM(GREATEST(0, total - amount_paid - credits_applied)), 0)::numeric AS unpaid
           FROM accounting_invoices
           WHERE user_id = $1 AND contact_id = $2 AND deleted_at IS NULL AND status IN ('sent', 'partially_paid')`,
          [userId, contactId]
        );
        const currentUnpaid = Number(unpaidRes.rows[0]?.unpaid ?? 0);
        const newCredit = (computedPreview.total_paise - tenderCheck.data.totalAppliedPaise) / 100;
        if (currentUnpaid + newCredit > Number(limitVal)) {
          throw new PosError(
            `Khata credit limit exceeded (Limit: ₹${Number(limitVal).toFixed(2)}, Current due: ₹${currentUnpaid.toFixed(2)}).`,
            400
          );
        }
      }
    }

    const issueDate = todayInTimezone(settings?.timezone || "Asia/Kolkata");

    const overrideSummaryNote =
      priceOverrides.length > 0
        ? priceOverrides
            .map(
              (o) =>
                `Price override (${o.item_name}: ₹${fromPaise(o.original_price_paise)} → ₹${fromPaise(o.new_price_paise)})`
            )
            .join("; ")
        : null;
    const finalNotes = [input.notes?.trim(), overrideSummaryNote].filter(Boolean).join(" | ") || null;

    // 1. Create the invoice via shared createInvoiceInTx
    const invResult = await createInvoiceInTx(client, {
      userId,
      source: "pos",
      posSessionId: session.id,
      idempotencyKey,
      audit,
      data: {
        contact_id: contactId,
        status: "sent",
        issue_date: issueDate,
        due_date: issueDate,
        discount,
        discount_type: discountType,
        is_inter_state: isInterState,
        place_of_supply: placeOfSupply,
        notes: finalNotes,
        items: invoiceItemsInput,
      },
    });
    if ("error" in invResult) {
      throw new PosError(invResult.error, invResult.status);
    }

    const salesperson = input.salespersonName?.trim() || null;
    if (salesperson) {
      await client.query(
        `UPDATE accounting_invoices SET salesperson_name = $1 WHERE id = $2`,
        [salesperson, invResult.invoice.id]
      );
    }
    const contractor = input.contractorName?.trim() || null;
    if (contractor) {
      await client.query(
        `UPDATE accounting_invoices
         SET contractor_name = $1, contractor_commission_pct = $2
         WHERE id = $3`,
        [contractor, input.contractorCommissionPct ?? 0, invResult.invoice.id]
      );
    }
    if (
      settings?.business_sector === "pharmacy" &&
      (input.doctorName?.trim() || input.patientName?.trim() || input.prescriptionNumber?.trim())
    ) {
      await client.query(
        `UPDATE accounting_invoices
         SET doctor_name = $1, patient_name = $2, prescription_number = $3
         WHERE id = $4`,
        [
          input.doctorName?.trim() || null,
          input.patientName?.trim() || null,
          input.prescriptionNumber?.trim() || null,
          invResult.invoice.id,
        ]
      );
    }
    if (input.siteDelivery && input.siteDelivery.siteAddress.trim()) {
      const cntRes = await client.query<{ cnt: string | number }>(
        `SELECT COUNT(*)::int AS cnt FROM accounting_hardware_dispatches WHERE user_id = $1`,
        [userId]
      );
      const challanNo = `DC-${String(Number(cntRes.rows[0]?.cnt || 0) + 1).padStart(3, "0")}`;
      const summaryText = invoiceItemsInput.map((l) => `${l.description} × ${l.quantity}`).join(", ").slice(0, 480);
      await client.query(
        `INSERT INTO accounting_hardware_dispatches
           (user_id, challan_number, invoice_id, customer_name, site_address, vehicle_info, items_summary)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          userId,
          challanNo,
          invResult.invoice.id,
          (!isWalkIn && customerName) ? customerName : (contractor || "Site Customer"),
          input.siteDelivery.siteAddress.trim(),
          input.siteDelivery.vehicleInfo?.trim() || null,
          summaryText || "Hardware order",
        ]
      );
    }

    // 1b. Deduct component stock for any sold Apparel Combo / Lookbook Sets
    const soldItemIds = input.lines.map((l) => l.itemId);
    const comboRows = await client.query<{
      combo_item_id: string;
      combo_name: string;
      component_item_id: string;
      comp_qty: string | number;
      track_stock: boolean;
      average_cost: string | number | null;
      purchase_price: string | number | null;
    }>(
      `SELECT c.combo_item_id, c.name AS combo_name, ci.component_item_id, ci.qty AS comp_qty,
              i.track_stock, i.average_cost, i.purchase_price
       FROM accounting_apparel_combos c
       JOIN accounting_apparel_combo_items ci ON ci.combo_id = c.id
       JOIN accounting_items i ON i.id = ci.component_item_id
       WHERE c.user_id = $1 AND c.combo_item_id = ANY($2::uuid[]) AND i.deleted_at IS NULL`,
      [userId, soldItemIds]
    );
    for (const row of comboRows.rows) {
      if (!row.track_stock) continue;
      const lineQty = input.lines
        .filter((l) => l.itemId === row.combo_item_id)
        .reduce((sum, l) => sum + l.quantity, 0);
      const deductQty = Number(row.comp_qty) * lineQty;
      if (deductQty <= 0) continue;
      await client.query(
        `UPDATE accounting_items SET stock_qty = stock_qty - $1, updated_at = now() WHERE id = $2`,
        [deductQty, row.component_item_id]
      );
      const unitCostPaise = Math.round(
        Number(row.average_cost ?? row.purchase_price ?? 0) * 100
      );
      await client.query(
        `INSERT INTO accounting_stock_movements
           (user_id, item_id, qty_change, source_type, source_id, movement_date, note, value_paise, unit_cost_paise)
         VALUES ($1, $2, $3, 'invoice', $4, $5::date, $6, $7, $8)`,
        [
          userId,
          row.component_item_id,
          -deductQty,
          invResult.invoice.id,
          issueDate,
          `Combo set sale: ${row.combo_name}`,
          -Math.round(unitCostPaise * deductQty),
          unitCostPaise,
        ]
      );
    }

    // 1b-2. Deduct raw ingredients from Recipe BOM (Catering / Manufacturing)
    const recipeRows = await client.query<{
      dish_item_id: string;
      dish_name: string;
      ingredient_item_id: string;
      qty_per_unit: string | number;
      track_stock: boolean;
      average_cost: string | number | null;
      purchase_price: string | number | null;
    }>(
      `SELECT r.dish_item_id, d.name AS dish_name, r.ingredient_item_id, r.qty_per_unit,
              ing.track_stock, ing.average_cost, ing.purchase_price
       FROM accounting_catering_recipes r
       JOIN accounting_items d ON d.id = r.dish_item_id
       JOIN accounting_items ing ON ing.id = r.ingredient_item_id
       WHERE r.user_id = $1 AND r.dish_item_id = ANY($2::uuid[]) AND ing.deleted_at IS NULL`,
      [userId, soldItemIds]
    );
    for (const rRow of recipeRows.rows) {
      if (!rRow.track_stock) continue;
      const lineQty = input.lines
        .filter((l) => l.itemId === rRow.dish_item_id)
        .reduce((sum, l) => sum + l.quantity, 0);
      const deductQty = Number(rRow.qty_per_unit) * lineQty;
      if (deductQty <= 0) continue;
      await client.query(
        `UPDATE accounting_items SET stock_qty = stock_qty - $1, updated_at = now() WHERE id = $2`,
        [deductQty, rRow.ingredient_item_id]
      );
      const unitCostPaise = Math.round(
        Number(rRow.average_cost ?? rRow.purchase_price ?? 0) * 100
      );
      await client.query(
        `INSERT INTO accounting_stock_movements
           (user_id, item_id, qty_change, source_type, source_id, movement_date, note, value_paise, unit_cost_paise)
         VALUES ($1, $2, $3, 'invoice', $4, $5::date, $6, $7, $8)`,
        [
          userId,
          rRow.ingredient_item_id,
          -deductQty,
          invResult.invoice.id,
          issueDate,
          `Recipe BOM: ${rRow.dish_name}`,
          -Math.round(unitCostPaise * deductQty),
          unitCostPaise,
        ]
      );
    }

    // 1c. FEFO batch deduction for Grocery, Pharmacy & Bakery modes
    if (
      settings?.business_sector === "grocery" ||
      settings?.business_sector === "pharmacy" ||
      settings?.business_sector === "bakery"
    ) {
      for (const reqLine of input.lines) {
        let remainingToDeduct = reqLine.quantity;
        const batchRows = await client.query<{ id: string; qty_remaining: string | number }>(
          `SELECT id, qty_remaining
           FROM accounting_item_batches
           WHERE user_id = $1 AND item_id = $2 AND qty_remaining > 0
           ORDER BY expiry_date ASC NULLS LAST, created_at ASC
           FOR UPDATE`,
          [userId, reqLine.itemId]
        );
        for (const b of batchRows.rows) {
          if (remainingToDeduct <= 0) break;
          const avail = Number(b.qty_remaining);
          const take = Math.min(avail, remainingToDeduct);
          await client.query(
            `UPDATE accounting_item_batches
             SET qty_remaining = qty_remaining - $1, updated_at = now()
             WHERE id = $2`,
            [take, b.id]
          );
          await client.query(
            `INSERT INTO accounting_item_batch_deductions (user_id, invoice_id, batch_id, qty)
             VALUES ($1, $2, $3, $4)`,
            [userId, invResult.invoice.id, b.id, take]
          );
          remainingToDeduct = Number((remainingToDeduct - take).toFixed(3));
        }
      }
    }

    // 1d. Electronics IMEI / Serial assignment + Warranty + Trade-In
    for (const reqLine of input.lines) {
      const itemMeta = itemMap.get(reqLine.itemId);
      const cleanSerials = Array.from(
        new Set((reqLine.serialNumbers ?? []).map((s) => s.trim()).filter(Boolean))
      );
      if (settings?.business_sector === "electronics" && itemMeta?.requires_serial) {
        if (!Number.isInteger(reqLine.quantity) || cleanSerials.length !== reqLine.quantity) {
          throw new PosError(
            `Enter ${reqLine.quantity} unique IMEI / Serial number(s) for "${itemMeta.name}".`,
            400
          );
        }
      }
      if (cleanSerials.length === 0) continue;
      const warrantyMonths = itemMeta?.warranty_months ?? null;
      for (const cleanSn of cleanSerials) {
        const upd = await client.query(
          `UPDATE accounting_item_serials
           SET status = 'sold',
               invoice_id = $1,
               sold_at = now(),
               warranty_expires_at = CASE
                 WHEN $4::int IS NOT NULL AND $4::int > 0
                 THEN ($5::date + ($4::int * INTERVAL '1 month'))::date
                 ELSE NULL
               END
           WHERE user_id = $2 AND item_id = $3 AND lower(serial_number) = lower($6) AND status = 'in_stock'
           RETURNING id`,
          [invResult.invoice.id, userId, reqLine.itemId, warrantyMonths, issueDate, cleanSn]
        );
        if (upd.rowCount === 0) {
          throw new PosError(`IMEI / Serial "${cleanSn}" is not available in stock.`, 400);
        }
      }
    }

    if (hasVoucherDiscount) {
      const cleanCode = input.voucherCode!.trim().toUpperCase();
      const redeemAmt = Number(input.voucherAmountRupees ?? 0);
      const vRes = await client.query<{
        id: string;
        remaining_balance: string | number;
        is_active: boolean;
      }>(
        `SELECT id, remaining_balance, is_active
         FROM accounting_bookstore_vouchers
         WHERE user_id = $1 AND upper(code) = upper($2)
         FOR UPDATE`,
        [userId, cleanCode]
      );
      const v = vRes.rows[0];
      if (!v || !v.is_active) {
        throw new PosError(`Gift voucher "${cleanCode}" is invalid or inactive.`, 400);
      }
      if (Number(v.remaining_balance) < redeemAmt) {
        throw new PosError(
          `Gift voucher "${cleanCode}" balance is only ₹${Number(v.remaining_balance).toFixed(2)}.`,
          400
        );
      }
      await client.query(
        `UPDATE accounting_bookstore_vouchers
         SET remaining_balance = remaining_balance - $1,
             is_active = (remaining_balance - $1) > 0
         WHERE id = $2`,
        [redeemAmt, v.id]
      );
    }

    if (input.tradeIn && input.tradeIn.deviceName.trim() && input.tradeIn.valueRupees >= 0) {
      await client.query(
        `INSERT INTO accounting_electronics_trade_ins
           (user_id, invoice_id, device_name, serial_or_imei, trade_in_value)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          userId,
          invResult.invoice.id,
          input.tradeIn.deviceName.trim(),
          input.tradeIn.serialOrImei?.trim() || null,
          input.tradeIn.valueRupees,
        ]
      );
    }

    if (input.oldGold && input.oldGold.description.trim() && input.oldGold.valueRupees >= 0) {
      await client.query(
        `INSERT INTO accounting_jewellery_old_gold
           (user_id, invoice_id, description, weight_grams, purity, exchange_value)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          userId,
          invResult.invoice.id,
          input.oldGold.description.trim(),
          input.oldGold.weightGrams,
          input.oldGold.purity?.trim() || null,
          input.oldGold.valueRupees,
        ]
      );
    }

    // 2. Record each applied tender via shared createPaymentInTx
    const createdPayments: Array<{ id: string; method: string; amount_paise: number }> = [];
    for (const p of tenderCheck.data.appliedPayments) {
      const payResult = await createPaymentInTx(client, {
        userId,
        audit,
        data: {
          direction: "received",
          contact_id: contactId,
          invoice_id: invResult.invoice.id,
          amount: fromPaise(p.amountPaise),
          payment_date: issueDate,
          method: p.method,
          reference: p.reference,
          pos_session_id: session.id,
        },
      });
      if ("error" in payResult) {
        throw new PosError(payResult.error, payResult.status);
      }
      createdPayments.push({
        id: payResult.payment.id,
        method: p.method,
        amount_paise: p.amountPaise,
      });
    }

    const invNumber = String(
      (invResult.invoice as unknown as { invoice_number?: string }).invoice_number ?? ""
    );

    // 3. Record staff-pocket change loan if customer's full cash note stayed in drawer
    if (input.staffChangePocket && input.staffChangePocket.amountPaise > 0) {
      const pocketPaise = input.staffChangePocket.amountPaise;
      const staffName =
        input.staffChangePocket.staffName?.trim() ||
        audit?.actorLabel ||
        "Staff";
      let cashAcct = await getAccountBySystemKey(userId, SYSTEM_KEYS.CASH, client);
      let payableAcct = await getAccountBySystemKey(
        userId,
        SYSTEM_KEYS.STAFF_CHANGE_PAYABLE,
        client
      );
      if (!cashAcct || !payableAcct) {
        await ensureDefaultAccounts(userId, client);
        cashAcct = await getAccountBySystemKey(userId, SYSTEM_KEYS.CASH, client);
        payableAcct = await getAccountBySystemKey(
          userId,
          SYSTEM_KEYS.STAFF_CHANGE_PAYABLE,
          client
        );
      }
      if (!cashAcct || !payableAcct) {
        throw new PosError("Cash or Staff Change Payable account is missing.", 500);
      }

      const ledgerEntryId = await postEntry(client, {
        userId,
        entryDate: issueDate,
        narration: `Staff pocket change for ${invNumber} (${staffName})`,
        sourceType: "pos_staff_change",
        voucherType: "receipt",
        sourceId: invResult.invoice.id,
        createdBy: actorId,
        lines: [
          {
            accountId: cashAcct.id,
            debitPaise: pocketPaise,
            creditPaise: 0,
            narration: `Customer cash kept in drawer (${invNumber})`,
          },
          {
            accountId: payableAcct.id,
            debitPaise: 0,
            creditPaise: pocketPaise,
            narration: `Change paid from pocket by ${staffName}`,
          },
        ],
      });

      const scRes = await client.query<{ id: string }>(
        `INSERT INTO accounting_pos_staff_change (
           user_id, pos_session_id, invoice_id, staff_user_id, staff_name,
           amount_paise, status, created_entry_id, notes
         ) VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $8)
         RETURNING id`,
        [
          userId,
          session.id,
          invResult.invoice.id,
          actorId,
          staffName,
          pocketPaise,
          ledgerEntryId,
          `Change for ${invNumber}`,
        ]
      );

      await recordAudit(client, {
        userId,
        actor: audit,
        action: "pos_staff_change.create",
        entityType: "pos_staff_change",
        entityId: scRes.rows[0].id,
        entityLabel: staffName,
        summary: `Staff pocket change ₹${fromPaise(pocketPaise)} by ${staffName} on ${invNumber}`,
        after: {
          staff_name: staffName,
          amount_paise: pocketPaise,
          invoice_id: invResult.invoice.id,
          pos_session_id: session.id,
        },
      });
    }

    await recordAudit(client, {
      userId,
      actor: audit,
      action: "pos_sale.complete",
      entityType: "invoice",
      entityId: invResult.invoice.id,
      entityLabel: invNumber,
      summary: `POS sale ${invNumber} completed (₹${fromPaise(computedPreview.total_paise)})`,
      after: {
        invoice_id: invResult.invoice.id,
        pos_session_id: session.id,
        total_paise: computedPreview.total_paise,
        change_due_paise: tenderCheck.data.changeDuePaise,
        price_overrides: priceOverrides.length > 0 ? priceOverrides : undefined,
      },
    });

    if (priceOverrides.length > 0) {
      await recordAudit(client, {
        userId,
        actor: audit,
        action: "pos_sale.price_override",
        entityType: "invoice",
        entityId: invResult.invoice.id,
        entityLabel: invNumber,
        summary: `MPIN price override on ${invNumber}: ${overrideSummaryNote}`,
        after: {
          invoice_id: invResult.invoice.id,
          pos_session_id: session.id,
          overrides: priceOverrides,
        },
      });
    }

    if (afterWriteHook) {
      await afterWriteHook(client, invResult.invoice.id);
    }

    return {
      idempotentReplay: false,
      invoice: {
        id: invResult.invoice.id,
        invoice_number: invNumber,
        total: Number(invResult.invoice.total),
        total_paise: computedPreview.total_paise,
        subtotal_paise: computedPreview.subtotal_paise,
        tax_total_paise: computedPreview.tax_total_paise,
        amount_paid_paise: tenderCheck.data.totalAppliedPaise,
        status: tenderCheck.data.totalAppliedPaise >= computedPreview.total_paise
          ? "paid"
          : tenderCheck.data.totalAppliedPaise > 0
          ? "partially_paid"
          : "sent",
      },
      payments: createdPayments,
      changeDuePaise: tenderCheck.data.changeDuePaise,
      warnings: invResult.warnings,
    };
  });
}

export async function voidPosSale(params: {
  userId: string;
  actorId: string;
  role: UserRole;
  invoiceId: string;
  reason: string;
  audit: AuditContext | null;
}) {
  const { userId, actorId, role, invoiceId, reason, audit } = params;
  const cleanReason = reason.trim();
  if (!cleanReason) {
    throw new PosError("Void reason is required.", 400);
  }

  return withTransaction(async (client) => {
    const invRes = await client.query<{
      id: string;
      invoice_number: string;
      status: string;
      source: string;
      pos_session_id: string | null;
    }>(
      `SELECT id, invoice_number, status, source, pos_session_id
       FROM accounting_invoices
       WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
       FOR UPDATE`,
      [invoiceId, userId]
    );
    const inv = invRes.rows[0];
    if (!inv || inv.source !== "pos") {
      throw new PosError("POS sale not found.", 404);
    }
    if (inv.status === "cancelled") {
      throw new PosError("This sale is already voided.", 400);
    }

    if (role === "cashier") {
      const sRes = await client.query<{ pos_cashier_can_void: boolean }>(
        `SELECT pos_cashier_can_void FROM accounting_settings WHERE user_id = $1 LIMIT 1`,
        [userId]
      );
      if (!sRes.rows[0]?.pos_cashier_can_void) {
        throw new PosError("Cashiers are not permitted to void sales.", 403);
      }
      if (!inv.pos_session_id) {
        throw new PosError("Cashiers can only void sales from their open session.", 403);
      }
      const sessRes = await client.query<{ opened_by: string | null; status: string }>(
        `SELECT opened_by, status FROM accounting_pos_sessions WHERE id = $1 AND user_id = $2`,
        [inv.pos_session_id, userId]
      );
      const sess = sessRes.rows[0];
      if (!sess || sess.status !== "open" || sess.opened_by !== actorId) {
        throw new PosError("Cashiers can only void their own sales within an open session.", 403);
      }
    }

    // 1. Delete linked payments via shared deletePaymentInTx
    const dedRes = await client.query<{ batch_id: string; qty: string | number }>(
      `SELECT batch_id, qty FROM accounting_item_batch_deductions WHERE invoice_id = $1 AND user_id = $2`,
      [invoiceId, userId]
    );
    for (const dRow of dedRes.rows) {
      await client.query(
        `UPDATE accounting_item_batches
         SET qty_remaining = qty_remaining + $1, updated_at = now()
         WHERE id = $2 AND user_id = $3`,
        [Number(dRow.qty), dRow.batch_id, userId]
      );
    }
    if (dedRes.rows.length > 0) {
      await client.query(
        `DELETE FROM accounting_item_batch_deductions WHERE invoice_id = $1 AND user_id = $2`,
        [invoiceId, userId]
      );
    }
    await client.query(
      `UPDATE accounting_item_serials
       SET status = 'in_stock', invoice_id = NULL, sold_at = NULL, warranty_expires_at = NULL
       WHERE invoice_id = $1 AND user_id = $2`,
      [invoiceId, userId]
    );
    const paysRes = await client.query<{ id: string }>(
      `SELECT id FROM accounting_payments
       WHERE invoice_id = $1 AND user_id = $2 AND deleted_at IS NULL
       ORDER BY created_at ASC`,
      [invoiceId, userId]
    );
    for (const p of paysRes.rows) {
      await deletePaymentInTx(client, { userId, paymentId: p.id, audit });
    }

    // 2. Cancel invoice via shared cancelInvoiceInTx
    const cancelled = await cancelInvoiceInTx(client, { userId, invoiceId, audit });
    if ("error" in cancelled) {
      throw new PosError(cancelled.error, cancelled.status);
    }

    await recordAudit(client, {
      userId,
      actor: audit,
      action: "pos_sale.void",
      entityType: "invoice",
      entityId: invoiceId,
      entityLabel: inv.invoice_number,
      summary: `Voided POS sale ${inv.invoice_number}: ${cleanReason}`,
      before: { status: inv.status },
      after: { status: "cancelled", reason: cleanReason },
    });

    return { invoice: cancelled.invoice };
  });
}

export async function lookupPosItems(
  userId: string,
  opts: { q?: string; barcode?: string; page?: number } = {}
): Promise<PosItemSummary[]> {
  const barcode = (opts.barcode || "").trim();
  const q = (opts.q || "").trim();
  const page = Math.max(1, opts.page ?? 1);
  const limit = 50;
  const offset = (page - 1) * limit;

  const conds: string[] = [
    `user_id = $1`,
    `deleted_at IS NULL`,
    `is_active = true`,
    `COALESCE(is_variant_parent, false) = false`,
  ];
  const params: unknown[] = [userId];
  let idx = 2;

  if (barcode) {
    conds.push(`(barcode = $${idx} OR lower(sku) = lower($${idx}) OR lower(COALESCE(isbn_code, '')) = lower($${idx}))`);
    params.push(barcode);
    idx++;
  } else if (q) {
    conds.push(
      `(name ILIKE $${idx} OR barcode = $${idx + 1} OR COALESCE(sku, '') ILIKE $${idx} OR COALESCE(isbn_code, '') ILIKE $${idx} OR COALESCE(book_author, '') ILIKE $${idx} OR COALESCE(drug_composition, '') ILIKE $${idx})`
    );
    params.push(`%${q}%`, q);
    idx += 2;
  }

  // Strictly select ONLY billing-safe columns (never purchase_price, opening_unit_cost, average_cost, last_purchase_price)
  const orderClause = q
    ? `ORDER BY (barcode = $${idx - 1} OR lower(COALESCE(sku, '')) = lower($${idx - 1})) DESC, name ASC`
    : `ORDER BY name ASC`;

  const res = await query<{
    id: string;
    name: string;
    unit: string;
    sale_price: string | number;
    gst_rate: string | number;
    barcode: string | null;
    sku: string | null;
    bin_location: string | null;
    track_stock: boolean;
    stock_qty: string | number;
    image_url: string | null;
    mrp: string | number | null;
    apparel_brand: string | null;
    apparel_season: string | null;
    is_loose_item: boolean;
    pack_unit: string | null;
    pack_size: string | number | null;
    nearest_expiry_date: string | null;
    requires_serial: boolean;
    warranty_months: number | null;
    coverage_sqft_per_unit: string | number | null;
    jewellery_purity: string | null;
    net_weight_grams: string | number | null;
    making_charge_per_gram: string | number | null;
    huid_code: string | null;
    isbn_code: string | null;
    book_author: string | null;
    book_publisher: string | null;
    is_schedule_h: boolean;
    drug_composition: string | null;
    wholesale_price: string | number | null;
  }>(
    `SELECT id, name, unit, sale_price, wholesale_price, gst_rate, barcode, sku, bin_location, track_stock, stock_qty, image_url, mrp, apparel_brand, apparel_season, is_loose_item, pack_unit, pack_size, requires_serial, warranty_months, coverage_sqft_per_unit, jewellery_purity, net_weight_grams, making_charge_per_gram, huid_code, isbn_code, book_author, book_publisher, is_schedule_h, drug_composition,
            (SELECT MIN(b.expiry_date)::text
             FROM accounting_item_batches b
             WHERE b.user_id = accounting_items.user_id
               AND b.item_id = accounting_items.id
               AND b.qty_remaining > 0
               AND b.expiry_date IS NOT NULL) AS nearest_expiry_date
     FROM accounting_items
     WHERE ${conds.join(" AND ")}
     ${orderClause}
     LIMIT ${limit} OFFSET ${offset}`,
    params
  );

  return res.rows.map((r) => {
    const salePricePaise = toPaise(r.sale_price);
    const stockQty = Number(r.stock_qty ?? 0);
    return {
      id: r.id,
      name: r.name,
      unit: r.unit || "pcs",
      sale_price_paise: salePricePaise,
      sale_price_formatted: fromPaise(salePricePaise),
      barcode: r.barcode ?? null,
      sku: r.sku ?? null,
      bin_location: r.bin_location ?? null,
      in_stock: r.track_stock ? stockQty > 0 : true,
      track_stock: Boolean(r.track_stock),
      stock_qty: stockQty,
      gst_rate: Number(r.gst_rate ?? 0),
      image_url: r.image_url ?? null,
      mrp_paise: r.mrp !== null && r.mrp !== undefined ? toPaise(r.mrp) : null,
      apparel_brand: r.apparel_brand ?? null,
      apparel_season: r.apparel_season ?? null,
      is_loose_item: Boolean(r.is_loose_item ?? false),
      pack_unit: r.pack_unit ?? null,
      pack_size: r.pack_size !== null && r.pack_size !== undefined ? Number(r.pack_size) : null,
      nearest_expiry_date: r.nearest_expiry_date ?? null,
      requires_serial: Boolean(r.requires_serial ?? false),
      warranty_months: r.warranty_months !== null && r.warranty_months !== undefined ? Number(r.warranty_months) : null,
      coverage_sqft_per_unit:
        r.coverage_sqft_per_unit !== null && r.coverage_sqft_per_unit !== undefined
          ? Number(r.coverage_sqft_per_unit)
          : null,
      jewellery_purity: r.jewellery_purity ?? null,
      net_weight_grams:
        r.net_weight_grams !== null && r.net_weight_grams !== undefined
          ? Number(r.net_weight_grams)
          : null,
      making_charge_per_gram:
        r.making_charge_per_gram !== null && r.making_charge_per_gram !== undefined
          ? Number(r.making_charge_per_gram)
          : null,
      huid_code: r.huid_code ?? null,
      isbn_code: r.isbn_code ?? null,
      book_author: r.book_author ?? null,
      book_publisher: r.book_publisher ?? null,
      is_schedule_h: Boolean(r.is_schedule_h ?? false),
      drug_composition: r.drug_composition ?? null,
      wholesale_price_paise:
        r.wholesale_price !== null && r.wholesale_price !== undefined
          ? toPaise(r.wholesale_price)
          : null,
    };
  });
}

export async function listPosSalesPaginated(params: {
  userId: string;
  actorId: string;
  role: UserRole;
  sessionId?: string | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
}) {
  const { userId, actorId, role, sessionId, q } = params;
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(params.pageSize ?? 20)));
  const offset = (page - 1) * pageSize;

  const conds: string[] = [`i.user_id = $1`, `i.source = 'pos'`, `i.deleted_at IS NULL`];
  const qParams: unknown[] = [userId];
  let idx = 2;

  if (role === "cashier") {
    const current = await getCurrentPosSession(userId, actorId);
    if (!current) {
      return { sales: [], total: 0, page, pageSize, totalPages: 1 };
    }
    conds.push(`i.pos_session_id = $${idx}`);
    qParams.push(current.id);
    idx++;
  } else if (sessionId) {
    conds.push(`i.pos_session_id = $${idx}`);
    qParams.push(sessionId);
    idx++;
  }

  const trimmedQ = q?.trim();
  if (trimmedQ) {
    conds.push(`(i.invoice_number ILIKE $${idx} OR c.name ILIKE $${idx})`);
    qParams.push(`%${trimmedQ}%`);
    idx++;
  }

  const where = conds.join(" AND ");
  const [countRes, rowsRes] = await Promise.all([
    query<{ total: number }>(
      `SELECT count(*)::int AS total
       FROM accounting_invoices i
       JOIN accounting_contacts c ON c.id = i.contact_id
       WHERE ${where}`,
      qParams
    ),
    query<Record<string, unknown>>(
      `SELECT i.id, i.invoice_number, i.status, i.issue_date::text AS issue_date,
              i.subtotal, i.discount, i.discount_type, i.tax_total, i.total, i.amount_paid,
              i.pos_session_id, i.created_at,
              c.name AS customer_name, c.is_walk_in
       FROM accounting_invoices i
       JOIN accounting_contacts c ON c.id = i.contact_id
       WHERE ${where}
       ORDER BY i.created_at DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...qParams, pageSize, offset]
    ),
  ]);

  const total = countRes.rows[0]?.total ?? 0;
  return {
    sales: rowsRes.rows,
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function listPosSales(params: {
  userId: string;
  actorId: string;
  role: UserRole;
  sessionId?: string | null;
}) {
  const res = await listPosSalesPaginated({
    ...params,
    page: 1,
    pageSize: 50,
  });
  return res.sales;
}

export async function listPosSessionsPaginated(params: {
  userId: string;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, Math.floor(params.page ?? 1));
  const pageSize = Math.min(50, Math.max(1, Math.floor(params.pageSize ?? 15)));
  const offset = (page - 1) * pageSize;

  const [countRes, rowsRes] = await Promise.all([
    query<{ total: number }>(
      `SELECT count(*)::int AS total FROM accounting_pos_sessions WHERE user_id = $1`,
      [params.userId]
    ),
    query<{
      id: string;
      status: "open" | "closed";
      opened_at: string;
      closed_at: string | null;
      opening_cash_paise: string;
      counted_cash_paise: string | null;
      expected_cash_paise: string | null;
      difference_paise: string | null;
      opened_by_name: string | null;
      sales_count: number;
      total_sales_paise: string;
    }>(
      `SELECT s.id,
              s.status,
              s.opened_at,
              s.closed_at,
              s.opening_cash_paise::text AS opening_cash_paise,
              s.counted_cash_paise::text AS counted_cash_paise,
              s.expected_cash_paise::text AS expected_cash_paise,
              s.difference_paise::text AS difference_paise,
              COALESCE(u.name, u.email, 'Staff') AS opened_by_name,
              COUNT(i.id) FILTER (WHERE i.status != 'cancelled')::int AS sales_count,
              COALESCE(SUM(ROUND(i.total * 100)) FILTER (WHERE i.status != 'cancelled'), 0)::bigint::text AS total_sales_paise
       FROM accounting_pos_sessions s
       LEFT JOIN auth_users u ON u.id = s.opened_by
       LEFT JOIN accounting_invoices i
         ON i.pos_session_id = s.id
        AND i.user_id = s.user_id
        AND i.source = 'pos'
        AND i.deleted_at IS NULL
       WHERE s.user_id = $1
       GROUP BY s.id, u.name, u.email
       ORDER BY s.opened_at DESC
       LIMIT $2 OFFSET $3`,
      [params.userId, pageSize, offset]
    ),
  ]);

  const total = countRes.rows[0]?.total ?? 0;
  return {
    sessions: rowsRes.rows.map((r) => ({
      id: r.id,
      status: r.status,
      opened_at: r.opened_at,
      closed_at: r.closed_at,
      opening_cash_paise: Number(r.opening_cash_paise),
      counted_cash_paise: r.counted_cash_paise === null ? null : Number(r.counted_cash_paise),
      expected_cash_paise: r.expected_cash_paise === null ? null : Number(r.expected_cash_paise),
      difference_paise: r.difference_paise === null ? null : Number(r.difference_paise),
      opened_by_name: r.opened_by_name || "Staff",
      sales_count: r.sales_count,
      total_sales_paise: Number(r.total_sales_paise),
    })),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getPosSaleReceipt(params: {
  userId: string;
  actorId: string;
  role: UserRole;
  invoiceId: string;
}) {
  const { userId, actorId, role, invoiceId } = params;
  const invRes = await query<Record<string, unknown>>(
    `SELECT i.id, i.invoice_number, i.status, i.issue_date::text AS issue_date,
            i.subtotal, i.discount, i.discount_type, i.tax_total, i.total, i.amount_paid,
            i.pos_session_id, i.created_at, i.notes,
            c.id AS customer_id, c.name AS customer_name, c.phone AS customer_phone, c.is_walk_in,
            s.opened_by AS session_opened_by
     FROM accounting_invoices i
     JOIN accounting_contacts c ON c.id = i.contact_id
     LEFT JOIN accounting_pos_sessions s ON s.id = i.pos_session_id
     WHERE i.id = $1 AND i.user_id = $2 AND i.source = 'pos' AND i.deleted_at IS NULL
     LIMIT 1`,
    [invoiceId, userId]
  );
  const inv = invRes.rows[0];
  if (!inv) return null;

  if (role === "cashier" && inv.session_opened_by !== actorId) {
    throw new PosError("Cashiers can only view receipts from their own session.", 403);
  }

  const [linesRes, paysRes, settingsRes] = await Promise.all([
    query<Record<string, unknown>>(
      `SELECT id, item_id, description, quantity, unit_price, gst_rate,
              taxable_value, cgst_amount, sgst_amount, igst_amount, tax_amount, line_total
       FROM accounting_invoice_items
       WHERE invoice_id = $1 AND deleted_at IS NULL
       ORDER BY created_at ASC`,
      [invoiceId]
    ),
    query<Record<string, unknown>>(
      `SELECT id, method, amount, reference, payment_date::text AS payment_date
       FROM accounting_payments
       WHERE invoice_id = $1 AND user_id = $2 AND deleted_at IS NULL
       ORDER BY created_at ASC`,
      [invoiceId, userId]
    ),
    query<{ business_name: string | null; business_gstin: string | null }>(
      `SELECT business_name, business_gstin FROM accounting_settings WHERE user_id = $1 LIMIT 1`,
      [userId]
    ),
  ]);

  return {
    businessName: settingsRes.rows[0]?.business_name ?? "Store",
    businessGstin: settingsRes.rows[0]?.business_gstin ?? null,
    invoice: inv,
    lines: linesRes.rows,
    payments: paysRes.rows,
  };
}

export async function listPosHolds(userId: string) {
  // Clean expired holds lazily (> 24h)
  await query(
    `DELETE FROM accounting_pos_held_bills
     WHERE user_id = $1 AND created_at < now() - ($2 || ' hours')::interval`,
    [userId, String(POS_HOLD_TTL_HOURS)]
  );

  const res = await query<Record<string, unknown>>(
    `SELECT h.id, h.label, h.cart, h.customer_contact_id, h.pos_session_id, h.created_at,
            c.name AS customer_name
     FROM accounting_pos_held_bills h
     LEFT JOIN accounting_contacts c ON c.id = h.customer_contact_id
     WHERE h.user_id = $1
     ORDER BY h.created_at DESC`,
    [userId]
  );
  return res.rows;
}

export async function createPosHold(params: {
  userId: string;
  actorId: string;
  sessionId?: string | null;
  label: string;
  cart: Array<{ itemId: string; quantity: number; unitPricePaise?: number | null }>;
  customerContactId?: string | null;
  audit: AuditContext | null;
}) {
  const { userId, actorId, sessionId = null, label, cart, customerContactId = null, audit } = params;
  if (!Array.isArray(cart) || cart.length === 0 || cart.length > POS_HOLD_MAX_LINES) {
    throw new PosError(`Held cart must have 1 to ${POS_HOLD_MAX_LINES} lines.`, 400);
  }

  return withTransaction(async (client) => {
    const ins = await client.query<Record<string, unknown>>(
      `INSERT INTO accounting_pos_held_bills (
         user_id, created_by, pos_session_id, label, cart, customer_contact_id
       )
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       RETURNING *`,
      [userId, actorId, sessionId, label.trim() || "Held bill", JSON.stringify(cart), customerContactId]
    );
    const hold = ins.rows[0];

    await recordAudit(client, {
      userId,
      actor: audit,
      action: "pos_hold.create",
      entityType: "pos_hold",
      entityId: String(hold.id),
      entityLabel: String(hold.label),
      summary: `Held POS bill "${String(hold.label)}" (${cart.length} lines)`,
      after: { label: hold.label, line_count: cart.length },
    });

    return hold;
  });
}

export async function deletePosHold(params: {
  userId: string;
  holdId: string;
  audit: AuditContext | null;
}) {
  const { userId, holdId, audit } = params;
  return withTransaction(async (client) => {
    const del = await client.query<{ id: string; label: string }>(
      `DELETE FROM accounting_pos_held_bills
       WHERE id = $1 AND user_id = $2
       RETURNING id, label`,
      [holdId, userId]
    );
    const row = del.rows[0];
    if (!row) return false;

    await recordAudit(client, {
      userId,
      actor: audit,
      action: "pos_hold.delete",
      entityType: "pos_hold",
      entityId: holdId,
      entityLabel: row.label,
      summary: `Removed held POS bill "${row.label}"`,
    });

    return true;
  });
}

export async function listStaffChanges(
  userId: string,
  opts: { status?: "pending" | "settled" | "all" } = {}
) {
  const status = opts.status ?? "pending";
  const conds = [`sc.user_id = $1`, `sc.status <> 'cancelled'`];
  const params: unknown[] = [userId];
  if (status !== "all") {
    params.push(status);
    conds.push(`sc.status = $${params.length}`);
  }
  const res = await query<{
    id: string;
    pos_session_id: string;
    invoice_id: string | null;
    invoice_number: string | null;
    staff_name: string;
    amount_paise: string | number;
    status: string;
    settled_at: string | null;
    settled_method: string | null;
    notes: string | null;
    created_at: string;
  }>(
    `SELECT sc.id, sc.pos_session_id, sc.invoice_id, i.invoice_number,
            sc.staff_name, sc.amount_paise, sc.status, sc.settled_at,
            sc.settled_method, sc.notes, sc.created_at
     FROM accounting_pos_staff_change sc
     LEFT JOIN accounting_invoices i ON i.id = sc.invoice_id
     WHERE ${conds.join(" AND ")}
     ORDER BY sc.status ASC, sc.created_at DESC
     LIMIT 100`,
    params
  );

  return res.rows.map((r) => ({
    ...r,
    amount_paise: Number(r.amount_paise),
    amount_formatted: fromPaise(Number(r.amount_paise)),
  }));
}

export async function settleStaffChange(params: {
  userId: string;
  actorId: string;
  staffChangeId: string;
  method: "cash" | "bank" | "upi";
  sessionId?: string | null;
  audit: AuditContext | null;
}) {
  const { userId, actorId, staffChangeId, method, sessionId, audit } = params;

  return withTransaction(async (client) => {
    const scRes = await client.query<{
      id: string;
      staff_name: string;
      amount_paise: string | number;
      status: string;
      notes: string | null;
    }>(
      `SELECT id, staff_name, amount_paise, status, notes
       FROM accounting_pos_staff_change
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [staffChangeId, userId]
    );
    const sc = scRes.rows[0];
    if (!sc) throw new PosError("Staff change record not found.", 404);
    if (sc.status !== "pending") {
      throw new PosError("This staff change reimbursement is already settled.", 409);
    }

    const amountPaise = Number(sc.amount_paise);

    // If paying back from the cash drawer, attach to an open POS session so expected cash drops accurately
    let settledSessionId: string | null = null;
    if (method === "cash") {
      const openSessRes = sessionId
        ? await client.query<{ id: string }>(
            `SELECT id FROM accounting_pos_sessions
             WHERE id = $1 AND user_id = $2 AND status = 'open'
             LIMIT 1`,
            [sessionId, userId]
          )
        : await client.query<{ id: string }>(
            `SELECT id FROM accounting_pos_sessions
             WHERE user_id = $1 AND status = 'open'
             ORDER BY opened_at DESC
             LIMIT 1`,
            [userId]
          );
      settledSessionId = openSessRes.rows[0]?.id ?? null;
    }

    const settingsRes = await client.query<{ timezone: string | null }>(
      `SELECT timezone FROM accounting_settings WHERE user_id = $1 LIMIT 1`,
      [userId]
    );
    const entryDate = todayInTimezone(settingsRes.rows[0]?.timezone || "Asia/Kolkata");

    const creditKey =
      method === "cash"
        ? SYSTEM_KEYS.CASH
        : method === "upi"
          ? SYSTEM_KEYS.UPI
          : SYSTEM_KEYS.BANK;

    let payableAcct = await getAccountBySystemKey(
      userId,
      SYSTEM_KEYS.STAFF_CHANGE_PAYABLE,
      client
    );
    let payFromAcct = await getAccountBySystemKey(userId, creditKey, client);
    if (!payableAcct || !payFromAcct) {
      await ensureDefaultAccounts(userId, client);
      payableAcct = await getAccountBySystemKey(
        userId,
        SYSTEM_KEYS.STAFF_CHANGE_PAYABLE,
        client
      );
      payFromAcct = await getAccountBySystemKey(userId, creditKey, client);
    }
    if (!payableAcct || !payFromAcct) {
      throw new PosError("Required ledger account is missing.", 500);
    }

    const entryId = await postEntry(client, {
      userId,
      entryDate,
      narration: `Reimbursed staff change to ${sc.staff_name} via ${method}`,
      sourceType: "pos_staff_change",
      voucherType: "payment",
      sourceId: sc.id,
      createdBy: actorId,
      lines: [
        {
          accountId: payableAcct.id,
          debitPaise: amountPaise,
          creditPaise: 0,
          narration: `Settled staff pocket change (${sc.staff_name})`,
        },
        {
          accountId: payFromAcct.id,
          debitPaise: 0,
          creditPaise: amountPaise,
          narration: `Paid back via ${method}`,
        },
      ],
    });

    await client.query(
      `UPDATE accounting_pos_staff_change
       SET status = 'settled',
           settled_at = now(),
           settled_by = $3,
           settled_method = $4,
           settled_session_id = $5,
           settled_entry_id = $6
       WHERE id = $1 AND user_id = $2`,
      [sc.id, userId, actorId, method, settledSessionId, entryId]
    );

    await recordAudit(client, {
      userId,
      actor: audit,
      action: "pos_staff_change.settle",
      entityType: "pos_staff_change",
      entityId: sc.id,
      entityLabel: sc.staff_name,
      summary: `Reimbursed ₹${fromPaise(amountPaise)} to ${sc.staff_name} via ${method}`,
      after: {
        status: "settled",
        settled_method: method,
        settled_session_id: settledSessionId,
        amount_paise: amountPaise,
      },
    });

    return {
      id: sc.id,
      status: "settled",
      settled_method: method,
      settled_session_id: settledSessionId,
      amount_paise: amountPaise,
      amount_formatted: fromPaise(amountPaise),
    };
  });
}

export type { PosPaymentMethod };
