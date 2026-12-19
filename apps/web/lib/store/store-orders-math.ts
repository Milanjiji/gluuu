import crypto from "node:crypto";
import { mulPaise, sumPaise, toPaise } from "@/lib/accounting/money";
import { normalizeWhatsAppNumber } from "@/lib/accounting/reminders-math";

export const STORE_ORDER_MAX_LINES = 30;
export const STORE_ORDER_MAX_QTY_WHOLE = 99;
export const STORE_ORDER_MAX_QTY_FRACTIONAL = 999;
export const STORE_ORDER_MAX_TOTAL_PAISE = 100_000_000; // ₹10,00,000.00
export const STORE_ORDER_IP_LIMIT = 5;
export const STORE_ORDER_IP_WINDOW_SECONDS = 600; // 10 minutes
export const STORE_ORDER_PHONE_LIMIT = 3;
export const STORE_ORDER_PHONE_WINDOW_SECONDS = 3600; // 1 hour
export const STORE_ORDER_MAX_BODY_BYTES = 32 * 1024;

export const FRACTIONAL_UNITS = new Set([
  "kg",
  "kgs",
  "g",
  "gm",
  "gms",
  "gram",
  "grams",
  "l",
  "ltr",
  "ltrs",
  "litre",
  "litres",
  "ml",
  "m",
  "mtr",
  "mtrs",
  "meter",
  "meters",
  "cm",
  "ft",
  "sqft",
  "sqm",
  "hr",
  "hrs",
  "hour",
  "hours",
]);

export function isFractionalUnit(unit: string | null | undefined): boolean {
  const normalized = (unit || "").trim().toLowerCase();
  return FRACTIONAL_UNITS.has(normalized);
}

export function validateOrderQuantity(
  rawQty: number | string,
  unit: string | null | undefined
): { ok: true; quantity: number } | { ok: false; error: string } {
  const num = typeof rawQty === "number" ? rawQty : Number(rawQty);
  if (!Number.isFinite(num) || num <= 0) {
    return { ok: false, error: "Quantity must be greater than zero" };
  }
  const fractional = isFractionalUnit(unit);
  if (!fractional) {
    if (!Number.isInteger(num)) {
      return { ok: false, error: `Quantity must be a whole number for unit "${unit || "pcs"}"` };
    }
    if (num < 1 || num > STORE_ORDER_MAX_QTY_WHOLE) {
      return {
        ok: false,
        error: `Quantity must be between 1 and ${STORE_ORDER_MAX_QTY_WHOLE}`,
      };
    }
    return { ok: true, quantity: num };
  }

  // Up to 3 decimal places for fractional units
  const milli = Math.round(num * 1000);
  if (Math.abs(num * 1000 - milli) > 1e-6 || milli <= 0) {
    return { ok: false, error: "Quantity may have at most 3 decimal places" };
  }
  if (num > STORE_ORDER_MAX_QTY_FRACTIONAL) {
    return {
      ok: false,
      error: `Quantity cannot exceed ${STORE_ORDER_MAX_QTY_FRACTIONAL}`,
    };
  }
  return { ok: true, quantity: milli / 1000 };
}

export function normalizeStoreCustomerPhone(
  raw: string | null | undefined
): { ok: true; digits: string; e164: string } | { ok: false; error: string } {
  const res = normalizeWhatsAppNumber(raw);
  if (!res.ok) return res;
  return { ok: true, digits: res.digits, e164: res.e164 };
}

export function phonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizeStoreCustomerPhone(a);
  const nb = normalizeStoreCustomerPhone(b);
  if (na.ok && nb.ok) {
    return na.digits === nb.digits;
  }
  const da = (a || "").replace(/\D/g, "");
  const db = (b || "").replace(/\D/g, "");
  return da.length >= 10 && db.length >= 10 && da.slice(-10) === db.slice(-10);
}

const UPI_ID_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;

export function isValidUpiId(raw: string | null | undefined): boolean {
  const trimmed = (raw || "").trim();
  if (!trimmed) return false;
  return UPI_ID_RE.test(trimmed);
}

export function isHoneypotTriggered(val: unknown): boolean {
  return typeof val === "string" && val.trim().length > 0;
}

export function generatePublicOrderToken(): string {
  return crypto.randomBytes(24).toString("base64url"); // 32 chars (>= 24)
}

export interface OrderLineMathInput {
  itemId: string;
  name: string;
  unit: string;
  salePrice: number | string;
  quantity: number | string;
}

export interface ComputedOrderLine {
  itemId: string;
  nameSnapshot: string;
  unitPricePaise: number;
  quantity: number;
  lineTotalPaise: number;
}

export interface ComputedOrderTotals {
  lines: ComputedOrderLine[];
  subtotalPaise: number;
  totalPaise: number;
}

export function computeStoreOrderTotals(
  inputs: OrderLineMathInput[],
  opts?: { minOrderPaise?: number }
): { ok: true; data: ComputedOrderTotals } | { ok: false; error: string } {
  if (!Array.isArray(inputs) || inputs.length === 0) {
    return { ok: false, error: "Order must contain at least one item" };
  }
  if (inputs.length > STORE_ORDER_MAX_LINES) {
    return { ok: false, error: `Order cannot exceed ${STORE_ORDER_MAX_LINES} lines` };
  }

  const lines: ComputedOrderLine[] = [];
  for (const row of inputs) {
    const qtyChk = validateOrderQuantity(row.quantity, row.unit);
    if (!qtyChk.ok) return qtyChk;

    let unitPricePaise: number;
    try {
      unitPricePaise = toPaise(row.salePrice);
    } catch {
      return { ok: false, error: `Invalid price for "${row.name}"` };
    }
    if (unitPricePaise < 0) {
      return { ok: false, error: `Price cannot be negative for "${row.name}"` };
    }

    const lineTotalPaise = mulPaise(unitPricePaise, qtyChk.quantity, 3);
    lines.push({
      itemId: row.itemId,
      nameSnapshot: row.name,
      unitPricePaise,
      quantity: qtyChk.quantity,
      lineTotalPaise,
    });
  }

  const subtotalPaise = sumPaise(lines.map((l) => l.lineTotalPaise));
  const totalPaise = subtotalPaise;

  if (totalPaise > STORE_ORDER_MAX_TOTAL_PAISE) {
    return { ok: false, error: "Order total exceeds maximum allowed amount of ₹10,00,000.00" };
  }

  const minOrderPaise = opts?.minOrderPaise ?? 0;
  if (minOrderPaise > 0 && totalPaise < minOrderPaise) {
    return { ok: false, error: "Order total is below the minimum order amount" };
  }

  return {
    ok: true,
    data: {
      lines,
      subtotalPaise,
      totalPaise,
    },
  };
}

export const STORE_ORDER_STATUS_LABELS: Record<string, string> = {
  new: "Received — waiting for store confirmation",
  confirmed: "Confirmed — being prepared",
  invoiced: "Invoiced — order processed",
  rejected: "Declined by store",
  cancelled: "Cancelled",
};
