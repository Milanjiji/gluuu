"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import type { PublicStoreProduct } from "@/lib/store/store-math";
import { fromPaise, mulPaise, sumPaise } from "@/lib/accounting/money";
import { isFractionalUnit } from "@/lib/store/store-orders-math";

export interface PublicCartItem {
  itemId: string;
  name: string;
  unit: string;
  pricePaise: number;
  imageUrl: string | null;
  quantity: number;
}

interface OrderSuccessData {
  orderNumber: string;
  publicToken: string;
  totalFormatted: string;
  paymentMethod: "cod" | "upi";
  upiId: string | null;
  paymentInstructions: string | null;
  orderNote: string | null;
}

export interface PublicStoreInteractiveProps {
  slug: string;
  storeName: string;
  ordersEnabled: boolean;
  codEnabled: boolean;
  upiEnabled: boolean;
  minOrderPaise: number;
  products: PublicStoreProduct[];
  children: (helpers: {
    getQty: (itemId: string) => number;
    addItem: (p: PublicStoreProduct) => void;
    updateQty: (itemId: string, nextQty: number) => void;
  }) => React.ReactNode;
}

function storageKey(slug: string): string {
  return `gluuu_cart:${slug}`;
}

export function PublicStoreInteractive({
  slug,
  storeName,
  ordersEnabled,
  codEnabled,
  upiEnabled,
  minOrderPaise,
  products,
  children,
}: PublicStoreInteractiveProps) {
  const [cart, setCart] = useState<PublicCartItem[]>([]);
  const [hydrated, setHydrated] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [step, setStep] = useState<"cart" | "checkout" | "success">("cart");

  // Checkout form state
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [city, setCity] = useState("");
  const [pincode, setPincode] = useState("");
  const [note, setNote] = useState("");
  const [website, setWebsite] = useState(""); // honeypot
  const [paymentMethod, setPaymentMethod] = useState<"cod" | "upi">(
    codEnabled ? "cod" : "upi"
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<OrderSuccessData | null>(null);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (!ordersEnabled || !slug) {
        setHydrated(true);
        return;
      }
      try {
        const raw = window.localStorage.getItem(storageKey(slug));
        if (raw) {
          const parsed = JSON.parse(raw) as PublicCartItem[];
          if (Array.isArray(parsed)) {
            // Sync with current catalog items so deleted/hidden items drop out
            const prodMap = new Map(products.map((p) => [p.id, p]));
            const valid = parsed
              .filter((c) => c && typeof c.itemId === "string" && prodMap.has(c.itemId) && c.quantity > 0)
              .map((c) => {
                const p = prodMap.get(c.itemId)!;
                return {
                  itemId: p.id,
                  name: p.name,
                  unit: p.unit,
                  pricePaise: p.pricePaise,
                  imageUrl: p.imageUrl,
                  quantity: c.quantity,
                };
              });
            setCart(valid);
          }
        }
      } catch {
        // Ignore storage errors
      } finally {
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, [slug, ordersEnabled, products]);

  useEffect(() => {
    if (!hydrated || !ordersEnabled || !slug) return;
    try {
      window.localStorage.setItem(storageKey(slug), JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart, hydrated, ordersEnabled, slug]);

  const getQty = useCallback(
    (itemId: string) => cart.find((c) => c.itemId === itemId)?.quantity ?? 0,
    [cart]
  );

  const addItem = useCallback((p: PublicStoreProduct) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.itemId === p.id);
      if (existing) {
        const nextQty = isFractionalUnit(p.unit)
          ? Math.round((existing.quantity + 1) * 1000) / 1000
          : Math.min(99, existing.quantity + 1);
        return prev.map((c) => (c.itemId === p.id ? { ...c, quantity: nextQty } : c));
      }
      return [
        ...prev,
        {
          itemId: p.id,
          name: p.name,
          unit: p.unit,
          pricePaise: p.pricePaise,
          imageUrl: p.imageUrl,
          quantity: 1,
        },
      ];
    });
  }, []);

  const updateQty = useCallback((itemId: string, nextQty: number) => {
    setCart((prev) => {
      if (!Number.isFinite(nextQty) || nextQty <= 0) {
        return prev.filter((c) => c.itemId !== itemId);
      }
      return prev.map((c) => {
        if (c.itemId !== itemId) return c;
        const clamped = isFractionalUnit(c.unit)
          ? Math.min(999, Math.round(nextQty * 1000) / 1000)
          : Math.min(99, Math.max(1, Math.round(nextQty)));
        return { ...c, quantity: clamped };
      });
    });
  }, []);

  const lineTotals = useMemo(
    () =>
      cart.map((c) => ({
        ...c,
        lineTotalPaise: mulPaise(c.pricePaise, c.quantity, 3),
      })),
    [cart]
  );

  const totalPaise = useMemo(
    () => sumPaise(lineTotals.map((l) => l.lineTotalPaise)),
    [lineTotals]
  );

  const totalItemCount = useMemo(
    () => cart.reduce((acc, c) => acc + (isFractionalUnit(c.unit) ? 1 : c.quantity), 0),
    [cart]
  );

  const belowMinimum = minOrderPaise > 0 && totalPaise < minOrderPaise;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (cart.length === 0) {
      setErrorMsg("Your cart is empty.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/store/${encodeURIComponent(slug)}/orders`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_email: customerEmail || null,
          shipping_address: shippingAddress,
          city: city || null,
          pincode: pincode || null,
          note: note || null,
          payment_method: paymentMethod,
          items: cart.map((c) => ({ item_id: c.itemId, quantity: c.quantity })),
          website,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        orderNumber?: string;
        publicToken?: string;
        totalFormatted?: string;
        paymentMethod?: "cod" | "upi";
        upiId?: string | null;
        paymentInstructions?: string | null;
        orderNote?: string | null;
      };
      if (!res.ok || !data.success || !data.orderNumber || !data.publicToken) {
        setErrorMsg(data.error || "Could not place order. Please check your details.");
        return;
      }

      setSuccessData({
        orderNumber: data.orderNumber,
        publicToken: data.publicToken,
        totalFormatted: data.totalFormatted || fromPaise(totalPaise),
        paymentMethod: data.paymentMethod || paymentMethod,
        upiId: data.upiId ?? null,
        paymentInstructions: data.paymentInstructions ?? null,
        orderNote: data.orderNote ?? null,
      });
      setCart([]);
      setStep("success");
    } catch {
      setErrorMsg("Network error while placing your order. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const openCart = () => {
    setErrorMsg(null);
    setStep("cart");
    setDrawerOpen(true);
  };

  return (
    <>
      {children({ getQty, addItem, updateQty })}

      {ordersEnabled && cart.length > 0 && !drawerOpen ? (
        <div className="fixed bottom-5 right-5 z-40">
          <button
            type="button"
            onClick={openCart}
            className="px-4 py-3 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white border border-[#6B5B7B] shadow-lg flex items-center gap-3 text-xs font-medium cursor-pointer transition-colors"
          >
            <ShoppingBag className="w-4 h-4 text-[#F2C14E]" />
            <span>
              Cart ({totalItemCount}) • ₹{fromPaise(totalPaise)}
            </span>
            <span className="px-2 py-0.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-semibold">
              Checkout
            </span>
          </button>
        </div>
      ) : null}

      {ordersEnabled && drawerOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
          <div className="w-full max-w-md bg-white h-full flex flex-col border-l border-[#E3E0E8] shadow-xl">
            <div className="px-5 py-4 border-b border-[#E3E0E8] flex items-center justify-between bg-[#F8F7F9]">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#6B5B7B]">
                  {storeName}
                </p>
                <h2 className="text-sm font-semibold text-[#28282E]">
                  {step === "cart"
                    ? "Your Cart"
                    : step === "checkout"
                    ? "Checkout"
                    : "Order Placed"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-[2px] border border-[#E3E0E8] hover:border-[#6B5B7B] text-[#28282E] cursor-pointer"
                aria-label="Close cart"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {step === "cart" ? (
                lineTotals.length === 0 ? (
                  <div className="text-center py-12 space-y-2">
                    <ShoppingBag className="w-8 h-8 text-[#6B5B7B]/40 mx-auto" />
                    <p className="text-xs text-[#6B5B7B]">Your cart is empty.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {lineTotals.map((item) => (
                      <div
                        key={item.itemId}
                        className="p-3 rounded-[2px] border border-[#E3E0E8] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-[#28282E] truncate">
                            {item.name}
                          </p>
                          <p className="text-[11px] font-mono text-[#6B5B7B]">
                            ₹{fromPaise(item.pricePaise)} / {item.unit}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => updateQty(item.itemId, item.quantity - 1)}
                            className="p-1 rounded-[2px] border border-[#E3E0E8] hover:border-[#6B5B7B] text-[#28282E] cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="w-10 text-center text-xs font-mono text-[#28282E]">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQty(item.itemId, item.quantity + 1)}
                            className="p-1 rounded-[2px] border border-[#E3E0E8] hover:border-[#6B5B7B] text-[#28282E] cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => updateQty(item.itemId, 0)}
                            className="p-1 rounded-[2px] text-rose-600 hover:bg-rose-50 cursor-pointer ml-1"
                            aria-label="Remove item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="w-20 text-right text-xs font-mono font-semibold text-[#28282E]">
                          ₹{fromPaise(item.lineTotalPaise)}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : step === "checkout" ? (
                <form id="store-checkout-form" onSubmit={handlePlaceOrder} className="space-y-4">
                  {errorMsg ? (
                    <div className="p-3 rounded-[2px] bg-rose-50 border border-rose-200 text-xs text-rose-700">
                      {errorMsg}
                    </div>
                  ) : null}

                  {/* Honeypot field */}
                  <div className="hidden" aria-hidden="true">
                    <label>
                      Website
                      <input
                        type="text"
                        name="website"
                        tabIndex={-1}
                        autoComplete="off"
                        value={website}
                        onChange={(e) => setWebsite(e.target.value)}
                      />
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#28282E] mb-1">
                      Full name *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Your name"
                      className="w-full px-3 py-2 text-xs rounded-[2px] border border-[#E3E0E8] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#28282E] mb-1">
                      Phone / WhatsApp number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full px-3 py-2 text-xs rounded-[2px] border border-[#E3E0E8] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#28282E] mb-1">
                      Email (optional)
                    </label>
                    <input
                      type="email"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3 py-2 text-xs rounded-[2px] border border-[#E3E0E8] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#28282E] mb-1">
                      Delivery address *
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      placeholder="House / shop no., street, landmark"
                      className="w-full px-3 py-2 text-xs rounded-[2px] border border-[#E3E0E8] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#28282E] mb-1">
                        City
                      </label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-[2px] border border-[#E3E0E8] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#28282E] mb-1">
                        Pincode
                      </label>
                      <input
                        type="text"
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-[2px] border border-[#E3E0E8] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#28282E] mb-1">
                      Order note (optional)
                    </label>
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Delivery instructions"
                      className="w-full px-3 py-2 text-xs rounded-[2px] border border-[#E3E0E8] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#28282E] mb-1.5">
                      Payment method *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {codEnabled ? (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("cod")}
                          className={`px-3 py-2 rounded-[2px] border text-xs font-medium cursor-pointer text-left ${
                            paymentMethod === "cod"
                              ? "border-[#6B5B7B] bg-[#F4F0F7] text-[#28282E]"
                              : "border-[#E3E0E8] text-[#555562]"
                          }`}
                        >
                          Cash on Delivery
                        </button>
                      ) : null}
                      {upiEnabled ? (
                        <button
                          type="button"
                          onClick={() => setPaymentMethod("upi")}
                          className={`px-3 py-2 rounded-[2px] border text-xs font-medium cursor-pointer text-left ${
                            paymentMethod === "upi"
                              ? "border-[#6B5B7B] bg-[#F4F0F7] text-[#28282E]"
                              : "border-[#E3E0E8] text-[#555562]"
                          }`}
                        >
                          UPI Transfer
                        </button>
                      ) : null}
                    </div>
                  </div>
                </form>
              ) : successData ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E] space-y-2">
                    <div className="flex items-center gap-2 text-[#28282E] font-semibold text-sm">
                      <CheckCircle2 className="w-4 h-4 text-[#6B5B7B]" />
                      <span>Order {successData.orderNumber} received</span>
                    </div>
                    <p className="text-xs text-[#555562]">
                      Total: <span className="font-mono font-semibold text-[#28282E]">₹{successData.totalFormatted}</span>
                    </p>
                  </div>

                  {successData.paymentMethod === "upi" && successData.upiId ? (
                    <div className="p-4 rounded-[2px] border border-[#E3E0E8] bg-[#F8F7F9] space-y-1.5">
                      <p className="text-xs font-semibold text-[#28282E]">UPI Payment Details</p>
                      <p className="text-xs text-[#555562]">
                        UPI ID: <span className="font-mono font-semibold text-[#28282E]">{successData.upiId}</span>
                      </p>
                      {successData.paymentInstructions ? (
                        <p className="text-xs text-[#555562]">{successData.paymentInstructions}</p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="p-4 rounded-[2px] border border-[#E3E0E8] space-y-1.5">
                    <p className="text-xs font-semibold text-[#28282E]">What happens next</p>
                    <p className="text-xs text-[#555562]">
                      The store will review and confirm your order shortly. You can track your order status anytime using the link below.
                    </p>
                    {successData.orderNote ? (
                      <p className="text-xs text-[#28282E] pt-1 border-t border-[#E3E0E8]">
                        {successData.orderNote}
                      </p>
                    ) : null}
                  </div>

                  <Link
                    href={`/${encodeURIComponent(slug)}/order/${encodeURIComponent(successData.publicToken)}`}
                    className="block w-full text-center px-4 py-2.5 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white text-xs font-medium"
                  >
                    View order status page
                  </Link>
                </div>
              ) : null}
            </div>

            {step !== "success" && lineTotals.length > 0 ? (
              <div className="p-5 border-t border-[#E3E0E8] bg-[#F8F7F9] space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#555562]">Order total</span>
                  <span className="font-mono text-sm font-semibold text-[#28282E]">
                    ₹{fromPaise(totalPaise)}
                  </span>
                </div>
                {belowMinimum ? (
                  <p className="text-[11px] text-amber-700 bg-[#FEF9EC] border border-[#F2C14E] px-2.5 py-1.5 rounded-[2px]">
                    Minimum order amount is ₹{fromPaise(minOrderPaise)}.
                  </p>
                ) : null}

                {step === "cart" ? (
                  <button
                    type="button"
                    disabled={belowMinimum}
                    onClick={() => {
                      setErrorMsg(null);
                      setStep("checkout");
                    }}
                    className="w-full px-4 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] disabled:opacity-50 text-[#28282E] text-xs font-semibold cursor-pointer"
                  >
                    Proceed to checkout
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStep("cart")}
                      className="px-3 py-2.5 rounded-[2px] border border-[#E3E0E8] bg-white text-xs font-medium text-[#28282E] cursor-pointer"
                    >
                      Back
                    </button>
                    <button
                      type="submit"
                      form="store-checkout-form"
                      disabled={submitting || belowMinimum}
                      className="flex-1 px-4 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] disabled:opacity-50 text-[#28282E] text-xs font-semibold cursor-pointer"
                    >
                      {submitting ? "Placing order..." : "Place order"}
                    </button>
                  </div>
                )}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
