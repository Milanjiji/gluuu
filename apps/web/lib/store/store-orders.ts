import type { PoolClient } from "pg";
import { recordAudit, type AuditContext } from "@/lib/accounting/audit";
import { fromPaise, fromPaiseNumber } from "@/lib/accounting/money";
import {
  changeSalesOrderStatusInTx,
  convertSalesOrderInTx,
  createSalesOrderInTx,
} from "@/lib/accounting/orders";
import { query, withTransaction } from "@/lib/db";
import { normalizeSlug } from "@/lib/store/store-math";
import {
  computeStoreOrderTotals,
  generatePublicOrderToken,
  normalizeStoreCustomerPhone,
  phonesMatch,
  STORE_ORDER_MAX_LINES,
  STORE_ORDER_STATUS_LABELS,
} from "@/lib/store/store-orders-math";

export class StoreOrderError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export type StoreOrderStatus = "new" | "confirmed" | "rejected" | "cancelled" | "invoiced";

export interface StoreOrderLineRecord {
  id: string;
  order_id: string;
  item_id: string;
  name_snapshot: string;
  unit_price_paise: number;
  unit_price_formatted: string;
  quantity: number;
  line_total_paise: number;
  line_total_formatted: string;
  unit?: string;
}

export interface StoreOrderRecord {
  id: string;
  user_id: string;
  order_number: string;
  status: StoreOrderStatus;
  payment_method: "cod" | "upi";
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  shipping_address: string;
  city: string | null;
  pincode: string | null;
  note: string | null;
  subtotal_paise: number;
  subtotal_formatted: string;
  total_paise: number;
  total_formatted: string;
  contact_id: string | null;
  sales_order_id: string | null;
  invoice_id: string | null;
  reject_reason: string | null;
  public_token: string;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
}

export interface StoreOrderDetail extends StoreOrderRecord {
  lines: StoreOrderLineRecord[];
  sales_order_number: string | null;
  sales_order_status: string | null;
  invoice_number: string | null;
  invoice_status: string | null;
  store_slug: string | null;
  store_name: string | null;
}

export interface PublicStoreOrderView {
  orderNumber: string;
  status: StoreOrderStatus;
  statusLabel: string;
  paymentMethod: "cod" | "upi";
  customerName: string;
  shippingAddress: string;
  city: string | null;
  pincode: string | null;
  note: string | null;
  rejectReason: string | null;
  subtotalPaise: number;
  subtotalFormatted: string;
  totalPaise: number;
  totalFormatted: string;
  createdAt: string;
  storeName: string;
  slug: string;
  upiId: string | null;
  paymentInstructions: string | null;
  orderNote: string | null;
  whatsappNumber: string | null;
  lines: Array<{
    id: string;
    name: string;
    quantity: number;
    unitPricePaise: number;
    unitPriceFormatted: string;
    lineTotalPaise: number;
    lineTotalFormatted: string;
  }>;
}

function serializeOrderRow(r: {
  id: string;
  user_id: string;
  order_number: string;
  status: StoreOrderStatus;
  payment_method: "cod" | "upi";
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  shipping_address: string;
  city: string | null;
  pincode: string | null;
  note: string | null;
  subtotal_paise: string | number;
  total_paise: string | number;
  contact_id: string | null;
  sales_order_id: string | null;
  invoice_id: string | null;
  reject_reason: string | null;
  public_token: string;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
}): StoreOrderRecord {
  const subtotalPaise = Number(r.subtotal_paise);
  const totalPaise = Number(r.total_paise);
  return {
    id: r.id,
    user_id: r.user_id,
    order_number: r.order_number,
    status: r.status,
    payment_method: r.payment_method,
    customer_name: r.customer_name,
    customer_phone: r.customer_phone,
    customer_email: r.customer_email,
    shipping_address: r.shipping_address,
    city: r.city,
    pincode: r.pincode,
    note: r.note,
    subtotal_paise: subtotalPaise,
    subtotal_formatted: fromPaise(subtotalPaise),
    total_paise: totalPaise,
    total_formatted: fromPaise(totalPaise),
    contact_id: r.contact_id,
    sales_order_id: r.sales_order_id,
    invoice_id: r.invoice_id,
    reject_reason: r.reject_reason,
    public_token: r.public_token,
    created_at: r.created_at,
    updated_at: r.updated_at,
    confirmed_at: r.confirmed_at,
  };
}

export interface PlacePublicOrderInput {
  slug: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  shipping_address: string;
  city?: string | null;
  pincode?: string | null;
  note?: string | null;
  payment_method: "cod" | "upi";
  items: Array<{ item_id: string; quantity: number }>;
  audit?: AuditContext | null;
  afterWriteHook?: (client: PoolClient, orderId: string) => Promise<void>;
}

export interface PlacePublicOrderResult {
  orderId: string;
  orderNumber: string;
  publicToken: string;
  totalPaise: number;
  totalFormatted: string;
  paymentMethod: "cod" | "upi";
  upiId: string | null;
  paymentInstructions: string | null;
  orderNote: string | null;
}

export async function placePublicStoreOrder(
  input: PlacePublicOrderInput
): Promise<PlacePublicOrderResult> {
  const slug = normalizeSlug(input.slug);
  const phoneCheck = normalizeStoreCustomerPhone(input.customer_phone);
  if (!phoneCheck.ok) {
    throw new StoreOrderError(phoneCheck.error, 400);
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new StoreOrderError("Cart is empty", 400);
  }
  if (input.items.length > STORE_ORDER_MAX_LINES) {
    throw new StoreOrderError(`Order cannot exceed ${STORE_ORDER_MAX_LINES} lines`, 400);
  }

  // Merge duplicate item_ids cleanly while preserving order
  const mergedMap = new Map<string, number>();
  for (const row of input.items) {
    const prevQty = mergedMap.get(row.item_id) ?? 0;
    mergedMap.set(row.item_id, prevQty + row.quantity);
  }
  const uniqueIds = [...mergedMap.keys()];

  return withTransaction(async (client) => {
    const storeRes = await client.query<{
      user_id: string;
      store_name: string;
      slug: string;
      is_published: boolean;
      orders_enabled: boolean;
      cod_enabled: boolean;
      upi_enabled: boolean;
      upi_id: string | null;
      payment_instructions: string | null;
      min_order_paise: string | number;
      order_note: string | null;
      order_next_number: number;
    }>(
      `SELECT s.user_id, s.store_name, s.slug, s.is_published,
              s.orders_enabled, s.cod_enabled, s.upi_enabled, s.upi_id,
              s.payment_instructions, s.min_order_paise, s.order_note,
              s.order_next_number
       FROM store_settings s
       JOIN auth_users u ON u.id = s.user_id AND u.deleted_at IS NULL
       WHERE s.slug = $1
       LIMIT 1
       FOR UPDATE OF s`,
      [slug]
    );
    const store = storeRes.rows[0];
    if (!store || !store.is_published) {
      throw new StoreOrderError("Store not found", 404);
    }
    if (!store.orders_enabled) {
      throw new StoreOrderError("Online ordering is currently disabled for this store.", 403);
    }
    if (input.payment_method === "cod" && !store.cod_enabled) {
      throw new StoreOrderError("Cash on delivery is not enabled for this store.", 400);
    }
    if (input.payment_method === "upi" && !store.upi_enabled) {
      throw new StoreOrderError("UPI payment is not enabled for this store.", 400);
    }

    // Load items strictly scoped to this business; ignore any client price/name
    const itemsRes = await client.query<{
      id: string;
      name: string;
      unit: string;
      sale_price: string | number;
      track_stock: boolean;
      stock_qty: string | number;
      is_active: boolean;
      show_in_store: boolean;
      is_variant_parent: boolean;
      parent_item_id: string | null;
      parent_is_active: boolean | null;
      parent_show_in_store: boolean | null;
    }>(
      `SELECT i.id, i.name, i.unit, i.sale_price, i.track_stock, i.stock_qty,
              i.is_active, i.show_in_store, i.is_variant_parent, i.parent_item_id,
              p.is_active AS parent_is_active, p.show_in_store AS parent_show_in_store
       FROM accounting_items i
       LEFT JOIN accounting_items p ON p.id = i.parent_item_id AND p.deleted_at IS NULL
       WHERE i.id = ANY($1::uuid[]) AND i.user_id = $2 AND i.deleted_at IS NULL`,
      [uniqueIds, store.user_id]
    );
    const itemMap = new Map(itemsRes.rows.map((r) => [r.id, r]));

    const mathInputs = [];
    for (const [itemId, qty] of mergedMap.entries()) {
      const item = itemMap.get(itemId);
      if (!item || !item.is_active || item.is_variant_parent) {
        throw new StoreOrderError("One or more selected items are not available in this store.", 400);
      }
      const isVisible =
        item.show_in_store ||
        (Boolean(item.parent_item_id) && Boolean(item.parent_is_active) && Boolean(item.parent_show_in_store));
      if (!isVisible) {
        throw new StoreOrderError("One or more selected items are not available in this store.", 400);
      }
      if (item.track_stock) {
        const available = Number(item.stock_qty ?? 0);
        if (qty > available) {
          throw new StoreOrderError(`Only ${available} left of ${item.name}`, 400);
        }
      }
      mathInputs.push({
        itemId: item.id,
        name: item.name,
        unit: item.unit || "pcs",
        salePrice: item.sale_price,
        quantity: qty,
      });
    }

    const minOrderPaise = Number(store.min_order_paise ?? 0);
    const totalsRes = computeStoreOrderTotals(mathInputs, { minOrderPaise });
    if (!totalsRes.ok) {
      if (totalsRes.error.includes("minimum order")) {
        throw new StoreOrderError(
          `Minimum order amount is ₹${fromPaise(minOrderPaise)}`,
          400
        );
      }
      throw new StoreOrderError(totalsRes.error, 400);
    }

    const nextNum = Number(store.order_next_number ?? 1);
    const orderNumber = `WEB-${nextNum}`;
    const publicToken = generatePublicOrderToken();

    await client.query(
      `UPDATE store_settings SET order_next_number = $2, updated_at = now() WHERE user_id = $1`,
      [store.user_id, nextNum + 1]
    );

    const ordRes = await client.query<{ id: string }>(
      `INSERT INTO store_orders (
         user_id, order_number, status, payment_method,
         customer_name, customer_phone, customer_email,
         shipping_address, city, pincode, note,
         subtotal_paise, total_paise, public_token
       )
       VALUES ($1,$2,'new',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       RETURNING id`,
      [
        store.user_id,
        orderNumber,
        input.payment_method,
        input.customer_name.trim(),
        phoneCheck.e164,
        input.customer_email?.trim() || null,
        input.shipping_address.trim(),
        input.city?.trim() || null,
        input.pincode?.trim() || null,
        input.note?.trim() || null,
        totalsRes.data.subtotalPaise,
        totalsRes.data.totalPaise,
        publicToken,
      ]
    );
    const orderId = ordRes.rows[0].id;

    // Multi-row insert for order items
    const vals: unknown[] = [];
    const placeholders: string[] = [];
    let idx = 1;
    for (const line of totalsRes.data.lines) {
      placeholders.push(
        `($${idx}, $${idx + 1}, $${idx + 2}, $${idx + 3}, $${idx + 4}, $${idx + 5})`
      );
      vals.push(
        orderId,
        line.itemId,
        line.nameSnapshot,
        line.unitPricePaise,
        line.quantity,
        line.lineTotalPaise
      );
      idx += 6;
    }
    await client.query(
      `INSERT INTO store_order_items (
         order_id, item_id, name_snapshot, unit_price_paise, quantity, line_total_paise
       ) VALUES ${placeholders.join(", ")}`,
      vals
    );

    await recordAudit(client, {
      userId: store.user_id,
      actor: input.audit ?? null,
      source: "web",
      action: "store_order.place",
      entityType: "store_order",
      entityId: orderId,
      entityLabel: orderNumber,
      summary: `Online order ${orderNumber} placed by ${input.customer_name.trim()} (₹${fromPaise(totalsRes.data.totalPaise)})`,
      after: {
        order_number: orderNumber,
        status: "new",
        payment_method: input.payment_method,
        total: fromPaise(totalsRes.data.totalPaise),
        item_count: totalsRes.data.lines.length,
      },
    });

    if (input.afterWriteHook) {
      await input.afterWriteHook(client, orderId);
    }

    return {
      orderId,
      orderNumber,
      publicToken,
      totalPaise: totalsRes.data.totalPaise,
      totalFormatted: fromPaise(totalsRes.data.totalPaise),
      paymentMethod: input.payment_method,
      upiId: input.payment_method === "upi" ? store.upi_id : null,
      paymentInstructions: store.payment_instructions,
      orderNote: store.order_note,
    };
  });
}

export async function getPublicStoreOrderByToken(
  rawSlug: string,
  publicToken: string
): Promise<PublicStoreOrderView | null> {
  const slug = normalizeSlug(rawSlug);
  const token = (publicToken || "").trim();
  if (!slug || token.length < 24) return null;

  const ordRes = await query<{
    id: string;
    order_number: string;
    status: StoreOrderStatus;
    payment_method: "cod" | "upi";
    customer_name: string;
    shipping_address: string;
    city: string | null;
    pincode: string | null;
    note: string | null;
    reject_reason: string | null;
    subtotal_paise: string | number;
    total_paise: string | number;
    created_at: string;
    store_name: string;
    slug: string;
    upi_id: string | null;
    payment_instructions: string | null;
    order_note: string | null;
    whatsapp_number: string | null;
  }>(
    `SELECT o.id, o.order_number, o.status, o.payment_method,
            o.customer_name, o.shipping_address, o.city, o.pincode,
            o.note, o.reject_reason, o.subtotal_paise, o.total_paise, o.created_at,
            s.store_name, s.slug, s.upi_id, s.payment_instructions, s.order_note, s.whatsapp_number
     FROM store_orders o
     JOIN store_settings s ON s.user_id = o.user_id
     JOIN auth_users u ON u.id = s.user_id AND u.deleted_at IS NULL
     WHERE s.slug = $1
       AND s.is_published = true
       AND o.public_token = $2
     LIMIT 1`,
    [slug, token]
  );
  const o = ordRes.rows[0];
  if (!o) return null;

  const linesRes = await query<{
    id: string;
    name_snapshot: string;
    unit_price_paise: string | number;
    quantity: string | number;
    line_total_paise: string | number;
  }>(
    `SELECT id, name_snapshot, unit_price_paise, quantity, line_total_paise
     FROM store_order_items
     WHERE order_id = $1
     ORDER BY id ASC`,
    [o.id]
  );

  const subtotalPaise = Number(o.subtotal_paise);
  const totalPaise = Number(o.total_paise);

  return {
    orderNumber: o.order_number,
    status: o.status,
    statusLabel: STORE_ORDER_STATUS_LABELS[o.status] ?? o.status,
    paymentMethod: o.payment_method,
    customerName: o.customer_name,
    shippingAddress: o.shipping_address,
    city: o.city,
    pincode: o.pincode,
    note: o.note,
    rejectReason: o.reject_reason,
    subtotalPaise,
    subtotalFormatted: fromPaise(subtotalPaise),
    totalPaise,
    totalFormatted: fromPaise(totalPaise),
    createdAt: o.created_at,
    storeName: o.store_name,
    slug: o.slug,
    upiId: o.payment_method === "upi" ? o.upi_id : null,
    paymentInstructions: o.payment_instructions,
    orderNote: o.order_note,
    whatsappNumber: o.whatsapp_number,
    lines: linesRes.rows.map((l) => {
      const unitPricePaise = Number(l.unit_price_paise);
      const lineTotalPaise = Number(l.line_total_paise);
      return {
        id: l.id,
        name: l.name_snapshot,
        quantity: Number(l.quantity),
        unitPricePaise,
        unitPriceFormatted: fromPaise(unitPricePaise),
        lineTotalPaise,
        lineTotalFormatted: fromPaise(lineTotalPaise),
      };
    }),
  };
}

export async function getNewStoreOrdersCount(businessId: string): Promise<number> {
  const res = await query<{ c: number }>(
    `SELECT count(*)::int AS c FROM store_orders WHERE user_id = $1 AND status = 'new'`,
    [businessId]
  );
  return res.rows[0]?.c ?? 0;
}

export async function listStoreOrders(
  businessId: string,
  opts: { status?: string; search?: string; page?: number; pageSize?: number } = {}
): Promise<{
  orders: Array<StoreOrderRecord & { item_count: number }>;
  total: number;
  newCount: number;
}> {
  const page = Math.max(1, opts.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, opts.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const conds: string[] = [`o.user_id = $1`];
  const params: unknown[] = [businessId];
  let idx = 2;

  if (opts.status && opts.status !== "all") {
    conds.push(`o.status = $${idx}`);
    params.push(opts.status);
    idx++;
  }
  if (opts.search && opts.search.trim()) {
    const q = `%${opts.search.trim()}%`;
    conds.push(`(o.order_number ILIKE $${idx} OR o.customer_name ILIKE $${idx} OR o.customer_phone ILIKE $${idx})`);
    params.push(q);
    idx++;
  }
  const where = conds.join(" AND ");

  const countRes = await query<{ total: number }>(
    `SELECT count(*)::int AS total FROM store_orders o WHERE ${where}`,
    params
  );
  const newCount = await getNewStoreOrdersCount(businessId);

  const listRes = await query<
    Parameters<typeof serializeOrderRow>[0] & { item_count: number }
  >(
    `SELECT o.*,
            (SELECT count(*)::int FROM store_order_items oi WHERE oi.order_id = o.id) AS item_count
     FROM store_orders o
     WHERE ${where}
     ORDER BY o.created_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    [...params, pageSize, offset]
  );

  return {
    orders: listRes.rows.map((r) => ({
      ...serializeOrderRow(r),
      item_count: Number(r.item_count ?? 0),
    })),
    total: countRes.rows[0]?.total ?? 0,
    newCount,
  };
}

export async function getStoreOrderDetail(
  businessId: string,
  orderId: string
): Promise<StoreOrderDetail | null> {
  const ordRes = await query<
    Parameters<typeof serializeOrderRow>[0] & {
      sales_order_number: string | null;
      sales_order_status: string | null;
      invoice_number: string | null;
      invoice_status: string | null;
      store_slug: string | null;
      store_name: string | null;
    }
  >(
    `SELECT o.*,
            so.order_number AS sales_order_number,
            so.status AS sales_order_status,
            inv.invoice_number AS invoice_number,
            inv.status AS invoice_status,
            s.slug AS store_slug,
            s.store_name AS store_name
     FROM store_orders o
     LEFT JOIN accounting_sales_orders so ON so.id = o.sales_order_id AND so.deleted_at IS NULL
     LEFT JOIN accounting_invoices inv ON inv.id = o.invoice_id AND inv.deleted_at IS NULL
     LEFT JOIN store_settings s ON s.user_id = o.user_id
     WHERE o.id = $1 AND o.user_id = $2
     LIMIT 1`,
    [orderId, businessId]
  );
  const row = ordRes.rows[0];
  if (!row) return null;

  const linesRes = await query<{
    id: string;
    order_id: string;
    item_id: string;
    name_snapshot: string;
    unit_price_paise: string | number;
    quantity: string | number;
    line_total_paise: string | number;
    unit: string | null;
  }>(
    `SELECT oi.id, oi.order_id, oi.item_id, oi.name_snapshot,
            oi.unit_price_paise, oi.quantity, oi.line_total_paise, i.unit
     FROM store_order_items oi
     LEFT JOIN accounting_items i ON i.id = oi.item_id
     WHERE oi.order_id = $1
     ORDER BY oi.id ASC`,
    [row.id]
  );

  return {
    ...serializeOrderRow(row),
    sales_order_number: row.sales_order_number ?? null,
    sales_order_status: row.sales_order_status ?? null,
    invoice_number: row.invoice_number ?? null,
    invoice_status: row.invoice_status ?? null,
    store_slug: row.store_slug ?? null,
    store_name: row.store_name ?? null,
    lines: linesRes.rows.map((l) => {
      const unitPricePaise = Number(l.unit_price_paise);
      const lineTotalPaise = Number(l.line_total_paise);
      return {
        id: l.id,
        order_id: l.order_id,
        item_id: l.item_id,
        name_snapshot: l.name_snapshot,
        unit_price_paise: unitPricePaise,
        unit_price_formatted: fromPaise(unitPricePaise),
        quantity: Number(l.quantity),
        line_total_paise: lineTotalPaise,
        line_total_formatted: fromPaise(lineTotalPaise),
        unit: l.unit || "pcs",
      };
    }),
  };
}

export async function confirmStoreOrder(
  businessId: string,
  actor: AuditContext | null,
  orderId: string,
  opts: { afterWriteHook?: (client: PoolClient, orderId: string) => Promise<void> } = {}
): Promise<StoreOrderDetail> {
  await withTransaction(async (client) => {
    const ordRes = await client.query<{
      id: string;
      order_number: string;
      status: StoreOrderStatus;
      customer_name: string;
      customer_phone: string;
      customer_email: string | null;
      shipping_address: string;
      city: string | null;
      pincode: string | null;
      note: string | null;
    }>(
      `SELECT id, order_number, status, customer_name, customer_phone, customer_email,
              shipping_address, city, pincode, note
       FROM store_orders
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [orderId, businessId]
    );
    const ord = ordRes.rows[0];
    if (!ord) throw new StoreOrderError("Order not found", 404);
    if (ord.status !== "new") {
      throw new StoreOrderError(`Only new orders can be confirmed (current status: ${ord.status}).`, 400);
    }

    // Find existing active customer by normalized phone, or create one
    const contactsRes = await client.query<{ id: string; phone: string | null }>(
      `SELECT id, phone
       FROM accounting_contacts
       WHERE user_id = $1 AND deleted_at IS NULL AND is_active = true
         AND type IN ('customer', 'both')
         AND phone IS NOT NULL`,
      [businessId]
    );
    let contactId =
      contactsRes.rows.find((c) => phonesMatch(c.phone, ord.customer_phone))?.id ?? null;

    if (!contactId) {
      const fullAddress = [ord.shipping_address, ord.city, ord.pincode]
        .filter((s) => Boolean(s && s.trim()))
        .join(", ");
      const phoneChk = normalizeStoreCustomerPhone(ord.customer_phone);
      const storedPhone = phoneChk.ok ? phoneChk.e164 : ord.customer_phone;
      const cIns = await client.query<{ id: string }>(
        `INSERT INTO accounting_contacts (
           user_id, type, name, email, phone, whatsapp_number,
           reminders_enabled, billing_address, shipping_address, is_active
         )
         VALUES ($1, 'customer', $2, $3, $4, $4, true, $5, $5, true)
         RETURNING id`,
        [businessId, ord.customer_name, ord.customer_email, storedPhone, fullAddress]
      );
      contactId = cIns.rows[0].id;

      await recordAudit(client, {
        userId: businessId,
        actor,
        action: "contact.create",
        entityType: "contact",
        entityId: contactId,
        entityLabel: ord.customer_name,
        summary: `Created customer ${ord.customer_name} from online order ${ord.order_number}`,
        after: {
          type: "customer",
          name: ord.customer_name,
          phone: storedPhone,
        },
      });
    }

    const linesRes = await client.query<{
      item_id: string;
      name_snapshot: string;
      unit_price_paise: string | number;
      quantity: string | number;
      gst_rate: string | number | null;
      hsn_code: string | null;
    }>(
      `SELECT oi.item_id, oi.name_snapshot, oi.unit_price_paise, oi.quantity,
              i.gst_rate, i.hsn_code
       FROM store_order_items oi
       JOIN accounting_items i ON i.id = oi.item_id
       WHERE oi.order_id = $1
       ORDER BY oi.id ASC`,
      [ord.id]
    );
    if (linesRes.rows.length === 0) {
      throw new StoreOrderError("Order has no items", 400);
    }

    const soResult = await createSalesOrderInTx(client, {
      userId: businessId,
      audit: actor,
      data: {
        contact_id: contactId,
        reference: ord.order_number,
        discount: 0,
        discount_type: "flat",
        notes: ord.note ?? `Online store order ${ord.order_number}`,
        lines: linesRes.rows.map((l) => ({
          item_id: l.item_id,
          description: l.name_snapshot,
          hsn_code: l.hsn_code ?? null,
          quantity: Number(l.quantity),
          unit_price: fromPaiseNumber(Number(l.unit_price_paise)),
          gst_rate: Number(l.gst_rate ?? 0),
        })),
      },
    });
    if ("error" in soResult) {
      throw new StoreOrderError(soResult.error, soResult.status);
    }
    const salesOrderId = String(soResult.order.id);

    const statusRes = await changeSalesOrderStatusInTx(client, {
      userId: businessId,
      orderId: salesOrderId,
      status: "confirmed",
      audit: actor,
    });
    if ("error" in statusRes) {
      throw new StoreOrderError(statusRes.error, statusRes.status);
    }

    await client.query(
      `UPDATE store_orders
       SET status = 'confirmed',
           contact_id = $3,
           sales_order_id = $4,
           confirmed_at = now(),
           updated_at = now()
       WHERE id = $1 AND user_id = $2`,
      [ord.id, businessId, contactId, salesOrderId]
    );

    await recordAudit(client, {
      userId: businessId,
      actor,
      action: "store_order.confirm",
      entityType: "store_order",
      entityId: ord.id,
      entityLabel: ord.order_number,
      summary: `Confirmed online order ${ord.order_number}`,
      before: { status: "new" },
      after: { status: "confirmed", contact_id: contactId, sales_order_id: salesOrderId },
    });

    if (opts.afterWriteHook) {
      await opts.afterWriteHook(client, ord.id);
    }
  });

  const detail = await getStoreOrderDetail(businessId, orderId);
  if (!detail) throw new StoreOrderError("Order not found", 404);
  return detail;
}

export async function createInvoiceFromStoreOrder(
  businessId: string,
  actor: AuditContext | null,
  orderId: string,
  opts: {
    issueDate?: string;
    afterWriteHook?: (client: PoolClient, invoiceId: string) => Promise<void>;
  } = {}
): Promise<StoreOrderDetail> {
  await withTransaction(async (client) => {
    const ordRes = await client.query<{
      id: string;
      order_number: string;
      status: StoreOrderStatus;
      sales_order_id: string | null;
    }>(
      `SELECT id, order_number, status, sales_order_id
       FROM store_orders
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [orderId, businessId]
    );
    const ord = ordRes.rows[0];
    if (!ord) throw new StoreOrderError("Order not found", 404);
    if (ord.status !== "confirmed" || !ord.sales_order_id) {
      throw new StoreOrderError("Only confirmed orders can be invoiced.", 400);
    }

    const soLinesRes = await client.query<{ id: string; quantity: string }>(
      `SELECT id, quantity::text AS quantity
       FROM accounting_sales_order_items
       WHERE sales_order_id = $1 AND deleted_at IS NULL
       ORDER BY sort_order ASC`,
      [ord.sales_order_id]
    );
    if (soLinesRes.rows.length === 0) {
      throw new StoreOrderError("Linked sales order has no items.", 400);
    }

    const converted = await convertSalesOrderInTx(client, {
      userId: businessId,
      orderId: ord.sales_order_id,
      issueDate: opts.issueDate,
      status: "sent",
      lines: soLinesRes.rows.map((l) => ({
        order_item_id: l.id,
        quantity: Number(l.quantity),
      })),
      afterWriteHook: opts.afterWriteHook,
      audit: actor,
    });
    if ("error" in converted) {
      throw new StoreOrderError(converted.error, converted.status);
    }
    const invoiceId = String(converted.invoice.id);

    await client.query(
      `UPDATE store_orders
       SET status = 'invoiced',
           invoice_id = $3,
           updated_at = now()
       WHERE id = $1 AND user_id = $2`,
      [ord.id, businessId, invoiceId]
    );

    await recordAudit(client, {
      userId: businessId,
      actor,
      action: "store_order.invoice",
      entityType: "store_order",
      entityId: ord.id,
      entityLabel: ord.order_number,
      summary: `Created invoice for online order ${ord.order_number}`,
      before: { status: "confirmed" },
      after: { status: "invoiced", invoice_id: invoiceId },
    });
  });

  const detail = await getStoreOrderDetail(businessId, orderId);
  if (!detail) throw new StoreOrderError("Order not found", 404);
  return detail;
}

export async function rejectStoreOrder(
  businessId: string,
  actor: AuditContext | null,
  orderId: string,
  reason: string
): Promise<StoreOrderDetail> {
  const cleanReason = reason.trim();
  if (!cleanReason) {
    throw new StoreOrderError("Rejection reason is required.", 400);
  }
  await withTransaction(async (client) => {
    const ordRes = await client.query<{
      id: string;
      order_number: string;
      status: StoreOrderStatus;
    }>(
      `SELECT id, order_number, status
       FROM store_orders
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [orderId, businessId]
    );
    const ord = ordRes.rows[0];
    if (!ord) throw new StoreOrderError("Order not found", 404);
    if (ord.status !== "new") {
      throw new StoreOrderError("Only new orders can be rejected.", 400);
    }

    await client.query(
      `UPDATE store_orders
       SET status = 'rejected',
           reject_reason = $3,
           updated_at = now()
       WHERE id = $1 AND user_id = $2`,
      [ord.id, businessId, cleanReason]
    );

    await recordAudit(client, {
      userId: businessId,
      actor,
      action: "store_order.reject",
      entityType: "store_order",
      entityId: ord.id,
      entityLabel: ord.order_number,
      summary: `Rejected online order ${ord.order_number}: ${cleanReason}`,
      before: { status: "new" },
      after: { status: "rejected", reject_reason: cleanReason },
    });
  });

  const detail = await getStoreOrderDetail(businessId, orderId);
  if (!detail) throw new StoreOrderError("Order not found", 404);
  return detail;
}

export async function cancelStoreOrder(
  businessId: string,
  actor: AuditContext | null,
  orderId: string
): Promise<StoreOrderDetail> {
  await withTransaction(async (client) => {
    const ordRes = await client.query<{
      id: string;
      order_number: string;
      status: StoreOrderStatus;
      sales_order_id: string | null;
    }>(
      `SELECT id, order_number, status, sales_order_id
       FROM store_orders
       WHERE id = $1 AND user_id = $2
       FOR UPDATE`,
      [orderId, businessId]
    );
    const ord = ordRes.rows[0];
    if (!ord) throw new StoreOrderError("Order not found", 404);
    if (ord.status === "invoiced") {
      throw new StoreOrderError("Invoiced orders must be managed from the invoice.", 400);
    }
    if (ord.status !== "new" && ord.status !== "confirmed") {
      throw new StoreOrderError(`Cannot cancel order with status "${ord.status}".`, 400);
    }

    if (ord.status === "confirmed" && ord.sales_order_id) {
      const soCancel = await changeSalesOrderStatusInTx(client, {
        userId: businessId,
        orderId: ord.sales_order_id,
        status: "cancelled",
        audit: actor,
      });
      if ("error" in soCancel) {
        throw new StoreOrderError(soCancel.error, soCancel.status);
      }
    }

    await client.query(
      `UPDATE store_orders
       SET status = 'cancelled',
           updated_at = now()
       WHERE id = $1 AND user_id = $2`,
      [ord.id, businessId]
    );

    await recordAudit(client, {
      userId: businessId,
      actor,
      action: "store_order.cancel",
      entityType: "store_order",
      entityId: ord.id,
      entityLabel: ord.order_number,
      summary: `Cancelled online order ${ord.order_number}`,
      before: { status: ord.status },
      after: { status: "cancelled" },
    });
  });

  const detail = await getStoreOrderDetail(businessId, orderId);
  if (!detail) throw new StoreOrderError("Order not found", 404);
  return detail;
}
