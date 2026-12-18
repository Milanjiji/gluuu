import { NextResponse } from "next/server";
import { z } from "zod";
import {
  badRequest,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  serializeVendorCredit,
  serializeVendorCreditItem,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { normalizeStateCode } from "@/lib/accounting/indian-states";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { isAfterTomorrow } from "@/lib/accounting/postings";
import { localTodayIso } from "@/lib/accounting/stock";
import { ValuationLockError } from "@/lib/accounting/valuation";
import {
  syncVendorCreditPostingsAndStock,
  validateLinkedBillCreditLimits,
  VendorCreditValidationError,
} from "@/lib/accounting/vendor-credits";
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const VENDOR_CREDIT_STATUSES = ["draft", "open", "closed", "cancelled"] as const;

const vendorCreditLineSchema = z.object({
  bill_item_id: z.string().uuid().nullable().optional(),
  item_id: z.string().uuid().nullable().optional(),
  expense_account_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1, "Line description is required").max(500),
  quantity: z.number().finite().positive("Quantity must be greater than 0"),
  unit_price: z.number().finite().min(0, "Unit price cannot be negative"),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: optionalTrimmedString,
  itc_eligible: z.boolean().optional().default(true),
  return_to_stock: z.boolean().optional().default(false),
});

const createVendorCreditSchema = z.object({
  contact_id: z.string().uuid("Valid vendor contact_id is required"),
  bill_id: z.string().uuid().nullable().optional(),
  vendor_reference: optionalTrimmedString,
  status: z.enum(["draft", "open"]).optional().default("draft"),
  vendor_credit_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "vendor_credit_date must be YYYY-MM-DD")
    .optional(),
  reason: optionalTrimmedString,
  discount: z.number().finite().min(0).optional().default(0),
  discount_type: z.enum(["flat", "percent"]).optional().default("flat"),
  is_inter_state: z.boolean().optional(),
  place_of_supply: optionalTrimmedString,
  notes: optionalTrimmedString,
  items: z
    .array(vendorCreditLineSchema)
    .min(1, "Vendor credit must have at least one line item"),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const status = url.searchParams.get("status")?.trim() || "";
  const contactId =
    url.searchParams.get("contactId")?.trim() ||
    url.searchParams.get("contact_id")?.trim() ||
    "";
  const billId =
    url.searchParams.get("billId")?.trim() ||
    url.searchParams.get("bill_id")?.trim() ||
    "";
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const q = url.searchParams.get("q")?.trim() || "";

  const conditions = ["vc.user_id = $1", "vc.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (status && status !== "all") {
    if ((VENDOR_CREDIT_STATUSES as readonly string[]).includes(status)) {
      params.push(status);
      conditions.push(`vc.status = $${params.length}`);
    } else {
      return badRequest("Invalid status filter");
    }
  }

  if (contactId) {
    if (!uuidSchema.safeParse(contactId).success) {
      return badRequest("Invalid contactId filter");
    }
    params.push(contactId);
    conditions.push(`vc.contact_id = $${params.length}`);
  }

  if (billId) {
    if (!uuidSchema.safeParse(billId).success) {
      return badRequest("Invalid billId filter");
    }
    params.push(billId);
    conditions.push(`vc.bill_id = $${params.length}`);
  }

  if (from) {
    params.push(from);
    conditions.push(`vc.vendor_credit_date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`vc.vendor_credit_date <= $${params.length}::date`);
  }
  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conditions.push(
      `(vc.vendor_credit_number ILIKE $${idx} OR COALESCE(vc.vendor_reference, '') ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx} OR COALESCE(b.bill_number, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_vendor_credits vc
       LEFT JOIN accounting_contacts c ON c.id = vc.contact_id
       LEFT JOIN accounting_bills b ON b.id = vc.bill_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT vc.*,
              c.name AS contact_name,
              c.gstin AS contact_gstin,
              b.bill_number,
              b.internal_number AS bill_internal_number
       FROM accounting_vendor_credits vc
       LEFT JOIN accounting_contacts c ON c.id = vc.contact_id
       LEFT JOIN accounting_bills b ON b.id = vc.bill_id
       WHERE ${where}
       ORDER BY vc.vendor_credit_date DESC, vc.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    vendor_credits: listRes.rows.map(serializeVendorCredit),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createVendorCreditSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(
      parsed.error.issues[0]?.message || "Invalid vendor credit data"
    );
  }

  const d = parsed.data;
  const vcDate = d.vendor_credit_date || localTodayIso();
  if (isAfterTomorrow(vcDate)) {
    return badRequest("Vendor credit date cannot be in the future (after tomorrow)");
  }

  try {
    const txResult = await withTransaction(async (client) => {
      const contactRes = await client.query<{
        id: string;
        name: string;
        type: string;
        gstin: string | null;
      }>(
        `SELECT id, name, type, gstin
         FROM accounting_contacts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         LIMIT 1`,
        [d.contact_id, userId]
      );
      const contact = contactRes.rows[0];
      if (!contact) {
        return { error: "Vendor contact not found", status: 404 as const };
      }
      if (contact.type !== "vendor" && contact.type !== "both") {
        return {
          error: "Vendor credits can only be recorded for vendor contacts",
          status: 400 as const,
        };
      }

      await client.query(
        `INSERT INTO accounting_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
        [userId]
      );
      const settingsRes = await client.query<{
        vendor_credit_prefix: string | null;
        vendor_credit_next_number: number | null;
        business_state: string | null;
      }>(
        `SELECT vendor_credit_prefix, vendor_credit_next_number, business_state
         FROM accounting_settings
         WHERE user_id = $1
         FOR UPDATE`,
        [userId]
      );
      const settings = settingsRes.rows[0];
      const prefix = settings?.vendor_credit_prefix || "VC-";
      const nextNum = Number(settings?.vendor_credit_next_number ?? 1);
      const vendorCreditNumber = `${prefix}${nextNum}`;

      await client.query(
        `UPDATE accounting_settings
         SET vendor_credit_next_number = $1, updated_at = NOW()
         WHERE user_id = $2`,
        [nextNum + 1, userId]
      );

      // Validate referenced items
      const itemIds = Array.from(
        new Set(d.items.map((l) => l.item_id).filter(Boolean) as string[])
      );
      const itemMap = new Map<
        string,
        { id: string; track_stock: boolean; hsn_code: string | null }
      >();
      if (itemIds.length > 0) {
        const itemsRes = await client.query<{
          id: string;
          track_stock: boolean;
          hsn_code: string | null;
        }>(
          `SELECT id, track_stock, hsn_code
           FROM accounting_items
           WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
          [itemIds, userId]
        );
        if (itemsRes.rows.length !== itemIds.length) {
          return {
            error: "One or more referenced items not found",
            status: 400 as const,
          };
        }
        for (const r of itemsRes.rows) itemMap.set(r.id, r);
      }

      // Validate referenced expense accounts
      const expAccountIds = Array.from(
        new Set(
          d.items.map((l) => l.expense_account_id).filter(Boolean) as string[]
        )
      );
      if (expAccountIds.length > 0) {
        const accRes = await client.query<{ id: string }>(
          `SELECT id
           FROM accounting_accounts
           WHERE id = ANY($1::uuid[])
             AND user_id = $2
             AND deleted_at IS NULL
             AND is_active = TRUE
             AND type = 'expense'`,
          [expAccountIds, userId]
        );
        if (accRes.rows.length !== expAccountIds.length) {
          return {
            error: "One or more expense accounts are invalid, inactive, or not expense accounts",
            status: 400 as const,
          };
        }
      }

      let placeOfSupply = d.place_of_supply ?? null;
      let isInterState =
        d.is_inter_state !== undefined
          ? d.is_inter_state
          : Boolean(
              normalizeStateCode(settings?.business_state) &&
                normalizeStateCode(placeOfSupply) &&
                normalizeStateCode(settings?.business_state) !==
                  normalizeStateCode(placeOfSupply)
            );

      let computed = computeInvoicePaise({
        items: d.items.map((l) => ({
          item_id: l.item_id ?? null,
          description: l.description,
          quantity: l.quantity,
          unit_price: l.unit_price,
          gst_rate: l.gst_rate,
          hsn_code: l.hsn_code ?? null,
        })),
        discount: d.discount,
        discount_type: d.discount_type,
        is_inter_state: isInterState,
      });

      if (d.bill_id) {
        const linked = await validateLinkedBillCreditLimits(client, {
          userId,
          billId: d.bill_id,
          contactId: d.contact_id,
          lines: d.items,
          newTotalPaise: computed.total_paise,
        });
        placeOfSupply = linked.placeOfSupply;
        isInterState = linked.isInterState;
        computed = computeInvoicePaise({
          items: d.items.map((l) => ({
            item_id: l.item_id ?? null,
            description: l.description,
            quantity: l.quantity,
            unit_price: l.unit_price,
            gst_rate: l.gst_rate,
            hsn_code: l.hsn_code ?? null,
          })),
          discount: d.discount,
          discount_type: d.discount_type,
          is_inter_state: isInterState,
        });
      }

      const vcRes = await client.query(
        `INSERT INTO accounting_vendor_credits (
           user_id, contact_id, bill_id, vendor_credit_number, vendor_reference,
           status, vendor_credit_date, reason, place_of_supply, vendor_gstin_snapshot,
           is_inter_state, subtotal, discount, discount_type,
           taxable_total, cgst_total, sgst_total, igst_total,
           tax_total, total, amount_applied, amount_refunded, notes
         )
         VALUES (
           $1, $2, $3, $4, $5,
           $6, $7::date, $8, $9, $10,
           $11, $12::numeric, $13::numeric, $14,
           $15::numeric, $16::numeric, $17::numeric, $18::numeric,
           $19::numeric, $20::numeric, 0, 0, $21
         )
         RETURNING *`,
        [
          userId,
          d.contact_id,
          d.bill_id ?? null,
          vendorCreditNumber,
          d.vendor_reference ?? null,
          d.status,
          vcDate,
          d.reason ?? null,
          placeOfSupply,
          contact.gstin ?? null,
          isInterState,
          computed.subtotal,
          computed.discount,
          d.discount_type,
          computed.taxable_total,
          computed.cgst_total,
          computed.sgst_total,
          computed.igst_total,
          computed.tax_total,
          computed.total,
          d.notes ?? null,
        ]
      );
      const created = vcRes.rows[0];

      const insertedItems: Record<string, unknown>[] = [];
      for (let i = 0; i < computed.items.length; i++) {
        const line = computed.items[i];
        const rawLine = d.items[i];
        const itemInfo = line.item_id ? itemMap.get(line.item_id) : undefined;
        const hsn = line.hsn_code ?? itemInfo?.hsn_code ?? null;
        const returnToStock = Boolean(rawLine.return_to_stock && itemInfo?.track_stock);
        const itemRes = await client.query(
          `INSERT INTO accounting_vendor_credit_items (
             vendor_credit_id, bill_item_id, item_id, expense_account_id,
             description, hsn_code, quantity, unit_price, gst_rate,
             itc_eligible, return_to_stock,
             taxable_value, cgst_amount, sgst_amount, igst_amount, line_total
           )
           VALUES (
             $1, $2, $3, $4,
             $5, $6, $7::numeric(12,3), $8::numeric, $9::numeric,
             $10, $11,
             $12::numeric, $13::numeric, $14::numeric, $15::numeric, $16::numeric
           )
           RETURNING *`,
          [
            created.id,
            rawLine.bill_item_id ?? null,
            line.item_id,
            rawLine.expense_account_id ?? null,
            line.description,
            hsn,
            line.quantity,
            line.unit_price,
            line.gst_rate,
            rawLine.itc_eligible,
            returnToStock,
            line.taxable_value,
            line.cgst_amount,
            line.sgst_amount,
            line.igst_amount,
            line.line_total,
          ]
        );
        insertedItems.push(itemRes.rows[0]);
      }

      const { postedEntryId, warnings } = await syncVendorCreditPostingsAndStock(
        client,
        {
          userId,
          vendorCreditId: created.id as string,
          createdBy: actorId,
        }
      );

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "vendor_credit.create", entityType: "vendor_credit", entityId: created.id, entityLabel: created.vendor_credit_number ?? String(created.id), summary: "Vendor credit created", after: { ...created, lines: insertedItems }, related: { ledger_entry_ids: postedEntryId ? [postedEntryId] : [], contact_id: d.contact_id, bill_id: d.bill_id ?? null } });
      return {
        vendor_credit: serializeVendorCredit({
          ...created,
          posted_entry_id: postedEntryId,
          contact_name: contact.name,
          contact_gstin: contact.gstin,
        }),
        items: insertedItems.map(serializeVendorCreditItem),
        warnings,
      };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json(
      {
        success: true,
        vendor_credit: txResult.vendor_credit,
        items: txResult.items,
        warnings: txResult.warnings,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof VendorCreditValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.status }
      );
    }
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'vendor_credit', reason: 'Blocked save in locked period (vendor credit)' });
      return NextResponse.json(
        { success: false, error: err.message },
        { status: 409 }
      );
    }
    if (err instanceof LedgerValidationError || err instanceof LedgerImbalanceError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: 400 }
      );
    }
    throw err;
  }
}
