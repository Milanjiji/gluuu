import { NextResponse } from "next/server";
import { z } from "zod";
import {
  CreditNoteValidationError,
  syncCreditNotePostingsAndStock,
  validateLinkedInvoiceCreditLimits,
} from "@/lib/accounting/credit-notes";
import {
  badRequest,
  CREDIT_NOTE_STATUSES,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  serializeCreditNote,
  serializeCreditNoteItem,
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
import { query, withTransaction } from "@/lib/db";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const creditNoteLineSchema = z.object({
  invoice_item_id: z.string().uuid().nullable().optional(),
  item_id: z.string().uuid().nullable().optional(),
  description: z.string().trim().min(1, "Line description is required").max(500),
  quantity: z.number().finite().positive("Quantity must be greater than 0"),
  unit_price: z.number().finite().min(0, "Unit price cannot be negative"),
  gst_rate: z.number().finite().min(0).max(100),
  hsn_code: optionalTrimmedString,
  return_to_stock: z.boolean().optional().default(false),
});

const createCreditNoteSchema = z.object({
  contact_id: z.string().uuid("Valid customer contact_id is required"),
  invoice_id: z.string().uuid().nullable().optional(),
  status: z.enum(["draft", "open"]).optional().default("draft"),
  credit_note_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "credit_note_date must be YYYY-MM-DD")
    .optional(),
  reason: optionalTrimmedString,
  discount: z.number().finite().min(0).optional().default(0),
  discount_type: z.enum(["flat", "percent"]).optional().default("flat"),
  is_inter_state: z.boolean().optional(),
  place_of_supply: optionalTrimmedString,
  notes: optionalTrimmedString,
  items: z
    .array(creditNoteLineSchema)
    .min(1, "Credit note must have at least one line item"),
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
  const invoiceId =
    url.searchParams.get("invoiceId")?.trim() ||
    url.searchParams.get("invoice_id")?.trim() ||
    "";
  const from = url.searchParams.get("from")?.trim() || "";
  const to = url.searchParams.get("to")?.trim() || "";
  const q = url.searchParams.get("q")?.trim() || "";

  const conditions = ["cn.user_id = $1", "cn.deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (status && status !== "all") {
    if ((CREDIT_NOTE_STATUSES as readonly string[]).includes(status)) {
      params.push(status);
      conditions.push(`cn.status = $${params.length}`);
    } else {
      return badRequest("Invalid status filter");
    }
  }

  if (contactId) {
    if (!uuidSchema.safeParse(contactId).success) {
      return badRequest("Invalid contactId filter");
    }
    params.push(contactId);
    conditions.push(`cn.contact_id = $${params.length}`);
  }

  if (invoiceId) {
    if (!uuidSchema.safeParse(invoiceId).success) {
      return badRequest("Invalid invoiceId filter");
    }
    params.push(invoiceId);
    conditions.push(`cn.invoice_id = $${params.length}`);
  }

  if (from) {
    params.push(from);
    conditions.push(`cn.credit_note_date >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`cn.credit_note_date <= $${params.length}::date`);
  }
  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conditions.push(
      `(cn.credit_note_number ILIKE $${idx} OR COALESCE(c.name, '') ILIKE $${idx} OR COALESCE(inv.invoice_number, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total
       FROM accounting_credit_notes cn
       LEFT JOIN accounting_contacts c ON c.id = cn.contact_id
       LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id
       WHERE ${where}`,
      params
    ),
    query(
      `SELECT cn.*,
              c.name AS contact_name,
              c.gstin AS contact_gstin,
              inv.invoice_number
       FROM accounting_credit_notes cn
       LEFT JOIN accounting_contacts c ON c.id = cn.contact_id
       LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id
       WHERE ${where}
       ORDER BY cn.credit_note_date DESC, cn.created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    credit_notes: listRes.rows.map(serializeCreditNote),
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
  const parsed = createCreditNoteSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid credit note data");
  }

  const d = parsed.data;
  const cnDate = d.credit_note_date || localTodayIso();
  if (isAfterTomorrow(cnDate)) {
    return badRequest("Credit note date cannot be in the future (after tomorrow)");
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
        return { error: "Customer contact not found", status: 404 as const };
      }
      if (contact.type !== "customer" && contact.type !== "both") {
        return {
          error: "Credit notes can only be issued to customer contacts",
          status: 400 as const,
        };
      }

      // Lock settings row for numbering & business_state
      await client.query(
        `INSERT INTO accounting_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
        [userId]
      );
      const settingsRes = await client.query<{
        credit_note_prefix: string | null;
        credit_note_next_number: number | null;
        business_state: string | null;
      }>(
        `SELECT credit_note_prefix, credit_note_next_number, business_state
         FROM accounting_settings
         WHERE user_id = $1
         FOR UPDATE`,
        [userId]
      );
      const settings = settingsRes.rows[0];
      const prefix = settings?.credit_note_prefix || "CN-";
      const nextNum = Number(settings?.credit_note_next_number ?? 1);
      const creditNoteNumber = `${prefix}${nextNum}`;

      await client.query(
        `UPDATE accounting_settings
         SET credit_note_next_number = $1, updated_at = NOW()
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

      // Preliminary computation for total check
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

      if (d.invoice_id) {
        const linked = await validateLinkedInvoiceCreditLimits(client, {
          userId,
          invoiceId: d.invoice_id,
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

      const cnRes = await client.query(
        `INSERT INTO accounting_credit_notes (
           user_id, contact_id, invoice_id, credit_note_number, status,
           credit_note_date, reason, place_of_supply, customer_gstin_snapshot,
           is_inter_state, subtotal, discount, discount_type,
           taxable_total, cgst_total, sgst_total, igst_total,
           tax_total, total, amount_applied, amount_refunded, notes
         )
         VALUES (
           $1, $2, $3, $4, $5,
           $6::date, $7, $8, $9,
           $10, $11::numeric, $12::numeric, $13,
           $14::numeric, $15::numeric, $16::numeric, $17::numeric,
           $18::numeric, $19::numeric, 0, 0, $20
         )
         RETURNING *`,
        [
          userId,
          d.contact_id,
          d.invoice_id ?? null,
          creditNoteNumber,
          d.status,
          cnDate,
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
      const cn = cnRes.rows[0];
      const insertedItems: Record<string, unknown>[] = [];

      for (let i = 0; i < computed.items.length; i++) {
        const line = computed.items[i];
        const rawLine = d.items[i];
        const itemInfo = line.item_id ? itemMap.get(line.item_id) : undefined;
        const hsn = line.hsn_code ?? itemInfo?.hsn_code ?? null;
        const returnToStock = Boolean(rawLine.return_to_stock && itemInfo?.track_stock);

        const lineRes = await client.query(
          `INSERT INTO accounting_credit_note_items (
             credit_note_id, invoice_item_id, item_id, description, hsn_code,
             quantity, unit_price, gst_rate, return_to_stock,
             taxable_value, cgst_amount, sgst_amount, igst_amount, line_total
           )
           VALUES (
             $1, $2, $3, $4, $5,
             $6::numeric(12,3), $7::numeric, $8::numeric, $9,
             $10::numeric, $11::numeric, $12::numeric, $13::numeric, $14::numeric
           )
           RETURNING *`,
          [
            cn.id,
            rawLine.invoice_item_id ?? null,
            line.item_id,
            line.description,
            hsn,
            line.quantity,
            line.unit_price,
            line.gst_rate,
            returnToStock,
            line.taxable_value,
            line.cgst_amount,
            line.sgst_amount,
            line.igst_amount,
            line.line_total,
          ]
        );
        insertedItems.push(serializeCreditNoteItem(lineRes.rows[0]));
      }

      const postedEntryId = await syncCreditNotePostingsAndStock(client, {
        userId,
        creditNoteId: cn.id,
        createdBy: actorId,
      });
      cn.posted_entry_id = postedEntryId;

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "credit_note.create", entityType: "credit_note", entityId: cn.id, entityLabel: cn.credit_note_number ?? cn.id, summary: "Credit note created", after: { ...cn, lines: insertedItems }, related: { ledger_entry_ids: postedEntryId ? [postedEntryId] : [], contact_id: d.contact_id, invoice_id: d.invoice_id ?? null } });
      return {
        credit_note: serializeCreditNote(cn),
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
        credit_note: txResult.credit_note,
        items: txResult.items,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    if (err instanceof CreditNoteValidationError) {
      return NextResponse.json(
        { success: false, error: err.message },
        { status: err.status }
      );
    }
    if (err instanceof PeriodLockedError || err instanceof ValuationLockError) {
      if (err instanceof PeriodLockedError) await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'credit_note', entityLabel: null, reason: 'Blocked save in locked period (credit_note)' });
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
