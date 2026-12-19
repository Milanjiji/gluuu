import { NextResponse } from "next/server";
import { z } from "zod";
import { buildAuditContext } from "@/lib/accounting/audit";
import { getClientIp, incrementRateLimit } from "@/lib/auth/rate-limit";
import { placePublicStoreOrder, StoreOrderError } from "@/lib/store/store-orders";
import {
  generatePublicOrderToken,
  isHoneypotTriggered,
  normalizeStoreCustomerPhone,
  STORE_ORDER_IP_LIMIT,
  STORE_ORDER_IP_WINDOW_SECONDS,
  STORE_ORDER_MAX_BODY_BYTES,
  STORE_ORDER_MAX_LINES,
  STORE_ORDER_PHONE_LIMIT,
  STORE_ORDER_PHONE_WINDOW_SECONDS,
} from "@/lib/store/store-orders-math";

const placeOrderSchema = z.object({
  customer_name: z.string().trim().min(1, "Name is required").max(120),
  customer_phone: z.string().trim().min(7, "Phone number is required").max(25),
  customer_email: z.string().trim().email("Invalid email address").max(160).nullable().optional().or(z.literal("")),
  shipping_address: z.string().trim().min(3, "Delivery address is required").max(500),
  city: z.string().trim().max(80).nullable().optional(),
  pincode: z.string().trim().max(16).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
  payment_method: z.enum(["cod", "upi"]),
  items: z
    .array(
      z.object({
        item_id: z.string().uuid("Invalid item id"),
        quantity: z.number().finite().positive("Quantity must be greater than zero"),
      })
    )
    .min(1, "Cart is empty")
    .max(STORE_ORDER_MAX_LINES, `Maximum ${STORE_ORDER_MAX_LINES} lines allowed`),
  website: z.string().max(200).optional(), // honeypot
});

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const contentLen = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(contentLen) && contentLen > STORE_ORDER_MAX_BODY_BYTES) {
    return NextResponse.json({ success: false, error: "Request body too large" }, { status: 413 });
  }

  const rawText = await request.text().catch(() => "");
  if (!rawText || Buffer.byteLength(rawText, "utf8") > STORE_ORDER_MAX_BODY_BYTES) {
    return NextResponse.json(
      { success: false, error: rawText ? "Request body too large" : "Invalid request body" },
      { status: rawText ? 413 : 400 }
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  // Honeypot check before DB writes: silently accept-and-drop
  if (body && typeof body === "object" && isHoneypotTriggered((body as Record<string, unknown>).website)) {
    return NextResponse.json(
      {
        success: true,
        orderNumber: "WEB-0",
        publicToken: generatePublicOrderToken(),
        totalPaise: 0,
        totalFormatted: "0.00",
        paymentMethod: "cod",
        upiId: null,
        paymentInstructions: null,
        orderNote: null,
      },
      { status: 201 }
    );
  }

  const parsed = placeOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { success: false, error: parsed.error.issues[0]?.message || "Invalid order details" },
      { status: 400 }
    );
  }

  const phoneChk = normalizeStoreCustomerPhone(parsed.data.customer_phone);
  if (!phoneChk.ok) {
    return NextResponse.json({ success: false, error: phoneChk.error }, { status: 400 });
  }

  const ip = getClientIp(request.headers);
  const ipLimit = await incrementRateLimit(
    `store_order:ip:${ip}`,
    STORE_ORDER_IP_LIMIT,
    STORE_ORDER_IP_WINDOW_SECONDS
  );
  if (!ipLimit.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: `Too many orders from this connection. Please try again in ${ipLimit.retryAfterMinutes} minute(s).`,
      },
      { status: 429 }
    );
  }

  const phoneLimit = await incrementRateLimit(
    `store_order:phone:${phoneChk.digits}`,
    STORE_ORDER_PHONE_LIMIT,
    STORE_ORDER_PHONE_WINDOW_SECONDS
  );
  if (!phoneLimit.allowed) {
    return NextResponse.json(
      {
        success: false,
        error: `Too many orders for this phone number. Please try again in ${phoneLimit.retryAfterMinutes} minute(s).`,
      },
      { status: 429 }
    );
  }

  try {
    const audit = await buildAuditContext(request, "web", null);
    const result = await placePublicStoreOrder({
      slug,
      customer_name: parsed.data.customer_name,
      customer_phone: phoneChk.e164,
      customer_email: parsed.data.customer_email || null,
      shipping_address: parsed.data.shipping_address,
      city: parsed.data.city || null,
      pincode: parsed.data.pincode || null,
      note: parsed.data.note || null,
      payment_method: parsed.data.payment_method,
      items: parsed.data.items,
      audit,
    });
    return NextResponse.json({ success: true, ...result }, { status: 201 });
  } catch (err) {
    if (err instanceof StoreOrderError) {
      return NextResponse.json({ success: false, error: err.message }, { status: err.status });
    }
    console.error("[public/store/orders] POST error:", err);
    return NextResponse.json({ success: false, error: "Failed to place order" }, { status: 500 });
  }
}
