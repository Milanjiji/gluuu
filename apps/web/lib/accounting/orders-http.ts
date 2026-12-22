import { NextResponse } from "next/server";
import { z } from "zod";
import { optionalTrimmedString } from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { ValuationLockError } from "@/lib/accounting/valuation";

export const orderLineSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  item_id: z.string().uuid().nullable().optional(),
  expense_account_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1, "Line description is required").max(500),
  hsn_code: optionalTrimmedString,
  quantity: z.number().finite().positive("Quantity must be greater than 0"),
  unit_price: z.number().finite().min(0, "Unit price cannot be negative"),
  gst_rate: z.number().finite().min(0).max(100),
  itc_eligible: z.boolean().optional().default(true),
});

export const createOrderSchema = z.object({
  contact_id: z.string().uuid("Valid contact_id is required"),
  order_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "order_date must be YYYY-MM-DD")
    .optional(),
  expected_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "expected_date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  reference: optionalTrimmedString,
  place_of_supply: optionalTrimmedString,
  is_inter_state: z.boolean().optional(),
  discount: z.number().finite().min(0).optional().default(0),
  discount_type: z.enum(["flat", "percent"]).optional().default("flat"),
  terms: optionalTrimmedString,
  notes: optionalTrimmedString,
  advance_details: optionalTrimmedString,
  delivery_address: optionalTrimmedString,
  lines: z.array(orderLineSchema).min(1, "Order must have at least one line item"),
});

export const updateOrderSchema = z
  .object({
    contact_id: z.string().uuid().optional(),
    order_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "order_date must be YYYY-MM-DD")
      .optional(),
    expected_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "expected_date must be YYYY-MM-DD")
      .nullable()
      .optional(),
    reference: optionalTrimmedString,
    place_of_supply: optionalTrimmedString,
    is_inter_state: z.boolean().optional(),
    discount: z.number().finite().min(0).optional(),
    discount_type: z.enum(["flat", "percent"]).optional(),
    terms: optionalTrimmedString,
    notes: optionalTrimmedString,
    advance_details: optionalTrimmedString,
    delivery_address: optionalTrimmedString,
    lines: z.array(orderLineSchema).min(1).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

export const orderStatusSchema = z.object({
  status: z.enum(["draft", "confirmed", "closed", "cancelled"]),
  close_reason: optionalTrimmedString,
});

export const convertSalesOrderSchema = z.object({
  lines: z
    .array(
      z.object({
        order_item_id: z.string().uuid("Valid order_item_id is required"),
        quantity: z.number().finite().positive("Quantity must be greater than 0"),
      })
    )
    .min(1, "Select at least one line to convert"),
  issue_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "issue_date must be YYYY-MM-DD")
    .optional(),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "due_date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  status: z.enum(["draft", "sent"]).optional().default("draft"),
});

export const convertPurchaseOrderSchema = z.object({
  lines: z
    .array(
      z.object({
        order_item_id: z.string().uuid("Valid order_item_id is required"),
        quantity: z.number().finite().positive("Quantity must be greater than 0"),
      })
    )
    .min(1, "Select at least one line to convert"),
  bill_number: z
    .string()
    .trim()
    .min(1, "Vendor bill number is required")
    .max(100),
  bill_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "bill_date must be YYYY-MM-DD")
    .optional(),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "due_date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  status: z.enum(["draft", "open"]).optional().default("draft"),
});

export function handleOrderConversionError(err: unknown) {
  if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 409 }
    );
  }
  if (err instanceof LedgerImbalanceError) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: 400 }
    );
  }
  if (err instanceof LedgerValidationError) {
    return NextResponse.json(
      { success: false, error: err.message },
      { status: err.statusCode }
    );
  }
  throw err;
}
