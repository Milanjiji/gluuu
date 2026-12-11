import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { getAccountBySystemKey, SYSTEM_KEYS } from "@/lib/accounting/chart";
import {
  badRequest,
  BILL_STATUSES,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  serializeBill,
  serializeBillItem,
  uuidSchema,
} from "@/lib/accounting/helpers";
import { normalizeStateCode } from "@/lib/accounting/indian-states";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
  postEntry,
} from "@/lib/accounting/ledger";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  buildBillPosting,
  isAfterTomorrow,
  type BillPostingLineMeta,
} from "@/lib/accounting/postings";
import { applyBillStock, localTodayIso } from "@/lib/accounting/stock";
import { recostItems, ValuationLockError } from "@/lib/accounting/valuation";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const billLineSchema = z.object({
  item_id: z.string().uuid().nullable().optional(),
  expense_account_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1, "Line description is required").max(500),
  quantity: z.number().finite().positive("Quantity must be greater than 0"),
  unit_price: z.number().finite().min(0, "Unit price cannot be negative"),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: optionalTrimmedString,
  itc_eligible: z.boolean().optional().default(true),
});

const createBillSchema = z.object({
  contact_id: z.string().uuid("Valid vendor contact_id is required"),
  bill_number: z.string().trim().min(1, "Vendor bill number is required").max(100),
  status: z.enum(["draft", "open"]).optional().default("draft"),
  bill_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "bill_date must be YYYY-MM-DD")
    .optional(),
  due_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "due_date must be YYYY-MM-DD")
    .nullable()
    .optional(),
  discount: z.number().finite().min(0).optional().default(0),
  discount_type: z.enum(["flat", "percent"]).optional().default("flat"),
  is_inter_state: z.boolean().optional(),
  place_of_supply: optionalTrimmedString,
  notes: optionalTrimmedString,
  items: z.array(billLineSchema).min(1, "Bill must have at least one line item"),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const status = url.searchParams.get("status")?.trim() || "";
  const contactId =
    url.searchParams.get("contactId")?.trim() ||
    url.searchParams.get("contact_id")?.trim() ||
    "";
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const q = url.searchParams.get("q")?.trim() || "";

  const conditions = ["b.user_id = $1", "b.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (status && status !== "all") {
    if (status === "overdue") {
      const today = localTodayIso();
      params.push(today);
      conditions.push(
        `b.status IN ('open', 'partially_paid') AND b.due_date IS NOT NULL AND b.due_date < $${params.length}::date`
      );
    } else if ((BILL_STATUSES as readonly string[]).includes(status)) {
      params.push(status);
      conditions.push(`b.status = $${params.length}`);
    } else {
      return badRequest("Invalid status filter");
    }
  }

  if (contactId) {
    if (!uuidSchema.safeParse(contactId).success) {
      return badRequest("Invalid contactId filter");
    }
    params.push(contactId);
    conditions.push(`b.contact_id = $${params.length}`);
  }

  if (from) {
    params.push(from);
    conditions.push(`b.bill_date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`b.bill_date <= $${params.length}::date`);
  }
  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conditions.push(
      `(b.bill_number ILIKE $${idx} OR b.internal_number ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_bills b
       LEFT JOIN accounting_contacts c ON c.id = b.contact_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT b.*, c.name AS contact_name, c.gstin AS contact_gstin
       FROM accounting_bills b
       LEFT JOIN accounting_contacts c ON c.id = b.contact_id
       WHERE ${where}
       ORDER BY b.bill_date DESC, b.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    bills: listRes.rows.map(serializeBill),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function POST(request: Request) {
  const authResult = await requireAuthUser();
  if ("response" in authResult) return authResult.response;
  const { userId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"]);
  if (!roleCheck.ok) return forbiddenResponse();

  const body = await request.json().catch(() => null);
  const parsed = createBillSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid bill data");
  }

  const d = parsed.data;
  const billDate = d.bill_date || localTodayIso();
  if (isAfterTomorrow(billDate)) {
    return badRequest("Bill date cannot be in the future (after tomorrow)");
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
          error: "Bills can only be recorded for vendor contacts",
          status: 400 as const,
        };
      }

      const dupRes = await client.query<{ id: string }>(
        `SELECT id
         FROM accounting_bills
         WHERE user_id = $1
           AND contact_id = $2
           AND lower(bill_number) = lower($3)
           AND deleted_at IS NULL
         LIMIT 1`,
        [userId, d.contact_id, d.bill_number]
      );
      if (dupRes.rows[0]) {
        return {
          error: `Bill number "${d.bill_number}" already exists for ${contact.name}`,
          status: 409 as const,
        };
      }

      // Ensure settings row exists and lock for internal_number generation
      await client.query(
        `INSERT INTO accounting_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
        [userId]
      );
      const settingsRes = await client.query<{
        bill_prefix: string | null;
        bill_next_number: number | null;
        business_state: string | null;
      }>(
        `SELECT bill_prefix, bill_next_number, business_state
         FROM accounting_settings
         WHERE user_id = $1
         FOR UPDATE`,
        [userId]
      );
      const settings = settingsRes.rows[0];
      const prefix = settings?.bill_prefix || "BILL-";
      const nextNum = Number(settings?.bill_next_number ?? 1);
      const internalNumber = `${prefix}${nextNum}`;

      await client.query(
        `UPDATE accounting_settings
         SET bill_next_number = $1, updated_at = NOW()
         WHERE user_id = $2`,
        [nextNum + 1, userId]
      );

      // Validate referenced items & expense accounts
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

      const purchasesAcc = await getAccountBySystemKey(
        userId,
        SYSTEM_KEYS.PURCHASES,
        client
      );

      const expAccIds = Array.from(
        new Set(
          d.items
            .map((l) => l.expense_account_id)
            .filter(Boolean) as string[]
        )
      );
      if (expAccIds.length > 0) {
        const accRes = await client.query<{ id: string; type: string }>(
          `SELECT id, type
           FROM accounting_accounts
           WHERE id = ANY($1::uuid[]) AND user_id = $2 AND deleted_at IS NULL`,
          [expAccIds, userId]
        );
        if (accRes.rows.length !== expAccIds.length) {
          return {
            error: "One or more expense accounts not found",
            status: 400 as const,
          };
        }
        for (const a of accRes.rows) {
          if (a.type !== "expense") {
            return {
              error: "Bill line expense_account_id must be an expense account",
              status: 400 as const,
            };
          }
        }
      }

      const placeOfSupply = d.place_of_supply ?? null;
      const bizState = normalizeStateCode(settings?.business_state);
      const supplyState = normalizeStateCode(placeOfSupply);
      const isInterState =
        d.is_inter_state !== undefined
          ? d.is_inter_state
          : Boolean(bizState && supplyState && bizState !== supplyState);

      const computed = computeInvoicePaise({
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

      const billRes = await client.query(
        `INSERT INTO accounting_bills (
           user_id, contact_id, bill_number, internal_number, status,
           bill_date, due_date, place_of_supply, vendor_gstin_snapshot,
           is_inter_state, subtotal, discount, discount_type,
           taxable_total, cgst_total, sgst_total, igst_total,
           tax_total, total, amount_paid, notes
         )
         VALUES (
           $1, $2, $3, $4, $5,
           $6::date, $7::date, $8, $9,
           $10, $11::numeric, $12::numeric, $13,
           $14::numeric, $15::numeric, $16::numeric, $17::numeric,
           $18::numeric, $19::numeric, 0, $20
         )
         RETURNING *`,
        [
          userId,
          d.contact_id,
          d.bill_number,
          internalNumber,
          d.status,
          billDate,
          d.due_date ?? null,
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
      const bill = billRes.rows[0];
      const insertedItems: Record<string, unknown>[] = [];
      const lineMeta: BillPostingLineMeta[] = [];

      for (let i = 0; i < computed.items.length; i++) {
        const line = computed.items[i];
        const rawLine = d.items[i];
        const itemInfo = line.item_id ? itemMap.get(line.item_id) : undefined;
        const trackStock = Boolean(itemInfo?.track_stock);
        const expenseAccountId = trackStock
          ? null
          : rawLine.expense_account_id || purchasesAcc.id;
        const itcEligible = rawLine.itc_eligible ?? true;
        const hsn = line.hsn_code ?? itemInfo?.hsn_code ?? null;

        lineMeta.push({ trackStock, expenseAccountId, itcEligible });

        const lineRes = await client.query(
          `INSERT INTO accounting_bill_items (
             bill_id, item_id, expense_account_id, description, hsn_code,
             quantity, unit_price, gst_rate, itc_eligible,
             taxable_value, cgst_amount, sgst_amount, igst_amount, line_total
           )
           VALUES (
             $1, $2, $3, $4, $5,
             $6::numeric(12,3), $7::numeric, $8::numeric, $9,
             $10::numeric, $11::numeric, $12::numeric, $13::numeric, $14::numeric
           )
           RETURNING *`,
          [
            bill.id,
            line.item_id,
            expenseAccountId,
            line.description,
            hsn,
            line.quantity,
            line.unit_price,
            line.gst_rate,
            itcEligible,
            line.taxable_value,
            line.cgst_amount,
            line.sgst_amount,
            line.igst_amount,
            line.line_total,
          ]
        );
        insertedItems.push(serializeBillItem(lineRes.rows[0]));
      }

      if (d.status !== "draft") {
        const posting = buildBillPosting({
          billNumber: d.bill_number,
          billDate,
          contactId: d.contact_id,
          vendorName: contact.name,
          computed,
          lineMeta,
          createdBy: userId,
        });
        if (posting) {
          const entryId = await postEntry(client, {
            ...posting,
            userId,
            sourceType: "bill",
            sourceId: bill.id,
          });
          await client.query(
            `UPDATE accounting_bills SET posted_entry_id = $1 WHERE id = $2`,
            [entryId, bill.id]
          );
          bill.posted_entry_id = entryId;
        }
      }

      const affectedItems = new Set<string>();
      await applyBillStock(client, {
        userId,
        billId: bill.id,
        affectedItemsOut: affectedItems,
      });
      await recostItems(client, { userId, itemIds: affectedItems, createdBy: userId });

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "bill.create", entityType: "bill", entityId: bill.id, entityLabel: d.bill_number, summary: `Bill ${d.bill_number} created`, after: { ...bill, lines: insertedItems }, related: { ledger_entry_ids: bill.posted_entry_id ? [bill.posted_entry_id] : [], contact_id: d.contact_id } });
      return {
        bill: serializeBill(bill),
        items: insertedItems,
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
        bill: txResult.bill,
        items: txResult.items,
        warnings: [],
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'bill', entityLabel: null, reason: 'Blocked save in locked period (bill)' });
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
    }
    if (err instanceof LedgerImbalanceError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    if (err instanceof LedgerValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.statusCode }
      );
    }
    throw err;
  }
}
