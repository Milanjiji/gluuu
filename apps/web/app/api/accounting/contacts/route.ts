import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  optionalGstinSchema,
  optionalTrimmedString,
  parsePagination,
  requireAuthUser,
  serializeContact,
} from "@/lib/accounting/helpers";
import {
  LedgerImbalanceError,
  LedgerValidationError,
  PeriodLockedError,
} from "@/lib/accounting/ledger";
import { fromPaise, toPaise } from "@/lib/accounting/money";
import {
  buildContactOpeningPosting,
  getOpeningBalanceDate,
  postEntry,
} from "@/lib/accounting/postings";
import { normalizeWhatsAppNumber } from "@/lib/accounting/reminders-math";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const createContactSchema = z.object({
  type: z.enum(["customer", "vendor", "both"]),
  name: z.string().trim().min(1, "Name is required").max(200),
  email: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .refine(
      (v) => v === undefined || v === null || z.string().email().safeParse(v).success,
      { message: "Invalid email address" }
    ),
  phone: optionalTrimmedString,
  whatsapp_number: optionalTrimmedString,
  reminders_enabled: z.boolean().optional().default(true),
  gstin: optionalGstinSchema,
  pan: optionalTrimmedString,
  billing_address: optionalTrimmedString,
  shipping_address: optionalTrimmedString,
  opening_balance: z
    .union([z.number().finite().min(0), z.string().trim().min(1)])
    .optional()
    .default(0),
  opening_balance_side: z.enum(["receivable", "payable"]).optional(),
});

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const { page, limit, offset } = parsePagination(url);
  const typeParam = url.searchParams.get("type")?.trim() || "";
  const activeParam = url.searchParams.get("active")?.trim() || "";
  const search = url.searchParams.get("search")?.trim() || "";

  const conditions = ["user_id = $1", "deleted_at IS NULL"];
  const params: unknown[] = [userId];

  if (typeParam) {
    const allowedTypes = ["customer", "vendor", "both"];
    const parts = typeParam
      .split(",")
      .map((t) => t.trim())
      .filter((t) => allowedTypes.includes(t));
    if (parts.length === 1) {
      params.push(parts[0]);
      conditions.push(`type = $${params.length}`);
    } else if (parts.length > 1) {
      params.push(parts);
      conditions.push(`type = ANY($${params.length}::text[])`);
    }
  }

  if (activeParam === "true") {
    conditions.push("is_active = TRUE");
  } else if (activeParam === "false") {
    conditions.push("is_active = FALSE");
  }

  if (search) {
    params.push(`%${search}%`);
    const idx = params.length;
    conditions.push(
      `(name ILIKE $${idx} OR COALESCE(email, '') ILIKE $${idx} OR COALESCE(phone, '') ILIKE $${idx} OR COALESCE(gstin, '') ILIKE $${idx})`
    );
  }

  const where = conditions.join(" AND ");

  const [countRes, listRes] = await Promise.all([
    query<{ total: string | number }>(
      `SELECT COUNT(*)::int AS total FROM accounting_contacts WHERE ${where}`,
      params
    ),
    query(
      `SELECT * FROM accounting_contacts
       WHERE ${where}
       ORDER BY created_at DESC
       LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset]
    ),
  ]);

  const total = Number(countRes.rows[0]?.total || 0);

  return NextResponse.json({
    success: true,
    contacts: listRes.rows.map(serializeContact),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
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
  const parsed = createContactSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid contact data");
  }

  const d = parsed.data;
  if (d.phone) {
    const chk = normalizeWhatsAppNumber(d.phone);
    if (!chk.ok) return badRequest(chk.error);
  }
  if (d.whatsapp_number) {
    const chk = normalizeWhatsAppNumber(d.whatsapp_number);
    if (!chk.ok) return badRequest(`WhatsApp number: ${chk.error}`);
  }
  let openingPaise: number;
  try {
    openingPaise = toPaise(d.opening_balance);
  } catch (err: unknown) {
    return badRequest(err instanceof Error ? err.message : "Invalid opening balance");
  }
  if (openingPaise < 0) {
    return badRequest("Opening balance cannot be negative");
  }

  const effectiveSide: "receivable" | "payable" =
    d.type === "customer"
      ? "receivable"
      : d.type === "vendor"
        ? "payable"
        : d.opening_balance_side ?? "receivable";

  try {
    const contact = await withTransaction(async (client) => {
      const res = await client.query<{ id: string; [key: string]: unknown }>(
        `INSERT INTO accounting_contacts (
           user_id, type, name, email, phone, whatsapp_number, reminders_enabled, gstin, pan,
           billing_address, shipping_address, opening_balance, opening_balance_side, is_active
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, TRUE)
         RETURNING *`,
        [
          userId,
          d.type,
          d.name,
          d.email ?? null,
          d.phone ?? null,
          d.whatsapp_number ?? null,
          d.reminders_enabled ?? true,
          d.gstin ?? null,
          d.pan ?? null,
          d.billing_address ?? null,
          d.shipping_address ?? null,
          fromPaise(openingPaise),
          effectiveSide,
        ]
      );
      const created = res.rows[0];

      if (openingPaise > 0) {
        const entryDate = await getOpeningBalanceDate(client, userId);
        const posting = buildContactOpeningPosting({
          entryDate,
          contactId: created.id,
          contactName: d.name,
          side: effectiveSide,
          amountPaise: openingPaise,
          createdBy: actorId,
        });
        if (posting) {
          await postEntry(client, {
            ...posting,
            userId,
            sourceType: "opening_balance",
            sourceId: created.id,
          });
        }
      }

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "contact.create", entityType: "contact", entityId: created.id, entityLabel: d.name, after: { ...created }, summary: `Contact ${d.name} created` });
      return serializeContact(created);
    });

    return NextResponse.json({ success: true, contact }, { status: 201 });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'contact', entityLabel: null, reason: 'Blocked save in locked period (contact)' });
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
