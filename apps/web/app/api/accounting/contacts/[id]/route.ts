import { NextResponse } from "next/server";
import { z } from "zod";
import { query, withTransaction } from "@/lib/db";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import {
  badRequest,
  notFound,
  optionalGstinSchema,
  optionalTrimmedString,
  requireAuthUser,
  serializeContact,
  uuidSchema,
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
  repostSource,
} from "@/lib/accounting/postings";
import { normalizeWhatsAppNumber } from "@/lib/accounting/reminders-math";
import { buildAuditContext, recordAudit, recordBlockedAttempt } from "@/lib/accounting/audit";

const updateContactSchema = z
  .object({
    type: z.enum(["customer", "vendor", "both"]).optional(),
    name: z.string().trim().min(1).max(200).optional(),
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
    reminders_enabled: z.boolean().optional(),
    gstin: optionalGstinSchema,
    pan: optionalTrimmedString,
    billing_address: optionalTrimmedString,
    shipping_address: optionalTrimmedString,
    opening_balance: z
      .union([z.number().finite().min(0), z.string().trim().min(1)])
      .optional(),
    opening_balance_side: z.enum(["receivable", "payable"]).optional(),
    is_active: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one field is required to update",
  });

export async function GET(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid contact id");

  const res = await query(
    `SELECT * FROM accounting_contacts WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
    [id, userId]
  );
  if (!res.rows[0]) return notFound("Contact");

  return NextResponse.json({
    success: true,
    contact: serializeContact(res.rows[0]),
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid contact id");

  const body = await request.json().catch(() => null);
  const parsed = updateContactSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message || "Invalid contact update");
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
  if (d.is_active === false) {
    const ownerCheck = await requireRole(["owner"], authResult);
    if (!ownerCheck.ok) return forbiddenResponse();
  }

  try {
    const txResult = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        type: "customer" | "vendor" | "both";
        name: string;
        opening_balance: string | number;
        opening_balance_side: "receivable" | "payable";
        is_walk_in: boolean;
      }>(
        `SELECT id, type, name, opening_balance, opening_balance_side, is_walk_in
         FROM accounting_contacts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      const existing = existingRes.rows[0];
      if (!existing) return { error: "Contact not found", status: 404 as const };
      if (existing.is_walk_in) {
        const extraKeys = Object.keys(d).filter(
          (k) => k !== "name" && (d as Record<string, unknown>)[k] !== undefined
        );
        if (extraKeys.length > 0) {
          return {
            error: "Walk-in customer can only have its name edited",
            status: 400 as const,
          };
        }
      }
      const existingFullRes = await client.query<Record<string, unknown>>(
        `SELECT * FROM accounting_contacts WHERE id = $1 AND user_id = $2 LIMIT 1`,
        [id, userId]
      );
      const existingFull = existingFullRes.rows[0] ?? { ...existing };

      const effectiveType = d.type ?? existing.type;
      const effectiveName = d.name ?? existing.name;
      const effectiveOpeningPaise =
        d.opening_balance !== undefined
          ? toPaise(d.opening_balance)
          : toPaise(existing.opening_balance);
      if (effectiveOpeningPaise < 0) {
        return { error: "Opening balance cannot be negative", status: 400 as const };
      }

      const effectiveSide: "receivable" | "payable" =
        effectiveType === "customer"
          ? "receivable"
          : effectiveType === "vendor"
            ? "payable"
            : d.opening_balance_side ?? existing.opening_balance_side;

      const sets: string[] = [];
      const params: unknown[] = [id, userId];
      const pushField = (col: string, val: unknown) => {
        params.push(val);
        sets.push(`${col} = $${params.length}`);
      };

      if (d.type !== undefined) pushField("type", d.type);
      if (d.name !== undefined) pushField("name", d.name);
      if (d.email !== undefined) pushField("email", d.email);
      if (d.phone !== undefined) pushField("phone", d.phone);
      if (d.whatsapp_number !== undefined) pushField("whatsapp_number", d.whatsapp_number);
      if (d.reminders_enabled !== undefined) pushField("reminders_enabled", d.reminders_enabled);
      if (d.gstin !== undefined) pushField("gstin", d.gstin);
      if (d.pan !== undefined) pushField("pan", d.pan);
      if (d.billing_address !== undefined) pushField("billing_address", d.billing_address);
      if (d.shipping_address !== undefined) pushField("shipping_address", d.shipping_address);
      if (d.opening_balance !== undefined) {
        pushField("opening_balance", fromPaise(effectiveOpeningPaise));
      }
      pushField("opening_balance_side", effectiveSide);
      if (d.is_active !== undefined) pushField("is_active", d.is_active);
      sets.push("updated_at = NOW()");

      const updatedRes = await client.query(
        `UPDATE accounting_contacts
         SET ${sets.join(", ")}
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         RETURNING *`,
        params
      );

      const openingChanged =
        d.opening_balance !== undefined ||
        d.opening_balance_side !== undefined ||
        d.type !== undefined ||
        d.name !== undefined;

      if (openingChanged) {
        const entryDate = await getOpeningBalanceDate(client, userId);
        const posting = buildContactOpeningPosting({
          entryDate,
          contactId: id,
          contactName: effectiveName,
          side: effectiveSide,
          amountPaise: effectiveOpeningPaise,
          createdBy: actorId,
        });
        await repostSource(client, {
          userId,
          sourceType: "opening_balance",
          sourceId: id,
          newPosting: posting,
          reversalDate: entryDate,
        });
      }

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "contact.update", entityType: "contact", entityId: id, entityLabel: existing.name, before: { ...existingFull }, after: { ...updatedRes.rows[0] } });
      return { contact: serializeContact(updatedRes.rows[0]) };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json({
      success: true,
      contact: txResult.contact,
    });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      await recordBlockedAttempt(userId, await buildAuditContext(request), { entityType: 'contact', entityLabel: id, reason: 'Blocked save in locked period (contact)' });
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

export async function DELETE(request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) return badRequest("Invalid contact id");

  try {
    const txResult = await withTransaction(async (client) => {
      const existingRes = await client.query<Record<string, unknown>>(
        `SELECT * FROM accounting_contacts
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
         FOR UPDATE`,
        [id, userId]
      );
      if (!existingRes.rows[0]) {
        return { error: "Contact not found", status: 404 as const };
      }
      if (existingRes.rows[0].is_walk_in) {
        return { error: "Walk-in customer cannot be deleted", status: 409 as const };
      }

      // Check for invoices, payments, or non-opening-balance ledger lines
      const [invCheck, payCheck, expCheck, ledgerCheck] = await Promise.all([
        client.query<{ id: string }>(
          `SELECT id FROM accounting_invoices
           WHERE contact_id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
          [id, userId]
        ),
        client.query<{ id: string }>(
          `SELECT id FROM accounting_payments
           WHERE contact_id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
          [id, userId]
        ),
        client.query<{ id: string }>(
          `SELECT id FROM accounting_expenses
           WHERE vendor_id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1`,
          [id, userId]
        ),
        client.query<{ id: string }>(
          `SELECT l.id
           FROM accounting_ledger_lines l
           INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
           WHERE l.contact_id = $1
             AND l.user_id = $2
             AND NOT (
               e.source_id = $1
               AND (e.source_type = 'opening_balance' OR e.source_type = 'reversal')
             )
           LIMIT 1`,
          [id, userId]
        ),
      ]);

      if (
        invCheck.rows[0] ||
        payCheck.rows[0] ||
        expCheck.rows[0] ||
        ledgerCheck.rows[0]
      ) {
        return {
          error: "This contact has transactions. Deactivate it instead.",
          status: 409 as const,
        };
      }

      const entryDate = await getOpeningBalanceDate(client, userId);
      await repostSource(client, {
        userId,
        sourceType: "opening_balance",
        sourceId: id,
        newPosting: null,
        reversalDate: entryDate,
      });

      await client.query(
        `UPDATE accounting_contacts
         SET deleted_at = NOW(), updated_at = NOW()
         WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL`,
        [id, userId]
      );

      await recordAudit(client, { userId, actor: await buildAuditContext(request), action: "contact.delete", entityType: "contact", entityId: id, entityLabel: String(existingRes.rows[0].name ?? id), before: { ...existingRes.rows[0] }, summary: `Contact ${String(existingRes.rows[0].name ?? id)} deleted` });
      return { ok: true as const };
    });

    if ("error" in txResult) {
      return NextResponse.json(
        { success: false, error: txResult.error },
        { status: txResult.status }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    if (err instanceof PeriodLockedError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 409 });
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
