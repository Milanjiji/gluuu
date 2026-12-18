import { toPaise } from "@/lib/accounting/money";

export function toMilliQty(value: string | number): number {
  const s = typeof value === "number" ? String(value) : value.trim();
  if (!s) return 0;
  const neg = s.startsWith("-");
  const unsigned = neg ? s.slice(1) : s;
  const parts = unsigned.split(".");
  if (parts.length > 2) throw new Error(`Invalid quantity: ${value}`);
  const whole = Number(parts[0] || "0");
  const fracRaw = (parts[1] || "").padEnd(4, "0");
  const frac3 = Number(fracRaw.slice(0, 3));
  const roundUp = Number(fracRaw[3] || "0") >= 5 ? 1 : 0;
  const milli = whole * 1000 + frac3 + roundUp;
  return neg ? -milli : milli;
}

export type OrderStatus = "draft" | "confirmed" | "closed" | "cancelled";
export type OrderFulfilment = "not_invoiced" | "partially_invoiced" | "fully_invoiced";

const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ["confirmed", "cancelled"],
  confirmed: ["draft", "closed", "cancelled"],
  closed: ["confirmed"],
  cancelled: ["draft"],
};

export function canTransitionOrderStatus(
  from: OrderStatus,
  to: OrderStatus
): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export function deriveOrderFulfilment(
  orderedTotalMilli: number,
  invoicedTotalMilli: number
): OrderFulfilment {
  if (orderedTotalMilli <= 0 || invoicedTotalMilli <= 0) {
    return "not_invoiced";
  }
  if (invoicedTotalMilli >= orderedTotalMilli) {
    return "fully_invoiced";
  }
  return "partially_invoiced";
}

export function computeRemainingMilli(
  orderedQty: number | string,
  invoicedQty: number | string
): number {
  return Math.max(0, toMilliQty(orderedQty) - toMilliQty(invoicedQty));
}

export function formatMilliQty(milli: number): string {
  const neg = milli < 0 ? "-" : "";
  const abs = Math.abs(Math.trunc(milli));
  const whole = Math.floor(abs / 1000);
  const frac = String(abs % 1000).padStart(3, "0");
  return `${neg}${whole}.${frac}`;
}

export function milliToNumber(milli: number): number {
  return Number(formatMilliQty(milli));
}

/** Integer half-up division: round(numerator / denominator) */
function divHalfUp(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.floor((numerator * 2 + denominator) / (2 * denominator));
}

/**
 * Computes the flat discount (in paise) for a partial or full conversion of an order.
 * Guarantees that across any sequence of partial conversions summing to 100% of the
 * order quantities, the sum of converted discounts equals `orderDiscountPaise` exactly.
 */
export function computePartialConversionDiscountPaise(params: {
  orderDiscountPaise: number;
  alreadyConvertedDiscountPaise: number;
  orderSubtotalPaise: number;
  alreadyConvertedSubtotalPaise: number;
  convertedGrossPaise: number;
  isFinalConversion: boolean;
}): number {
  const remainingDiscount = Math.max(
    0,
    params.orderDiscountPaise - params.alreadyConvertedDiscountPaise
  );
  if (remainingDiscount === 0 || params.convertedGrossPaise <= 0) {
    return 0;
  }
  if (params.isFinalConversion) {
    return remainingDiscount;
  }
  const remainingSubtotal = Math.max(
    1,
    params.orderSubtotalPaise - params.alreadyConvertedSubtotalPaise
  );
  const proportional = divHalfUp(
    remainingDiscount * params.convertedGrossPaise,
    remainingSubtotal
  );
  return Math.min(remainingDiscount, Math.max(0, proportional));
}

export function computeLineGrossPaise(
  qty: number | string,
  unitPrice: number | string
): number {
  const milli = toMilliQty(qty);
  const unitPaise = toPaise(unitPrice);
  return Math.floor((milli * unitPaise + 500) / 1000);
}

export function validateConfirmedOrderEdit(params: {
  existingLines: Array<{
    id: string;
    description: string;
    invoicedMilli: number;
  }>;
  nextLines: Array<{
    id?: string | null;
    quantity: number | string;
  }>;
  contactChanged: boolean;
  anyInvoiced: boolean;
}): { ok: true } | { ok: false; error: string } {
  if (params.anyInvoiced && params.contactChanged) {
    return {
      ok: false,
      error: "Cannot change the customer/vendor once invoices or bills exist for this order.",
    };
  }

  const nextById = new Map<string, number>();
  for (const nl of params.nextLines) {
    if (nl.id) {
      nextById.set(nl.id, toMilliQty(nl.quantity));
    }
  }

  for (const ex of params.existingLines) {
    if (ex.invoicedMilli > 0) {
      const nextQtyMilli = nextById.get(ex.id);
      if (nextQtyMilli === undefined) {
        return {
          ok: false,
          error: `Line "${ex.description}" already has linked invoices/bills and cannot be deleted.`,
        };
      }
      if (nextQtyMilli < ex.invoicedMilli) {
        return {
          ok: false,
          error: `Line "${ex.description}" quantity cannot be reduced below already invoiced/billed quantity (${formatMilliQty(ex.invoicedMilli)}).`,
        };
      }
    }
  }

  return { ok: true };
}
