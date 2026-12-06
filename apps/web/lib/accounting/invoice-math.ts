import {
  fromPaise,
  fromPaiseNumber,
  mulPaise,
  percentOfPaise,
  sumPaise,
  toPaise,
} from "./money";

export interface InvoiceMathLineInput {
  item_id?: string | null;
  description: string;
  quantity: number | string;
  unit_price: number | string;
  gst_rate: number | string;
  hsn_code?: string | null;
}

export interface ComputedInvoiceLinePaise {
  item_id: string | null;
  description: string;
  hsn_code: string | null;
  quantity: number;
  unit_price_paise: number;
  gst_rate: number;
  gross_paise: number;
  discount_paise: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  tax_paise: number;
  total_paise: number;
  unit_price: string;
  line_total: string;
  taxable_value: string;
  cgst_amount: string;
  sgst_amount: string;
  igst_amount: string;
  tax_amount: string;
}

export interface ComputedInvoicePaise {
  items: ComputedInvoiceLinePaise[];
  subtotal_paise: number;
  discount_input_paise: number;
  discount_paise: number;
  taxable_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  tax_total_paise: number;
  total_paise: number;
  subtotal: string;
  discount: string;
  discount_amount: string;
  taxable_total: string;
  cgst_total: string;
  sgst_total: string;
  igst_total: string;
  tax_total: string;
  total: string;
}

/**
 * Spread `discountPaise` across lines in proportion to `lineGrossPaise`
 * using the largest remainder method so sum(shares) === discountPaise.
 */
function spreadDiscountLargestRemainder(
  lineGrossPaise: number[],
  subtotalPaise: number,
  discountPaise: number
): number[] {
  if (discountPaise <= 0 || subtotalPaise <= 0 || lineGrossPaise.length === 0) {
    return lineGrossPaise.map(() => 0);
  }

  const bigSub = BigInt(subtotalPaise);
  const bigDisc = BigInt(discountPaise);

  const shares: number[] = [];
  const remainders: Array<{ index: number; rem: bigint }> = [];

  for (let i = 0; i < lineGrossPaise.length; i++) {
    const prod = bigDisc * BigInt(lineGrossPaise[i]);
    const base = Number(prod / bigSub);
    const rem = prod % bigSub;
    shares.push(base);
    remainders.push({ index: i, rem });
  }

  const allocated = sumPaise(shares);
  let leftover = discountPaise - allocated;

  remainders.sort((a, b) => {
    if (a.rem > b.rem) return -1;
    if (a.rem < b.rem) return 1;
    return a.index - b.index;
  });

  for (let i = 0; i < remainders.length && leftover > 0; i++) {
    shares[remainders[i].index] += 1;
    leftover -= 1;
  }

  return shares;
}

export function computeInvoicePaise(params: {
  items: InvoiceMathLineInput[];
  discount: number | string;
  discount_type: "flat" | "percent";
  is_inter_state: boolean;
}): ComputedInvoicePaise {
  const { items, discount, discount_type, is_inter_state } = params;

  const parsedLines = items.map((item) => {
    const unitPricePaise = toPaise(item.unit_price);
    if (unitPricePaise < 0) {
      throw new Error("Unit price cannot be negative");
    }
    const qtyNum = typeof item.quantity === "number" ? item.quantity : Number(item.quantity);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      throw new Error("Quantity must be greater than 0");
    }
    const gstRateNum = typeof item.gst_rate === "number" ? item.gst_rate : Number(item.gst_rate);
    if (!Number.isFinite(gstRateNum) || gstRateNum < 0 || gstRateNum > 100) {
      throw new Error("GST rate must be between 0 and 100");
    }
    const grossPaise = mulPaise(unitPricePaise, item.quantity, 3);
    return {
      item_id: item.item_id ?? null,
      description: item.description,
      hsn_code: item.hsn_code?.trim() || null,
      quantity: qtyNum,
      unitPricePaise,
      gstRateNum,
      gstRateRaw: item.gst_rate,
      grossPaise,
    };
  });

  const subtotalPaise = sumPaise(parsedLines.map((l) => l.grossPaise));

  let discountPaise = 0;
  let discountInputPaise = 0;

  if (discount_type === "percent") {
    const pctNum = typeof discount === "number" ? discount : Number(discount);
    if (!Number.isFinite(pctNum) || pctNum < 0) {
      throw new Error("Discount percent cannot be negative");
    }
    const clampedPct = Math.min(pctNum, 100);
    discountInputPaise = toPaise(clampedPct);
    discountPaise = percentOfPaise(subtotalPaise, clampedPct);
  } else {
    const flatPaise = toPaise(discount);
    if (flatPaise < 0) {
      throw new Error("Discount cannot be negative");
    }
    discountInputPaise = flatPaise;
    discountPaise = Math.min(flatPaise, subtotalPaise);
  }

  const discountShares = spreadDiscountLargestRemainder(
    parsedLines.map((l) => l.grossPaise),
    subtotalPaise,
    discountPaise
  );

  const computedItems: ComputedInvoiceLinePaise[] = parsedLines.map((line, i) => {
    const lineDiscountPaise = discountShares[i];
    const taxablePaise = line.grossPaise - lineDiscountPaise;
    const taxPaise = percentOfPaise(taxablePaise, line.gstRateRaw);

    let cgstPaise = 0;
    let sgstPaise = 0;
    let igstPaise = 0;

    if (is_inter_state) {
      igstPaise = taxPaise;
    } else {
      cgstPaise = Math.floor(taxPaise / 2);
      sgstPaise = taxPaise - cgstPaise;
    }

    const totalPaise = taxablePaise + taxPaise;

    return {
      item_id: line.item_id,
      description: line.description,
      hsn_code: line.hsn_code,
      quantity: line.quantity,
      unit_price_paise: line.unitPricePaise,
      gst_rate: line.gstRateNum,
      gross_paise: line.grossPaise,
      discount_paise: lineDiscountPaise,
      taxable_paise: taxablePaise,
      cgst_paise: cgstPaise,
      sgst_paise: sgstPaise,
      igst_paise: igstPaise,
      tax_paise: taxPaise,
      total_paise: totalPaise,
      unit_price: fromPaise(line.unitPricePaise),
      line_total: fromPaise(line.grossPaise),
      taxable_value: fromPaise(taxablePaise),
      cgst_amount: fromPaise(cgstPaise),
      sgst_amount: fromPaise(sgstPaise),
      igst_amount: fromPaise(igstPaise),
      tax_amount: fromPaise(taxPaise),
    };
  });

  const taxableTotalPaise = sumPaise(computedItems.map((l) => l.taxable_paise));
  const cgstTotalPaise = sumPaise(computedItems.map((l) => l.cgst_paise));
  const sgstTotalPaise = sumPaise(computedItems.map((l) => l.sgst_paise));
  const igstTotalPaise = sumPaise(computedItems.map((l) => l.igst_paise));
  const taxTotalPaise = sumPaise(computedItems.map((l) => l.tax_paise));
  const grandTotalPaise = taxableTotalPaise + taxTotalPaise;

  return {
    items: computedItems,
    subtotal_paise: subtotalPaise,
    discount_input_paise: discountInputPaise,
    discount_paise: discountPaise,
    taxable_paise: taxableTotalPaise,
    cgst_paise: cgstTotalPaise,
    sgst_paise: sgstTotalPaise,
    igst_paise: igstTotalPaise,
    tax_total_paise: taxTotalPaise,
    total_paise: grandTotalPaise,
    subtotal: fromPaise(subtotalPaise),
    discount:
      discount_type === "percent"
        ? String(fromPaiseNumber(discountInputPaise))
        : fromPaise(discountInputPaise),
    discount_amount: fromPaise(discountPaise),
    taxable_total: fromPaise(taxableTotalPaise),
    cgst_total: fromPaise(cgstTotalPaise),
    sgst_total: fromPaise(sgstTotalPaise),
    igst_total: fromPaise(igstTotalPaise),
    tax_total: fromPaise(taxTotalPaise),
    total: fromPaise(grandTotalPaise),
  };
}
