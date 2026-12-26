"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeftRight,
  Barcode,
  CheckCircle2,
  CreditCard,
  FileText,
  History,
  Loader2,
  Lock,
  MessageCircle,
  Minus,
  PauseCircle,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Scissors,
  Search,
  ShoppingCart,
  Tag,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from "lucide-react";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import { computeInvoicePaise } from "@/lib/accounting/invoice-math";
import { fromPaise, fromPaiseNumber, toPaise } from "@/lib/accounting/money";
import { buildWhatsAppLink } from "@/lib/accounting/reminders-math";
import { validatePosTenders, type PosPaymentMethod } from "@/lib/accounting/pos-math";
import type { PosItemSummary } from "@/lib/accounting/pos";

interface PosSession {
  id: string;
  opening_cash_paise: number;
  opened_at: string;
  status: "open" | "closed";
}

interface CartLine {
  item: PosItemSummary;
  quantity: number;
  unitPricePaise: number;
}

interface PosCustomer {
  id: string;
  name: string;
  phone: string | null;
  is_walk_in: boolean;
}

interface HeldBill {
  id: string;
  label: string;
  cart: Array<{ itemId: string; quantity: number; unitPricePaise?: number | null }>;
  customer_contact_id: string | null;
  customer_name: string | null;
  created_at: string;
}

interface SessionSale {
  id: string;
  invoice_number: string;
  status: string;
  total: string | number;
  amount_paid: string | number;
  customer_name: string;
  is_walk_in: boolean;
  created_at: string;
}

interface PastPosSession {
  id: string;
  status: "open" | "closed";
  opened_at: string;
  closed_at: string | null;
  opened_by_name: string;
  sales_count: number;
  total_sales_paise: number;
}

interface CompletedSaleReceipt {
  invoice: {
    id: string;
    invoice_number: string;
    total_paise: number;
    subtotal_paise: number;
    tax_total_paise: number;
    amount_paid_paise: number;
    status: string;
  };
  payments: Array<{ id: string; method: string; amount_paise: number }>;
  changeDuePaise: number;
  warnings: Array<{ item_id: string; item_name: string; available: number; requested: number; message: string }>;
  linesSnapshot: Array<{
    name: string;
    quantity: number;
    unitPricePaise: number;
    mrpPaise?: number | null;
    serials?: string[];
    warrantyMonths?: number | null;
    jewelleryMeta?: string | null;
  }>;
  customerPhone: string | null;
  customerName?: string | null;
  contractorName?: string | null;
  siteAddress?: string | null;
  oldGoldSummary?: string | null;
  giftNote?: string | null;
  rxSummary?: string | null;
  createdAt?: string;
  businessName?: string;
  isHistorical?: boolean;
}

export function PosBillingWorkspace() {
  const { role, storeType, fssaiNumber } = useActiveBusinessRole();
  const isApparel = storeType === "apparel";
  const isGrocery = storeType === "grocery";
  const isElectronics = storeType === "electronics";
  const isHardware = storeType === "hardware";
  const isJewellery = storeType === "jewellery";
  const isBookstore = storeType === "bookstore";
  const isRestaurant = storeType === "restaurant";
  const isPharmacy = storeType === "pharmacy";
  const isServices = storeType === "services";
  const isWholesale = storeType === "wholesale";
  const isBakery = storeType === "bakery";
  const canBilling = role === "owner" || role === "accountant" || role === "cashier";
  const canDiscountOrPrice = role === "owner" || role === "accountant";

  const [salespersonName, setSalespersonName] = useState("");
  const [serialMap, setSerialMap] = useState<Record<string, string>>({});
  const [availableSerials, setAvailableSerials] = useState<
    Array<{ id: string; item_id: string; serial_number: string }>
  >([]);
  const [tradeInDevice, setTradeInDevice] = useState("");
  const [tradeInSerial, setTradeInSerial] = useState("");
  const [tradeInValue, setTradeInValue] = useState("");
  const [calcSqft, setCalcSqft] = useState("");
  const [calcPerBox, setCalcPerBox] = useState("16");
  const [contractorName, setContractorName] = useState("");
  const [contractorCommPct, setContractorCommPct] = useState("2");
  const [siteAddress, setSiteAddress] = useState("");
  const [siteVehicle, setSiteVehicle] = useState("");
  const [oldGoldDesc, setOldGoldDesc] = useState("");
  const [oldGoldWeight, setOldGoldWeight] = useState("");
  const [oldGoldPurity, setOldGoldPurity] = useState("22K");
  const [oldGoldValue, setOldGoldValue] = useState("");
  const [giftNote, setGiftNote] = useState("");
  const [voucherCode, setVoucherCode] = useState("");
  const [voucherAmount, setVoucherAmount] = useState("");
  const [orderType, setOrderType] = useState<"dine_in" | "takeaway" | "delivery">("dine_in");
  const [tableName, setTableName] = useState("");
  const [kitchenNote, setKitchenNote] = useState("");
  const [sendingKot, setSendingKot] = useState(false);
  const [doctorName, setDoctorName] = useState("");
  const [patientName, setPatientName] = useState("");
  const [prescriptionNo, setPrescriptionNo] = useState("");
  const [metalRates, setMetalRates] = useState<{
    gold24k: number | null;
    gold22k: number | null;
    gold18k: number | null;
    silverGram: number | null;
  } | null>(null);
  const [exchangeOpen, setExchangeOpen] = useState(false);
  const [exReturnedId, setExReturnedId] = useState("");
  const [exReplacementId, setExReplacementId] = useState("");
  const [exQty, setExQty] = useState("1");
  const [exNote, setExNote] = useState("");
  const [exSaving, setExSaving] = useState(false);
  const [exMessage, setExMessage] = useState<string | null>(null);

  const [alterationsOpen, setAlterationsOpen] = useState(false);
  const [alterations, setAlterations] = useState<
    Array<{
      id: string;
      slip_number: string;
      customer_name: string;
      customer_phone: string | null;
      item_name: string;
      instructions: string;
      due_date: string | null;
      status: "pending" | "ready" | "delivered";
    }>
  >([]);
  const [altCustomer, setAltCustomer] = useState("");
  const [altPhone, setAltPhone] = useState("");
  const [altItem, setAltItem] = useState("");
  const [altInstructions, setAltInstructions] = useState("");
  const [altDueDate, setAltDueDate] = useState("");
  const [altSaving, setAltSaving] = useState(false);

  const [apparelPromos, setApparelPromos] = useState<
    Array<{
      id: string;
      name: string;
      promo_type: "percent_off" | "buy_x_get_y";
      discount_percent: number;
      buy_qty: number;
      get_qty: number;
    }>
  >([]);

  const [session, setSession] = useState<PosSession | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [openingCashRupees, setOpeningCashRupees] = useState("0");
  const [openingSubmitting, setOpeningSubmitting] = useState(false);

  const [items, setItems] = useState<PosItemSummary[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [barcodeInput, setBarcodeInput] = useState("");

  const [cart, setCart] = useState<CartLine[]>([]);
  const [discountStr, setDiscountStr] = useState("0");
  const [discountType, setDiscountType] = useState<"flat" | "percent">("flat");
  const [selectedCustomer, setSelectedCustomer] = useState<PosCustomer | null>(null);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  // Pay modal state
  const [payOpen, setPayOpen] = useState(false);
  const [tenders, setTenders] = useState<Array<{ method: PosPaymentMethod; amountRupees: string; reference: string }>>([
    { method: "cash", amountRupees: "", reference: "" },
  ]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerResults, setCustomerResults] = useState<PosCustomer[]>([]);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickCustName, setQuickCustName] = useState("");
  const [quickCustPhone, setQuickCustPhone] = useState("");
  const [submittingSale, setSubmittingSale] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");

  // Receipt modal
  const [receipt, setReceipt] = useState<CompletedSaleReceipt | null>(null);
  const [printStyle, setPrintStyle] = useState<"thermal" | "a4">("thermal");

  // Holds & Sales & Close Day drawers
  const [holdsOpen, setHoldsOpen] = useState(false);
  const [holds, setHolds] = useState<HeldBill[]>([]);
  const [salesOpen, setSalesOpen] = useState(false);
  const [salesTab, setSalesTab] = useState<"session" | "all" | "sessions">("session");
  const [sales, setSales] = useState<SessionSale[]>([]);
  const [salesLoading, setSalesLoading] = useState(false);
  const [salesSearch, setSalesSearch] = useState("");
  const [salesPage, setSalesPage] = useState(1);
  const [salesTotalPages, setSalesTotalPages] = useState(1);
  const [salesTotal, setSalesTotal] = useState(0);
  const [filterSessionId, setFilterSessionId] = useState<string | null>(null);
  const [filterSessionLabel, setFilterSessionLabel] = useState<string | null>(null);
  const [pastSessions, setPastSessions] = useState<PastPosSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsPage, setSessionsPage] = useState(1);
  const [sessionsTotalPages, setSessionsTotalPages] = useState(1);
  const [sessionsTotal, setSessionsTotal] = useState(0);
  const [loadingReceiptId, setLoadingReceiptId] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<SessionSale | null>(null);
  const [voidReason, setVoidReason] = useState("");

  const [closeOpen, setCloseOpen] = useState(false);
  const [countedCashRupees, setCountedCashRupees] = useState("0");
  const [closeNotes, setCloseNotes] = useState("");
  const [closeResult, setCloseResult] = useState<{
    report: {
      expectedCashFormatted: string;
      totalSalesFormatted: string;
      salesCount: number;
      voidCount: number;
      totalsByMethod: { cash_formatted: string; upi_formatted: string; card_formatted: string };
      session: { counted_cash_paise: number | null; difference_paise: number | null };
    };
    warnings: string[];
  } | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Price override with Manager MPIN
  const [verifiedMpin, setVerifiedMpin] = useState<string | null>(null);
  const [overrideTarget, setOverrideTarget] = useState<CartLine | null>(null);
  const [overridePriceStr, setOverridePriceStr] = useState("");
  const [overrideMpinInput, setOverrideMpinInput] = useState("");
  const [overrideBusy, setOverrideBusy] = useState(false);
  const [overrideError, setOverrideError] = useState<string | null>(null);

  // Staff-pocket change reimbursement
  const [changeSource, setChangeSource] = useState<"drawer" | "staff">("drawer");
  const [changeStaffName, setChangeStaffName] = useState("");
  const [staffChangeOpen, setStaffChangeOpen] = useState(false);
  const [staffChanges, setStaffChanges] = useState<
    Array<{
      id: string;
      invoice_number: string | null;
      staff_name: string;
      amount_paise: number;
      amount_formatted: string;
      status: string;
      settled_method: string | null;
      created_at: string;
    }>
  >([]);
  const [staffChangeLoading, setStaffChangeLoading] = useState(false);
  const [settlingId, setSettlingId] = useState<string | null>(null);

  const loadStaffChanges = useCallback(async () => {
    try {
      const res = await fetch("/api/pos/staff-change?status=all", { cache: "no-store" });
      if (res.ok) {
        const d = (await res.json()) as { items?: typeof staffChanges };
        setStaffChanges(d.items ?? []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => void loadStaffChanges(), 0);
    return () => window.clearTimeout(t);
  }, [loadStaffChanges]);

  const barcodeRef = useRef<HTMLInputElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4000);
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const res = await fetch("/api/pos/sessions/current", { cache: "no-store" });
      const data = (await res.json()) as { session?: PosSession | null };
      setSession(data.session ?? null);
    } catch {
      setErrorMsg("Failed to check active POS session.");
    } finally {
      setLoadingSession(false);
    }
  }, []);

  const loadItems = useCallback(async (q = "") => {
    setLoadingItems(true);
    try {
      const qs = new URLSearchParams();
      if (q.trim()) qs.set("q", q.trim());
      const res = await fetch(`/api/pos/items?${qs.toString()}`, { cache: "no-store" });
      const data = (await res.json()) as { items?: PosItemSummary[] };
      setItems(data.items || []);
    } catch {
      setErrorMsg("Failed to load items.");
    } finally {
      setLoadingItems(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadSession();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadSession]);

  useEffect(() => {
    if (!session) return;
    const t = window.setTimeout(() => {
      void loadItems(searchQuery);
    }, 150);
    return () => window.clearTimeout(t);
  }, [session, searchQuery, loadItems]);

  useEffect(() => {
    if (!isJewellery) return;
    const t = window.setTimeout(() => {
      void fetch("/api/accounting/jewellery/rates", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.rates) setMetalRates(d.rates);
        });
    }, 0);
    return () => window.clearTimeout(t);
  }, [isJewellery]);

  const addToCart = useCallback((item: PosItemSummary) => {
    if (isHardware && item.coverage_sqft_per_unit && item.coverage_sqft_per_unit > 0) {
      setCalcPerBox(String(item.coverage_sqft_per_unit));
    }
    let initialPricePaise =
      isWholesale && item.wholesale_price_paise !== null && item.wholesale_price_paise !== undefined
        ? item.wholesale_price_paise
        : item.sale_price_paise;
    if (isJewellery && metalRates && item.net_weight_grams && item.net_weight_grams > 0) {
      const p = (item.jewellery_purity || "").toUpperCase();
      const rate =
        p === "24K"
          ? metalRates.gold24k
          : p === "22K"
            ? metalRates.gold22k
            : p === "18K"
              ? metalRates.gold18k
              : p === "SILVER"
                ? metalRates.silverGram
                : null;
      if (rate && rate > 0) {
        initialPricePaise = Math.round(
          (rate + (item.making_charge_per_gram ?? 0)) * item.net_weight_grams * 100
        );
      }
    }
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.item.id === item.id);
      const currentQty = idx >= 0 ? prev[idx].quantity : 0;
      const nextQty = Math.round((currentQty + 1) * 1000) / 1000;
      if (item.track_stock && nextQty > Math.max(0, item.stock_qty)) {
        showToast(
          item.stock_qty <= 0
            ? `Warning: ${item.name} is out of stock (selling into negative stock).`
            : `Warning: Only ${item.stock_qty} in stock for ${item.name}.`
        );
      }
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? { ...c, quantity: nextQty } : c));
      }
      return [...prev, { item, quantity: 1, unitPricePaise: initialPricePaise }];
    });
  }, [isHardware, isJewellery, isWholesale, metalRates, showToast]);

  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = barcodeInput.trim();
    if (!code) return;
    try {
      const res = await fetch(`/api/pos/items?barcode=${encodeURIComponent(code)}`, {
        cache: "no-store",
      });
      const data = (await res.json()) as { items?: PosItemSummary[] };
      let match = data.items?.[0];
      let scaleWeightQty: number | null = null;

      if (!match && isGrocery) {
        const scaleMatch = code.match(/^(20|21)(\d{5})(\d{5})\d$/);
        if (scaleMatch) {
          const pluCode = scaleMatch[2];
          const grams = Number(scaleMatch[3]);
          if (grams > 0) {
            const pluRes = await fetch(`/api/pos/items?q=${encodeURIComponent(pluCode)}`, {
              cache: "no-store",
            });
            const pluData = (await pluRes.json()) as { items?: PosItemSummary[] };
            match = pluData.items?.[0];
            if (match) {
              scaleWeightQty = Number((grams / 1000).toFixed(3));
            }
          }
        }
      }

      if (!match) {
        showToast(`No item found for barcode "${code}".`);
      } else if (scaleWeightQty !== null) {
        const matchedItem = match;
        setCart((prev) => {
          const existing = prev.find((c) => c.item.id === matchedItem.id);
          if (existing) {
            return prev.map((c) =>
              c.item.id === matchedItem.id
                ? { ...c, quantity: Number((c.quantity + scaleWeightQty!).toFixed(3)) }
                : c
            );
          }
          return [
            ...prev,
            { item: matchedItem, quantity: scaleWeightQty!, unitPricePaise: matchedItem.sale_price_paise },
          ];
        });
        showToast(`Added ${matchedItem.name} (${scaleWeightQty} ${matchedItem.unit})`);
      } else {
        addToCart(match);
      }
    } catch {
      showToast("Barcode lookup failed.");
    } finally {
      setBarcodeInput("");
      barcodeRef.current?.focus();
    }
  };

  const totals = useMemo(() => {
    if (cart.length === 0) {
      return { subtotal_paise: 0, tax_total_paise: 0, total_paise: 0, discount_paise: 0 };
    }
    const discountNum = Number(discountStr) || 0;
    return computeInvoicePaise({
      items: cart.map((c) => ({
        item_id: c.item.id,
        description: c.item.name,
        quantity: c.quantity,
        unit_price: fromPaiseNumber(c.unitPricePaise),
        gst_rate: c.item.gst_rate,
      })),
      discount: canDiscountOrPrice ? Math.max(0, discountNum) : 0,
      discount_type: discountType,
      is_inter_state: false,
    });
  }, [cart, discountStr, discountType, canDiscountOrPrice]);

  const openPayModal = useCallback(() => {
    if (cart.length === 0) return;
    setErrorMsg(null);
    setIdempotencyKey(`pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
    setTenders([{ method: "cash", amountRupees: fromPaise(totals.total_paise), reference: "" }]);
    setPayOpen(true);
  }, [cart.length, totals.total_paise]);

  const handleHoldBill = useCallback(async () => {
    if (cart.length === 0 || !session) return;
    const label = selectedCustomer?.name || `Bill ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
    try {
      const res = await fetch("/api/pos/holds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: session.id,
          label,
          customerContactId: selectedCustomer?.id ?? null,
          cart: cart.map((c) => ({
            itemId: c.item.id,
            quantity: c.quantity,
            unitPricePaise: c.unitPricePaise,
          })),
        }),
      });
      if (res.ok) {
        setCart([]);
        setSelectedCustomer(null);
        setDiscountStr("0");
        showToast("Bill placed on hold.");
      }
    } catch {
      showToast("Failed to hold bill.");
    }
  }, [cart, session, selectedCustomer, showToast]);

  // Keyboard shortcuts: F2 search, F4 pay, F8 hold, Esc clear
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === "F4") {
        e.preventDefault();
        openPayModal();
      } else if (e.key === "F8") {
        e.preventDefault();
        void handleHoldBill();
      } else if (e.key === "Escape") {
        if (payOpen) setPayOpen(false);
        else if (holdsOpen) setHoldsOpen(false);
        else if (salesOpen) setSalesOpen(false);
        else if (closeOpen) setCloseOpen(false);
        else if (searchQuery) setSearchQuery("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openPayModal, handleHoldBill, payOpen, holdsOpen, salesOpen, closeOpen, searchQuery]);

  const parsedTenders = (() => {
    const out: Array<{ method: PosPaymentMethod; amountPaise: number; reference: string }> = [];
    for (const t of tenders) {
      if (!t.amountRupees.trim()) continue;
      try {
        const p = toPaise(t.amountRupees);
        if (p > 0) out.push({ method: t.method, amountPaise: p, reference: t.reference });
      } catch {
        return { error: "Invalid payment amount", tenders: [] };
      }
    }
    return { error: null, tenders: out };
  })();

  const tenderValidation = parsedTenders.error
    ? { ok: false as const, error: parsedTenders.error }
    : validatePosTenders({
        tenders: parsedTenders.tenders,
        invoiceTotalPaise: totals.total_paise,
        allowPayLater: Boolean(selectedCustomer && !selectedCustomer.is_walk_in),
      });

  const handleOpenSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    let openingCashPaise = 0;
    try {
      openingCashPaise = toPaise(openingCashRupees || "0");
    } catch {
      setErrorMsg("Enter a valid opening cash amount.");
      return;
    }
    setOpeningSubmitting(true);
    try {
      const res = await fetch("/api/pos/sessions/open", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ openingCashPaise }),
      });
      const data = (await res.json()) as { success?: boolean; session?: PosSession; error?: string };
      if (!res.ok || !data.session) {
        setErrorMsg(data.error || "Could not open session.");
        return;
      }
      setSession(data.session);
    } catch {
      setErrorMsg("Failed to open session.");
    } finally {
      setOpeningSubmitting(false);
    }
  };

  const handleCompleteSale = async () => {
    if (!session || submittingSale || !tenderValidation.ok) return;
    setSubmittingSale(true);
    setErrorMsg(null);
    const snapshot = cart.map((c) => ({
      name: c.item.name,
      quantity: c.quantity,
      unitPricePaise: c.unitPricePaise,
      mrpPaise: c.item.mrp_paise ?? null,
      serials: (serialMap[c.item.id] || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      warrantyMonths: c.item.warranty_months ?? null,
      jewelleryMeta: isJewellery
        ? [
            c.item.jewellery_purity,
            c.item.net_weight_grams ? `${c.item.net_weight_grams}g` : null,
            c.item.huid_code ? `HUID:${c.item.huid_code}` : null,
          ]
            .filter(Boolean)
            .join(" · ") || null
        : null,
    }));
    try {
      const hasOverride = cart.some((c) => c.unitPricePaise !== c.item.sale_price_paise);
      const staffPocketPayload =
        changeSource === "staff" && tenderValidation.data.changeDuePaise > 0
          ? {
              amountPaise: tenderValidation.data.changeDuePaise,
              staffName: changeStaffName.trim() || null,
            }
          : null;
      const res = await fetch("/api/pos/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: session.id,
          lines: cart.map((c) => ({
            itemId: c.item.id,
            quantity: c.quantity,
            unitPricePaise: c.unitPricePaise,
            serialNumbers: (serialMap[c.item.id] || "")
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean),
          })),
          discount:
            canDiscountOrPrice ||
            (isElectronics && tradeInDevice.trim() && Number(tradeInValue) > 0) ||
            (isJewellery && oldGoldDesc.trim() && Number(oldGoldValue) > 0) ||
            (isBookstore && voucherCode.trim() && Number(voucherAmount) > 0)
              ? Math.max(0, Number(discountStr) || 0)
              : 0,
          discountType,
          customerContactId: selectedCustomer?.id ?? null,
          payments: parsedTenders.tenders,
          idempotencyKey,
          overrideMpin: hasOverride ? verifiedMpin : undefined,
          salespersonName: isApparel || isServices ? salespersonName.trim() || null : undefined,
          contractorName: isHardware ? contractorName.trim() || null : undefined,
          contractorCommissionPct:
            isHardware && contractorName.trim() ? Number(contractorCommPct) || 0 : undefined,
          siteDelivery:
            isHardware && siteAddress.trim()
              ? { siteAddress: siteAddress.trim(), vehicleInfo: siteVehicle.trim() || null }
              : null,
          tradeIn:
            isElectronics && tradeInDevice.trim()
              ? {
                  deviceName: tradeInDevice.trim(),
                  serialOrImei: tradeInSerial.trim() || null,
                  valueRupees: Math.max(0, Number(tradeInValue) || 0),
                }
              : null,
          oldGold:
            isJewellery && oldGoldDesc.trim()
              ? {
                  description: oldGoldDesc.trim(),
                  weightGrams: Math.max(0, Number(oldGoldWeight) || 0),
                  purity: oldGoldPurity.trim() || null,
                  valueRupees: Math.max(0, Number(oldGoldValue) || 0),
                }
              : null,
          voucherCode: isBookstore && voucherCode.trim() ? voucherCode.trim() : null,
          voucherAmountRupees:
            isBookstore && voucherCode.trim() ? Math.max(0, Number(voucherAmount) || 0) : null,
          doctorName: isPharmacy ? doctorName.trim() || null : undefined,
          patientName: isPharmacy ? patientName.trim() || null : undefined,
          prescriptionNumber: isPharmacy ? prescriptionNo.trim() || null : undefined,
          staffChangePocket: staffPocketPayload,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        invoice?: CompletedSaleReceipt["invoice"];
        payments?: CompletedSaleReceipt["payments"];
        changeDuePaise?: number;
        warnings?: CompletedSaleReceipt["warnings"];
      };
      if (!res.ok || !data.success || !data.invoice) {
        setErrorMsg(data.error || "Sale could not be completed.");
        return;
      }
      setReceipt({
        invoice: data.invoice,
        payments: data.payments || [],
        changeDuePaise: data.changeDuePaise ?? 0,
        warnings: data.warnings || [],
        linesSnapshot: snapshot,
        customerPhone: selectedCustomer?.phone ?? null,
        contractorName: isHardware ? contractorName.trim() || null : null,
        siteAddress: isHardware ? siteAddress.trim() || null : null,
        oldGoldSummary:
          isJewellery && oldGoldDesc.trim() && Number(oldGoldValue) > 0
            ? `${oldGoldDesc.trim()} (${oldGoldWeight || 0}g ${oldGoldPurity}) -₹${oldGoldValue}`
            : null,
        giftNote: isBookstore && giftNote.trim() ? giftNote.trim() : null,
        rxSummary:
          isPharmacy && (doctorName.trim() || patientName.trim() || prescriptionNo.trim())
            ? [
                patientName.trim() ? `Patient: ${patientName.trim()}` : null,
                doctorName.trim() ? `Dr: ${doctorName.trim()}` : null,
                prescriptionNo.trim() ? `Rx: ${prescriptionNo.trim()}` : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : null,
        createdAt: new Date().toISOString(),
      });
      setPayOpen(false);
      setCart([]);
      setSerialMap({});
      setTradeInDevice("");
      setTradeInSerial("");
      setTradeInValue("");
      setContractorName("");
      setSiteAddress("");
      setSiteVehicle("");
      setOldGoldDesc("");
      setOldGoldWeight("");
      setOldGoldValue("");
      setGiftNote("");
      setVoucherCode("");
      setVoucherAmount("");
      setDoctorName("");
      setPatientName("");
      setPrescriptionNo("");
      setSelectedCustomer(null);
      setDiscountStr("0");
      setChangeSource("drawer");
      setChangeStaffName("");
      setVerifiedMpin(null);
      void loadItems(searchQuery);
      void loadStaffChanges();
    } catch {
      setErrorMsg("Network error completing sale.");
    } finally {
      setSubmittingSale(false);
    }
  };

  useEffect(() => {
    if (!payOpen) return;
    const t = window.setTimeout(() => {
      fetch(`/api/pos/customers?q=${encodeURIComponent(customerSearch)}`, { cache: "no-store" })
        .then((r) => r.json())
        .then((d: { customers?: PosCustomer[] }) => setCustomerResults(d.customers || []))
        .catch(() => {});
    }, 150);
    return () => window.clearTimeout(t);
  }, [payOpen, customerSearch]);

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/pos/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: quickCustName, phone: quickCustPhone }),
      });
      const data = (await res.json()) as { customer?: PosCustomer; error?: string };
      if (!res.ok || !data.customer) {
        setErrorMsg(data.error || "Could not add customer.");
        return;
      }
      setSelectedCustomer(data.customer);
      setQuickAddOpen(false);
      setQuickCustName("");
      setQuickCustPhone("");
    } catch {
      setErrorMsg("Failed to add customer.");
    }
  };

  const openHoldsDrawer = async () => {
    setHoldsOpen(true);
    const res = await fetch("/api/pos/holds", { cache: "no-store" });
    const data = (await res.json()) as { holds?: HeldBill[] };
    setHolds(data.holds || []);
  };

  const restoreHold = async (h: HeldBill) => {
    const itemMap = new Map(items.map((i) => [i.id, i]));
    const restored: CartLine[] = [];
    for (const line of h.cart) {
      const found = itemMap.get(line.itemId);
      if (found) {
        restored.push({
          item: found,
          quantity: line.quantity,
          unitPricePaise: line.unitPricePaise ?? found.sale_price_paise,
        });
      }
    }
    setCart(restored);
    await fetch(`/api/pos/holds/${h.id}`, { method: "DELETE" });
    setHoldsOpen(false);
    showToast("Held bill restored.");
  };

  const fetchSalesPage = useCallback(
    async (opts: {
      tab: "session" | "all";
      page?: number;
      q?: string;
      overrideSessionId?: string | null;
    }) => {
      setSalesLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("page", String(opts.page ?? 1));
        params.set("pageSize", "20");
        if (opts.tab === "session") {
          params.set("sessionId", session?.id || "");
        } else if (opts.overrideSessionId) {
          params.set("sessionId", opts.overrideSessionId);
        }
        if (opts.q?.trim()) {
          params.set("q", opts.q.trim());
        }
        const res = await fetch(`/api/pos/sales?${params.toString()}`, { cache: "no-store" });
        const data = (await res.json()) as {
          sales?: SessionSale[];
          total?: number;
          page?: number;
          totalPages?: number;
        };
        setSales(data.sales || []);
        setSalesTotal(data.total ?? (data.sales?.length || 0));
        setSalesPage(data.page ?? 1);
        setSalesTotalPages(data.totalPages ?? 1);
      } finally {
        setSalesLoading(false);
      }
    },
    [session?.id]
  );

  const fetchSessionsPage = useCallback(async (page = 1) => {
    setSessionsLoading(true);
    try {
      const res = await fetch(`/api/pos/sessions?page=${page}&pageSize=15`, {
        cache: "no-store",
      });
      const data = (await res.json()) as {
        sessions?: PastPosSession[];
        total?: number;
        page?: number;
        totalPages?: number;
      };
      setPastSessions(data.sessions || []);
      setSessionsTotal(data.total ?? (data.sessions?.length || 0));
      setSessionsPage(data.page ?? 1);
      setSessionsTotalPages(data.totalPages ?? 1);
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const openSalesDrawer = async () => {
    setSalesOpen(true);
    const activeTab = salesTab === "sessions" ? "sessions" : salesTab;
    if (activeTab === "sessions" && canDiscountOrPrice) {
      await fetchSessionsPage(1);
    } else {
      await fetchSalesPage({
        tab: activeTab === "all" && canDiscountOrPrice ? "all" : "session",
        page: 1,
        q: salesSearch,
        overrideSessionId: filterSessionId,
      });
    }
  };

  const handleOpenBillReceipt = async (saleId: string) => {
    if (loadingReceiptId) return;
    setLoadingReceiptId(saleId);
    try {
      const res = await fetch(`/api/pos/sales/${saleId}`, { cache: "no-store" });
      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        receipt?: {
          businessName?: string;
          invoice: {
            id: string;
            invoice_number: string;
            status: string;
            subtotal: string | number;
            tax_total: string | number;
            total: string | number;
            amount_paid: string | number;
            created_at: string;
            customer_name?: string | null;
            customer_phone?: string | null;
          };
          lines: Array<{
            description: string;
            quantity: string | number;
            unit_price: string | number;
          }>;
          payments: Array<{
            id: string;
            method: string;
            amount: string | number;
          }>;
        };
      };
      if (!res.ok || !data.receipt) {
        showToast(data.error || "Could not load bill receipt.");
        return;
      }
      const r = data.receipt;
      setReceipt({
        businessName: r.businessName,
        isHistorical: true,
        createdAt: r.invoice.created_at,
        customerName: r.invoice.customer_name ?? null,
        customerPhone: r.invoice.customer_phone ?? null,
        changeDuePaise: 0,
        warnings: [],
        invoice: {
          id: r.invoice.id,
          invoice_number: r.invoice.invoice_number,
          status: r.invoice.status,
          subtotal_paise: toPaise(r.invoice.subtotal),
          tax_total_paise: toPaise(r.invoice.tax_total),
          total_paise: toPaise(r.invoice.total),
          amount_paid_paise: toPaise(r.invoice.amount_paid),
        },
        linesSnapshot: r.lines.map((l) => ({
          name: l.description,
          quantity: Number(l.quantity),
          unitPricePaise: toPaise(l.unit_price),
        })),
        payments: r.payments.map((p) => ({
          id: p.id,
          method: p.method,
          amount_paise: toPaise(p.amount),
        })),
      });
    } catch {
      showToast("Failed to load bill receipt.");
    } finally {
      setLoadingReceiptId(null);
    }
  };

  const handleVoidSale = async () => {
    if (!voidTarget || !voidReason.trim()) return;
    const res = await fetch(`/api/pos/sales/${voidTarget.id}/void`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: voidReason }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      setErrorMsg(data.error || "Could not void sale.");
      return;
    }
    setVoidTarget(null);
    setVoidReason("");
    showToast("Sale voided.");
    await openSalesDrawer();
    void loadItems(searchQuery);
  };

  const handleCloseDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    let countedCashPaise = 0;
    try {
      countedCashPaise = toPaise(countedCashRupees || "0");
    } catch {
      setErrorMsg("Enter a valid counted cash amount.");
      return;
    }
    const res = await fetch("/api/pos/sessions/close", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: session.id,
        countedCashPaise,
        notes: closeNotes,
      }),
    });
    const data = (await res.json()) as {
      error?: string;
      report?: NonNullable<typeof closeResult>["report"];
      warnings?: string[];
    };
    if (!res.ok || !data.report) {
      setErrorMsg(data.error || "Failed to close session.");
      return;
    }
    setCloseResult({ report: data.report, warnings: data.warnings || [] });
  };

  if (!canBilling) {
    return (
      <div className="p-6 max-w-xl">
        <div className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-muted)]">
          Fast billing is available to owners, accountants, and cashiers only.
        </div>
      </div>
    );
  }

  if (loadingSession) {
    return (
      <div className="p-6 flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading POS session...</span>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="p-4 sm:p-6 lg:p-8 max-w-md space-y-5">
        <div className="flex items-center gap-2.5">
          <Receipt className="w-5 h-5 text-[#6B5B7B]" />
          <div>
            <h1 className="text-lg font-semibold text-[var(--text-main)]">Start the day</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Enter your opening cash drawer balance to begin counter billing.
            </p>
          </div>
        </div>

        {errorMsg ? (
          <div className="p-3 rounded-[2px] bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {errorMsg}
          </div>
        ) : null}

        <form
          onSubmit={handleOpenSession}
          className="p-5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-4"
        >
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Opening cash in drawer (₹)
            </label>
            <input
              type="number"
              min="0"
              step="0.01"
              required
              value={openingCashRupees}
              onChange={(e) => setOpeningCashRupees(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
            />
          </div>
          <button
            type="submit"
            disabled={openingSubmitting}
            className="w-full px-4 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold cursor-pointer"
          >
            {openingSubmitting ? "Opening..." : "Open billing session"}
          </button>
        </form>
      </div>
    );
  }

  const cartPanel = (
    <div className="flex flex-col h-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px]">
      <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShoppingCart className="w-4 h-4 text-[#6B5B7B]" />
          <span className="text-xs font-semibold text-[var(--text-main)]">
            Current Bill ({cart.length})
          </span>
        </div>
        {selectedCustomer ? (
          <span className="px-2 py-0.5 text-[11px] rounded-[2px] bg-[#F4F0F7] text-[#6B5B7B] font-medium inline-flex items-center gap-1">
            {selectedCustomer.name}
            <button
              type="button"
              onClick={() => setSelectedCustomer(null)}
              className="cursor-pointer"
              aria-label="Clear customer"
            >
              <X className="w-3 h-3" />
            </button>
          </span>
        ) : (
          <span className="text-[11px] text-[var(--text-muted)]">Walk-in customer</span>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {cart.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--text-muted)]">
            Scan a barcode or tap an item to start billing.
          </div>
        ) : (
          cart.map((c) => (
            <div
              key={c.item.id}
              className="p-2.5 rounded-[2px] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-[var(--text-main)] truncate">{c.item.name}</p>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="text-[11px] font-mono text-[var(--text-muted)]">
                    ₹{fromPaise(c.unitPricePaise)} × {c.quantity} {c.item.unit}
                    {c.item.gst_rate > 0 ? ` (${c.item.gst_rate}% GST)` : ""}
                  </p>
                  {c.unitPricePaise !== c.item.sale_price_paise && (
                    <span className="px-1.5 py-0.5 rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E] text-[#28282E] font-mono text-[10px]">
                      Override (was ₹{fromPaise(c.item.sale_price_paise)})
                    </span>
                  )}
                  <button
                    type="button"
                    title="Override price with Manager MPIN"
                    onClick={() => {
                      setOverrideTarget(c);
                      setOverridePriceStr(fromPaise(c.unitPricePaise));
                      setOverrideMpinInput(verifiedMpin || "");
                      setOverrideError(null);
                    }}
                    className="p-0.5 rounded-[2px] text-[var(--text-muted)] hover:text-[#6B5B7B] cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                  </button>
                </div>
                {c.item.track_stock && c.quantity > Math.max(0, c.item.stock_qty) ? (
                  <p className="text-[10px] text-[#B8891B] font-medium flex items-center gap-1 mt-0.5">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span>
                      {c.item.stock_qty <= 0
                        ? "Out of stock (negative stock)"
                        : `Only ${c.item.stock_qty} in stock`}
                    </span>
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setCart((prev) =>
                      prev
                        .map((x) =>
                          x.item.id === c.item.id
                            ? { ...x, quantity: Math.round((x.quantity - 1) * 1000) / 1000 }
                            : x
                        )
                        .filter((x) => x.quantity > 0)
                    )
                  }
                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
                  aria-label="Decrease"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <input
                  type="number"
                  min="0.001"
                  step="any"
                  aria-label={`Quantity for ${c.item.name}`}
                  value={c.quantity}
                  onChange={(e) => {
                    const parsed = Number.parseFloat(e.target.value);
                    if (!Number.isFinite(parsed) || parsed <= 0) return;
                    const rounded = Math.round(parsed * 1000) / 1000;
                    setCart((prev) =>
                      prev.map((x) =>
                        x.item.id === c.item.id ? { ...x, quantity: rounded } : x
                      )
                    );
                  }}
                  className="w-14 px-1.5 py-1 text-center text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
                <button
                  type="button"
                  onClick={() => addToCart(c.item)}
                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
                  aria-label="Increase"
                >
                  <Plus className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setCart((prev) => prev.filter((x) => x.item.id !== c.item.id))}
                  className="p-1.5 text-rose-600 cursor-pointer"
                  aria-label="Remove"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="p-4 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-3">
        {canDiscountOrPrice && cart.length > 0 ? (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-[var(--text-muted)]">Discount:</span>
            <input
              type="number"
              min="0"
              step="0.01"
              value={discountStr}
              onChange={(e) => setDiscountStr(e.target.value)}
              className="w-24 px-2 py-1 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            />
            <button
              type="button"
              onClick={() => setDiscountType((t) => (t === "flat" ? "percent" : "flat"))}
              className="px-2 py-1 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] cursor-pointer"
            >
              {discountType === "flat" ? "₹" : "%"}
            </button>
          </div>
        ) : null}

        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-[var(--text-muted)]">
            <span>Subtotal</span>
            <span className="font-mono">₹{fromPaise(totals.subtotal_paise)}</span>
          </div>
          <div className="flex justify-between text-[var(--text-muted)]">
            <span>Tax (GST)</span>
            <span className="font-mono">₹{fromPaise(totals.tax_total_paise)}</span>
          </div>
          <div className="flex justify-between text-base font-semibold text-[var(--text-main)] pt-1 border-t border-[var(--border-subtle)]">
            <span>Total</span>
            <span className="font-mono text-lg">₹{fromPaise(totals.total_paise)}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={() => void handleHoldBill()}
            className="px-3 py-2.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] disabled:opacity-50 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <PauseCircle className="w-3.5 h-3.5" />
            <span>Hold (F8)</span>
          </button>
          <button
            type="button"
            disabled={cart.length === 0}
            onClick={openPayModal}
            className="px-3 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] disabled:opacity-50 text-[#28282E] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>Pay (F4)</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="p-3 sm:p-5 max-w-[1600px] space-y-4">
      {toastMsg ? (
        <div className="fixed top-4 right-4 z-50 px-4 py-2.5 rounded-[2px] bg-[#28282E] text-white text-xs border border-[#6B5B7B] shadow-md print:hidden">
          {toastMsg}
        </div>
      ) : null}

      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex items-center gap-2">
          <Receipt className="w-5 h-5 text-[#6B5B7B]" />
          <h1 className="text-base font-semibold text-[var(--text-main)]">Counter Billing</h1>
          <span className="px-2 py-0.5 text-[10px] font-mono rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E] text-[#28282E]">
            Session Open
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setStaffChangeOpen(true);
              setStaffChangeLoading(true);
              void loadStaffChanges().finally(() => setStaffChangeLoading(false));
            }}
            className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Wallet className="w-3.5 h-3.5 text-[#6B5B7B]" />
            <span>Staff Change</span>
            {staffChanges.filter((s) => s.status === "pending").length > 0 && (
              <span className="px-1.5 py-0.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] font-mono text-[10px] font-semibold">
                {staffChanges.filter((s) => s.status === "pending").length}
              </span>
            )}
          </button>
          {isApparel && (
            <>
              <button
                type="button"
                onClick={() => {
                  setExMessage(null);
                  setExchangeOpen(true);
                }}
                className="px-2.5 py-1.5 rounded-[2px] border border-[#6B5B7B]/40 bg-[#6B5B7B]/10 text-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#6B5B7B] hover:text-white transition-colors"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Size Exchange</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAlterationsOpen(true);
                  void fetch("/api/accounting/apparel/alterations", { cache: "no-store" })
                    .then((r) => (r.ok ? r.json() : null))
                    .then((d) => {
                      if (d?.alterations) setAlterations(d.alterations);
                    });
                }}
                className="px-2.5 py-1.5 rounded-[2px] border border-[#6B5B7B]/40 bg-[#6B5B7B]/10 text-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[#6B5B7B] hover:text-white transition-colors"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>Alterations</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => void openHoldsDrawer()}
            className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <PauseCircle className="w-3.5 h-3.5" />
            <span>Held bills</span>
          </button>
          <button
            type="button"
            onClick={() => void openSalesDrawer()}
            className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          >
            <History className="w-3.5 h-3.5" />
            <span>Session sales</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCloseResult(null);
              setCloseOpen(true);
            }}
            className="px-2.5 py-1.5 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white text-xs font-medium cursor-pointer"
          >
            Close the day
          </button>
        </div>
      </div>

      {errorMsg ? (
        <div className="p-3 rounded-[2px] bg-rose-50 border border-rose-200 text-xs text-rose-700 print:hidden">
          {errorMsg}
        </div>
      ) : null}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 print:hidden">
        {/* Left: Barcode + Search + Items Grid */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <form onSubmit={handleBarcodeSubmit} className="relative">
              <Barcode className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={barcodeRef}
                type="text"
                autoFocus
                value={barcodeInput}
                onChange={(e) => setBarcodeInput(e.target.value)}
                placeholder="Scan barcode & press Enter..."
                className="w-full pl-9 pr-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
              />
            </form>
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search items by name (F2)..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
              />
            </div>
          </div>

          {isRestaurant && (
            <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as "dine_in" | "takeaway" | "delivery")}
                  className="px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <option value="dine_in">Dine-In</option>
                  <option value="takeaway">Takeaway</option>
                  <option value="delivery">Delivery</option>
                </select>
                <input
                  type="text"
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                  placeholder="Table # (e.g. T4)"
                  className="w-28 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  value={kitchenNote}
                  onChange={(e) => setKitchenNote(e.target.value)}
                  placeholder="Kitchen note (e.g. No onion)"
                  className="w-40 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <button
                type="button"
                disabled={cart.length === 0 || sendingKot}
                onClick={async () => {
                  if (cart.length === 0) return;
                  setSendingKot(true);
                  try {
                    const summary = cart.map((c) => `${c.quantity}× ${c.item.name}`).join(", ");
                    const res = await fetch("/api/accounting/restaurant/kots", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        orderType,
                        tableName: tableName.trim() || null,
                        itemsSummary: summary,
                        notes: kitchenNote.trim() || null,
                      }),
                    });
                    const d = await res.json();
                    if (res.ok && d.kot) {
                      showToast(`Sent ${d.kot.kot_number} to Kitchen!`);
                      setKitchenNote("");
                    }
                  } finally {
                    setSendingKot(false);
                  }
                }}
                className="px-2.5 py-1 text-xs font-semibold rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] disabled:opacity-40 cursor-pointer"
              >
                {sendingKot ? "Sending…" : "Send KOT"}
              </button>
            </div>
          )}

          {isJewellery && metalRates && (
            <div className="p-2.5 rounded-[2px] border border-[#F2C14E]/50 bg-[#F2C14E]/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-bold uppercase text-[11px] text-[#28282E] dark:text-[#F2C14E]">
                Today&apos;s Rates (/g):
              </span>
              <div className="flex flex-wrap gap-3">
                {metalRates.gold24k ? <span>24K: ₹{metalRates.gold24k}</span> : null}
                {metalRates.gold22k ? <span>22K: ₹{metalRates.gold22k}</span> : null}
                {metalRates.gold18k ? <span>18K: ₹{metalRates.gold18k}</span> : null}
                {metalRates.silverGram ? <span>Silver: ₹{metalRates.silverGram}</span> : null}
              </div>
            </div>
          )}

          {isHardware && (
            <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                Box / Sq.Ft Calculator
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  value={calcSqft}
                  onChange={(e) => setCalcSqft(e.target.value)}
                  placeholder="Needed sq.ft"
                  className="w-24 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <span className="text-[11px] text-[var(--text-muted)]">÷</span>
                <input
                  type="number"
                  min={0.1}
                  step="0.1"
                  value={calcPerBox}
                  onChange={(e) => setCalcPerBox(e.target.value)}
                  placeholder="Sq.ft/box"
                  className="w-20 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <button
                  type="button"
                  disabled={cart.length === 0 || !(Number(calcSqft) > 0) || !(Number(calcPerBox) > 0)}
                  onClick={() => {
                    const boxes = Math.ceil(Number(calcSqft) / Number(calcPerBox));
                    const last = cart[cart.length - 1];
                    setCart((prev) =>
                      prev.map((c, idx) => (idx === prev.length - 1 ? { ...c, quantity: boxes } : c))
                    );
                    showToast(`Set ${last.item.name} → ${boxes} boxes (${boxes * Number(calcPerBox)} sq.ft)`);
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] disabled:opacity-40 cursor-pointer"
                >
                  {Number(calcSqft) > 0 && Number(calcPerBox) > 0
                    ? `Apply ${Math.ceil(Number(calcSqft) / Number(calcPerBox))} Boxes`
                    : "Apply to Last Item"}
                </button>
              </div>
            </div>
          )}

          {(isGrocery || isBakery) && (
            <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                  Quick Loose &amp; Weight Chips
                </span>
                <div className="flex items-center gap-1">
                  {[
                    { label: "250g", qty: 0.25 },
                    { label: "500g", qty: 0.5 },
                    { label: "1kg", qty: 1 },
                  ].map((w) => (
                    <button
                      key={w.label}
                      type="button"
                      disabled={cart.length === 0}
                      onClick={() => {
                        if (cart.length === 0) return;
                        const last = cart[cart.length - 1];
                        setCart((prev) =>
                          prev.map((c, idx) =>
                            idx === prev.length - 1 ? { ...c, quantity: w.qty } : c
                          )
                        );
                        showToast(`Set ${last.item.name} → ${w.qty} ${last.item.unit}`);
                      }}
                      className="px-2 py-0.5 text-[11px] font-mono rounded-[2px] border border-[#6B5B7B]/40 bg-[var(--bg-surface)] text-[#6B5B7B] hover:bg-[#6B5B7B] hover:text-white cursor-pointer disabled:opacity-40"
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>
              {items.some((i) => i.is_loose_item) ? (
                <div className="flex flex-wrap gap-1.5">
                  {items
                    .filter((i) => i.is_loose_item)
                    .slice(0, 10)
                    .map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() => addToCart(it)}
                        className="px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] cursor-pointer"
                      >
                        {it.name} · ₹{fromPaise(it.sale_price_paise)}/{it.unit}
                      </button>
                    ))}
                </div>
              ) : (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Mark items as &quot;Loose / Counter Quick-Tap&quot; in Items &amp; Stock to pin them here.
                </p>
              )}
            </div>
          )}

          {loadingItems ? (
            <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Searching items...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center text-xs text-[var(--text-muted)]">
              No active items found.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => addToCart(item)}
                  className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] active:scale-[0.98] text-left flex flex-col justify-between gap-2 min-h-[88px] cursor-pointer transition-all"
                >
                  <div>
                    <p className="text-xs font-semibold text-[var(--text-main)] line-clamp-2">
                      {item.name}
                    </p>
                    {item.barcode ? (
                      <p className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5">
                        {item.barcode}
                      </p>
                    ) : null}
                    {isJewellery && (item.jewellery_purity || item.net_weight_grams || item.huid_code) && (
                      <p className="text-[10px] font-mono text-[#6B5B7B] mt-0.5">
                        {[
                          item.jewellery_purity,
                          item.net_weight_grams ? `${item.net_weight_grams}g` : null,
                          item.huid_code ? `HUID:${item.huid_code}` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                    {isBookstore && (item.isbn_code || item.book_author) && (
                      <p className="text-[10px] font-mono text-[#6B5B7B] mt-0.5">
                        {[item.book_author, item.isbn_code ? `ISBN:${item.isbn_code}` : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-mono font-semibold text-[#6B5B7B]">
                      ₹
                      {isWholesale && item.wholesale_price_paise !== null && item.wholesale_price_paise !== undefined
                        ? fromPaise(item.wholesale_price_paise)
                        : item.sale_price_formatted}
                    </span>
                    <div className="flex items-center gap-1">
                      {isPharmacy && item.is_schedule_h && (
                        <span className="px-1.5 py-0.5 text-[10px] rounded-[2px] bg-[#6B5B7B]/15 text-[#6B5B7B] font-semibold">
                          Rx
                        </span>
                      )}
                      {(isGrocery || isPharmacy || isBakery) && item.nearest_expiry_date && (() => {
                        const target = new Date(`${item.nearest_expiry_date.slice(0, 10)}T00:00:00`);
                        const today = new Date();
                        today.setHours(0, 0, 0, 0);
                        const days = Math.round((target.getTime() - today.getTime()) / 86400000);
                        if (days < 0) {
                          return (
                            <span className="px-1.5 py-0.5 text-[10px] rounded-[2px] bg-rose-500/15 text-rose-600 font-semibold">
                              Expired
                            </span>
                          );
                        }
                        if (days <= 7) {
                          return (
                            <span className="px-1.5 py-0.5 text-[10px] rounded-[2px] bg-amber-500/15 text-amber-700 font-semibold">
                              Exp {days}d
                            </span>
                          );
                        }
                        return null;
                      })()}
                      <span
                        className={`px-1.5 py-0.5 text-[10px] rounded-[2px] ${
                          item.in_stock
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-700"
                        }`}
                      >
                        {item.in_stock ? "In stock" : "Low/0"}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Desktop Cart */}
        <div className="hidden lg:block lg:col-span-5 xl:col-span-4 min-h-[540px]">
          {cartPanel}
        </div>
      </div>

      {/* Mobile Bottom Cart Bar & Sheet (< lg / 360px phones) */}
      <div className="lg:hidden fixed bottom-3 left-3 right-3 z-30 print:hidden">
        <button
          type="button"
          onClick={() => setMobileCartOpen(true)}
          className="w-full px-4 py-3 rounded-[2px] bg-[#28282E] text-white border border-[#6B5B7B] shadow-lg flex items-center justify-between text-xs font-medium cursor-pointer"
        >
          <span>Cart ({cart.length})</span>
          <span className="font-mono font-semibold text-[#F2C14E]">
            ₹{fromPaise(totals.total_paise)} • View Bill
          </span>
        </button>
      </div>

      {mobileCartOpen ? (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/50 flex flex-col justify-end print:hidden">
          <div className="h-[85vh] bg-[var(--bg-surface)] rounded-t-[2px] flex flex-col">
            <div className="p-2 flex justify-end border-b border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="p-1.5 text-xs cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{cartPanel}</div>
          </div>
        </div>
      ) : null}

      {/* Pay Modal */}
      {payOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="w-full max-w-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xl max-h-[92vh] overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                  Amount Due
                </p>
                <p className="text-xl font-mono font-semibold text-[var(--text-main)]">
                  ₹{fromPaise(totals.total_paise)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayOpen(false)}
                className="p-1 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Optional Customer Lookup / Quick Add */}
            <div className="space-y-2">
              {isApparel && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pb-2 border-b border-[var(--border-subtle)]">
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--text-main)] mb-1">
                      Floor Salesperson (optional)
                    </label>
                    <input
                      type="text"
                      value={salespersonName}
                      onChange={(e) => setSalespersonName(e.target.value)}
                      placeholder="e.g. Rahul"
                      className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-medium text-[var(--text-main)]">
                        Apparel Promos
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          void fetch("/api/accounting/apparel/promos?active=true", { cache: "no-store" })
                            .then((r) => (r.ok ? r.json() : null))
                            .then((d) => {
                              if (d?.promos) setApparelPromos(d.promos);
                            });
                        }}
                        className="text-[10px] text-[#6B5B7B] hover:underline cursor-pointer"
                      >
                        Load promos
                      </button>
                    </div>
                    {apparelPromos.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {apparelPromos.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => {
                              if (p.promo_type === "percent_off") {
                                setDiscountType("percent");
                                setDiscountStr(String(p.discount_percent));
                              } else {
                                const freePct = Math.round((p.get_qty / (p.buy_qty + p.get_qty)) * 100);
                                setDiscountType("percent");
                                setDiscountStr(String(freePct));
                              }
                            }}
                            className="px-2 py-1 text-[10px] font-medium rounded-[2px] border border-[#6B5B7B]/40 bg-[#6B5B7B]/10 text-[#6B5B7B] hover:bg-[#6B5B7B] hover:text-white inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Tag className="w-2.5 h-2.5" />
                            <span>{p.name}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-[var(--text-muted)] pt-1">
                        Click &quot;Load promos&quot; to apply active offers
                      </div>
                    )}
                  </div>
                </div>
              )}
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-[var(--text-main)]">
                  Customer (optional — Walk-in by default)
                </label>
                <button
                  type="button"
                  onClick={() => setQuickAddOpen((v) => !v)}
                  className="text-[11px] text-[#6B5B7B] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3 h-3" />
                  <span>Quick add</span>
                </button>
              </div>
              {quickAddOpen ? (
                <form onSubmit={handleQuickAddCustomer} className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Name"
                    value={quickCustName}
                    onChange={(e) => setQuickCustName(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)]"
                  />
                  <input
                    type="tel"
                    required
                    placeholder="Phone"
                    value={quickCustPhone}
                    onChange={(e) => setQuickCustPhone(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)]"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1.5 text-xs rounded-[2px] bg-[#6B5B7B] text-white cursor-pointer"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search customer by phone or name..."
                    className="w-full px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                  {customerResults.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {customerResults.slice(0, 5).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setSelectedCustomer(c)}
                          className={`px-2 py-1 text-[11px] rounded-[2px] border cursor-pointer ${
                            selectedCustomer?.id === c.id
                              ? "border-[#6B5B7B] bg-[#F4F0F7] text-[#28282E] font-medium"
                              : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                          }`}
                        >
                          {c.name} {c.phone ? `(${c.phone})` : ""}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              )}
            </div>

            {/* Payment Mode Quick Switcher: Cash / UPI / Card / Mix (Split) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-main)]">Payment method</span>
                {tenders.length > 1 && (
                  <span className="text-[11px] font-medium text-[#6B5B7B]">
                    Mixed payment ({tenders.length} methods)
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(["cash", "upi", "card"] as const).map((m) => {
                  const isSingleMode = tenders.length === 1 && tenders[0]?.method === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() =>
                        setTenders([
                          { method: m, amountRupees: fromPaise(totals.total_paise), reference: "" },
                        ])
                      }
                      className={`px-2.5 py-2 text-xs uppercase rounded-[2px] border transition-colors cursor-pointer ${
                        isSingleMode
                          ? "bg-[#6B5B7B] text-white border-[#6B5B7B] font-semibold"
                          : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[#6B5B7B]"
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    if (tenders.length > 1) return;
                    const firstMethod = tenders[0]?.method ?? "cash";
                    const secondMethod = firstMethod === "upi" ? "cash" : "upi";
                    const firstPaise = (() => {
                      try {
                        return toPaise(tenders[0]?.amountRupees || "0");
                      } catch {
                        return 0;
                      }
                    })();
                    const halfPaise = Math.floor(totals.total_paise / 2);
                    const splitFirst =
                      firstPaise > 0 && firstPaise < totals.total_paise ? firstPaise : halfPaise;
                    const splitSecond = Math.max(0, totals.total_paise - splitFirst);
                    setTenders([
                      {
                        method: firstMethod,
                        amountRupees: fromPaise(splitFirst),
                        reference: tenders[0]?.reference ?? "",
                      },
                      {
                        method: secondMethod,
                        amountRupees: fromPaise(splitSecond),
                        reference: "",
                      },
                    ]);
                  }}
                  className={`px-2.5 py-2 text-xs rounded-[2px] border transition-colors cursor-pointer ${
                    tenders.length > 1
                      ? "bg-[#F2C14E] text-[#28282E] border-[#F2C14E] font-semibold"
                      : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[#6B5B7B]"
                  }`}
                >
                  Mix / Split
                </button>
              </div>
            </div>

            {/* Tenders */}
            <div className="space-y-2.5">
              {isServices && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-1">
                  <label className="block text-[11px] font-medium text-[#6B5B7B]">
                    Assigned Staff / Stylist / Technician (optional)
                  </label>
                  <input
                    type="text"
                    value={salespersonName}
                    onChange={(e) => setSalespersonName(e.target.value)}
                    placeholder="e.g. Priya / Technician 1"
                    className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
              )}

              {isPharmacy && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Pharmacy: Patient &amp; Doctor Rx
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Patient Name"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={doctorName}
                      onChange={(e) => setDoctorName(e.target.value)}
                      placeholder="Doctor Name"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={prescriptionNo}
                      onChange={(e) => setPrescriptionNo(e.target.value)}
                      placeholder="Rx / Prescription #"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isBookstore && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Bookstore: Gift Wrap &amp; Voucher
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={giftNote}
                      onChange={(e) => setGiftNote(e.target.value)}
                      placeholder="Gift Message / Wrap Note"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={voucherCode}
                      onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                      placeholder="Gift Voucher Code"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={voucherAmount}
                      onChange={(e) => {
                        setVoucherAmount(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Redeem ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isJewellery && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Jewellery: Old Gold Exchange
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={oldGoldDesc}
                      onChange={(e) => setOldGoldDesc(e.target.value)}
                      placeholder="Old Gold Item"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.001"
                      value={oldGoldWeight}
                      onChange={(e) => setOldGoldWeight(e.target.value)}
                      placeholder="Weight (g)"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={oldGoldPurity}
                      onChange={(e) => setOldGoldPurity(e.target.value)}
                      placeholder="Purity (22K)"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={oldGoldValue}
                      onChange={(e) => {
                        setOldGoldValue(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Exchange ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isRestaurant && (
            <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as "dine_in" | "takeaway" | "delivery")}
                  className="px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <option value="dine_in">Dine-In</option>
                  <option value="takeaway">Takeaway</option>
                  <option value="delivery">Delivery</option>
                </select>
                <input
                  type="text"
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                  placeholder="Table # (e.g. T4)"
                  className="w-28 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  value={kitchenNote}
                  onChange={(e) => setKitchenNote(e.target.value)}
                  placeholder="Kitchen note (e.g. No onion)"
                  className="w-40 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <button
                type="button"
                disabled={cart.length === 0 || sendingKot}
                onClick={async () => {
                  if (cart.length === 0) return;
                  setSendingKot(true);
                  try {
                    const summary = cart.map((c) => `${c.quantity}× ${c.item.name}`).join(", ");
                    const res = await fetch("/api/accounting/restaurant/kots", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        orderType,
                        tableName: tableName.trim() || null,
                        itemsSummary: summary,
                        notes: kitchenNote.trim() || null,
                      }),
                    });
                    const d = await res.json();
                    if (res.ok && d.kot) {
                      showToast(`Sent ${d.kot.kot_number} to Kitchen!`);
                      setKitchenNote("");
                    }
                  } finally {
                    setSendingKot(false);
                  }
                }}
                className="px-2.5 py-1 text-xs font-semibold rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] disabled:opacity-40 cursor-pointer"
              >
                {sendingKot ? "Sending…" : "Send KOT"}
              </button>
            </div>
          )}

          {isJewellery && metalRates && (
            <div className="p-2.5 rounded-[2px] border border-[#F2C14E]/50 bg-[#F2C14E]/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-bold uppercase text-[11px] text-[#28282E] dark:text-[#F2C14E]">
                Today&apos;s Rates (/g):
              </span>
              <div className="flex flex-wrap gap-3">
                {metalRates.gold24k ? <span>24K: ₹{metalRates.gold24k}</span> : null}
                {metalRates.gold22k ? <span>22K: ₹{metalRates.gold22k}</span> : null}
                {metalRates.gold18k ? <span>18K: ₹{metalRates.gold18k}</span> : null}
                {metalRates.silverGram ? <span>Silver: ₹{metalRates.silverGram}</span> : null}
              </div>
            </div>
          )}

          {isHardware && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Hardware: Contractor &amp; Site Dispatch
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={contractorName}
                      onChange={(e) => setContractorName(e.target.value)}
                      placeholder="Contractor / Mason"
                      className="sm:col-span-2 px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.5"
                      value={contractorCommPct}
                      onChange={(e) => setContractorCommPct(e.target.value)}
                      placeholder="Comm %"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={siteAddress}
                      onChange={(e) => setSiteAddress(e.target.value)}
                      placeholder="Site Delivery Address (creates Challan)"
                      className="sm:col-span-2 px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={siteVehicle}
                      onChange={(e) => setSiteVehicle(e.target.value)}
                      placeholder="Vehicle / Driver"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isElectronics && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                      Electronics: IMEI / Serial &amp; Trade-In
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void fetch("/api/accounting/electronics/serials?status=in_stock", {
                          cache: "no-store",
                        })
                          .then((r) => (r.ok ? r.json() : null))
                          .then((d) => {
                            if (d?.serials) setAvailableSerials(d.serials);
                          });
                      }}
                      className="text-[10px] text-[#6B5B7B] hover:underline cursor-pointer"
                    >
                      Load in-stock IMEIs
                    </button>
                  </div>
                  {cart.map((c) => {
                    const itemSerials = availableSerials.filter((s) => s.item_id === c.item.id);
                    return (
                      <div key={c.item.id} className="space-y-1">
                        <label className="block text-[11px] font-medium">
                          {c.item.name} — IMEI / Serial # {c.item.requires_serial ? "*" : "(optional)"}
                        </label>
                        <input
                          type="text"
                          value={serialMap[c.item.id] ?? ""}
                          onChange={(e) =>
                            setSerialMap((prev) => ({ ...prev, [c.item.id]: e.target.value }))
                          }
                          placeholder="Enter IMEI / Serial # (comma-separated if qty > 1)"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        />
                        {itemSerials.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {itemSerials.slice(0, 8).map((sn) => (
                              <button
                                key={sn.id}
                                type="button"
                                onClick={() => {
                                  const existing = (serialMap[c.item.id] || "")
                                    .split(",")
                                    .map((x) => x.trim())
                                    .filter(Boolean);
                                  if (!existing.includes(sn.serial_number)) {
                                    setSerialMap((prev) => ({
                                      ...prev,
                                      [c.item.id]: [...existing, sn.serial_number].join(", "),
                                    }));
                                  }
                                }}
                                className="px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] border border-[#6B5B7B]/40 bg-[var(--bg-surface)] text-[#6B5B7B] hover:bg-[#6B5B7B] hover:text-white cursor-pointer"
                              >
                                + {sn.serial_number}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div className="pt-2 border-t border-[var(--border-subtle)]/60 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={tradeInDevice}
                      onChange={(e) => setTradeInDevice(e.target.value)}
                      placeholder="Trade-In Old Device"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={tradeInSerial}
                      onChange={(e) => setTradeInSerial(e.target.value)}
                      placeholder="Old IMEI / Serial"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={tradeInValue}
                      onChange={(e) => {
                        setTradeInValue(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Trade-In ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isServices && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-1">
                  <label className="block text-[11px] font-medium text-[#6B5B7B]">
                    Assigned Staff / Stylist / Technician (optional)
                  </label>
                  <input
                    type="text"
                    value={salespersonName}
                    onChange={(e) => setSalespersonName(e.target.value)}
                    placeholder="e.g. Priya / Technician 1"
                    className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
              )}

              {isPharmacy && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Pharmacy: Patient &amp; Doctor Rx
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Patient Name"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={doctorName}
                      onChange={(e) => setDoctorName(e.target.value)}
                      placeholder="Doctor Name"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={prescriptionNo}
                      onChange={(e) => setPrescriptionNo(e.target.value)}
                      placeholder="Rx / Prescription #"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isBookstore && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Bookstore: Gift Wrap &amp; Voucher
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={giftNote}
                      onChange={(e) => setGiftNote(e.target.value)}
                      placeholder="Gift Message / Wrap Note"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={voucherCode}
                      onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                      placeholder="Gift Voucher Code"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={voucherAmount}
                      onChange={(e) => {
                        setVoucherAmount(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Redeem ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isJewellery && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Jewellery: Old Gold Exchange
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={oldGoldDesc}
                      onChange={(e) => setOldGoldDesc(e.target.value)}
                      placeholder="Old Gold Item"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.001"
                      value={oldGoldWeight}
                      onChange={(e) => setOldGoldWeight(e.target.value)}
                      placeholder="Weight (g)"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={oldGoldPurity}
                      onChange={(e) => setOldGoldPurity(e.target.value)}
                      placeholder="Purity (22K)"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={oldGoldValue}
                      onChange={(e) => {
                        setOldGoldValue(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Exchange ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isRestaurant && (
            <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as "dine_in" | "takeaway" | "delivery")}
                  className="px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <option value="dine_in">Dine-In</option>
                  <option value="takeaway">Takeaway</option>
                  <option value="delivery">Delivery</option>
                </select>
                <input
                  type="text"
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                  placeholder="Table # (e.g. T4)"
                  className="w-28 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  value={kitchenNote}
                  onChange={(e) => setKitchenNote(e.target.value)}
                  placeholder="Kitchen note (e.g. No onion)"
                  className="w-40 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <button
                type="button"
                disabled={cart.length === 0 || sendingKot}
                onClick={async () => {
                  if (cart.length === 0) return;
                  setSendingKot(true);
                  try {
                    const summary = cart.map((c) => `${c.quantity}× ${c.item.name}`).join(", ");
                    const res = await fetch("/api/accounting/restaurant/kots", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        orderType,
                        tableName: tableName.trim() || null,
                        itemsSummary: summary,
                        notes: kitchenNote.trim() || null,
                      }),
                    });
                    const d = await res.json();
                    if (res.ok && d.kot) {
                      showToast(`Sent ${d.kot.kot_number} to Kitchen!`);
                      setKitchenNote("");
                    }
                  } finally {
                    setSendingKot(false);
                  }
                }}
                className="px-2.5 py-1 text-xs font-semibold rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] disabled:opacity-40 cursor-pointer"
              >
                {sendingKot ? "Sending…" : "Send KOT"}
              </button>
            </div>
          )}

          {isJewellery && metalRates && (
            <div className="p-2.5 rounded-[2px] border border-[#F2C14E]/50 bg-[#F2C14E]/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-bold uppercase text-[11px] text-[#28282E] dark:text-[#F2C14E]">
                Today&apos;s Rates (/g):
              </span>
              <div className="flex flex-wrap gap-3">
                {metalRates.gold24k ? <span>24K: ₹{metalRates.gold24k}</span> : null}
                {metalRates.gold22k ? <span>22K: ₹{metalRates.gold22k}</span> : null}
                {metalRates.gold18k ? <span>18K: ₹{metalRates.gold18k}</span> : null}
                {metalRates.silverGram ? <span>Silver: ₹{metalRates.silverGram}</span> : null}
              </div>
            </div>
          )}

          {isHardware && (
            <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                Box / Sq.Ft Calculator
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  value={calcSqft}
                  onChange={(e) => setCalcSqft(e.target.value)}
                  placeholder="Needed sq.ft"
                  className="w-24 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <span className="text-[11px] text-[var(--text-muted)]">÷</span>
                <input
                  type="number"
                  min={0.1}
                  step="0.1"
                  value={calcPerBox}
                  onChange={(e) => setCalcPerBox(e.target.value)}
                  placeholder="Sq.ft/box"
                  className="w-20 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <button
                  type="button"
                  disabled={cart.length === 0 || !(Number(calcSqft) > 0) || !(Number(calcPerBox) > 0)}
                  onClick={() => {
                    const boxes = Math.ceil(Number(calcSqft) / Number(calcPerBox));
                    const last = cart[cart.length - 1];
                    setCart((prev) =>
                      prev.map((c, idx) => (idx === prev.length - 1 ? { ...c, quantity: boxes } : c))
                    );
                    showToast(`Set ${last.item.name} → ${boxes} boxes (${boxes * Number(calcPerBox)} sq.ft)`);
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] disabled:opacity-40 cursor-pointer"
                >
                  {Number(calcSqft) > 0 && Number(calcPerBox) > 0
                    ? `Apply ${Math.ceil(Number(calcSqft) / Number(calcPerBox))} Boxes`
                    : "Apply to Last Item"}
                </button>
              </div>
            </div>
          )}

          {(isGrocery || isBakery) && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 flex items-center justify-between gap-2">
                  <div className="text-[11px] text-[var(--text-main)]">
                    <span className="font-semibold text-[#6B5B7B]">Kirana Khata:</span>{" "}
                    {selectedCustomer && !selectedCustomer.is_walk_in
                      ? `Bill to ${selectedCustomer.name}'s monthly credit account`
                      : "Select a customer above to allow Khata credit"}
                  </div>
                  <button
                    type="button"
                    disabled={!selectedCustomer || selectedCustomer.is_walk_in}
                    onClick={() => {
                      setTenders([{ method: "cash", amountRupees: "0", reference: "" }]);
                      showToast("Set to ₹0 paid now — click Complete Sale to add to Khata.");
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    Add to Khata (₹0)
                  </button>
                </div>
              )}

              {tenders.map((t, idx) => {
                const parseRowPaise = (val: string) => {
                  try {
                    return Math.max(0, toPaise(val || "0"));
                  } catch {
                    return 0;
                  }
                };
                const priorRowsPaise = tenders
                  .slice(0, idx)
                  .reduce((acc, row) => acc + parseRowPaise(row.amountRupees), 0);
                const otherRowsPaise = tenders.reduce(
                  (acc, row, i) => (i === idx ? acc : acc + parseRowPaise(row.amountRupees)),
                  0
                );
                const leftAfterPriorPaise = Math.max(0, totals.total_paise - priorRowsPaise);
                const remainingForThisRowPaise = Math.max(0, totals.total_paise - otherRowsPaise);
                const thisRowPaise = parseRowPaise(t.amountRupees);
                const cashReturnPaise =
                  t.method === "cash" ? Math.max(0, thisRowPaise - remainingForThisRowPaise) : 0;

                const updateRowAmount = (nextVal: string) => {
                  setTenders((prev) => {
                    const updated = prev.map((x, i) =>
                      i === idx ? { ...x, amountRupees: nextVal } : x
                    );
                    if (updated.length === 2 && idx === 0) {
                      const firstPaise = parseRowPaise(nextVal);
                      const autoSecondPaise = Math.max(0, totals.total_paise - firstPaise);
                      updated[1] = { ...updated[1], amountRupees: fromPaise(autoSecondPaise) };
                    }
                    return updated;
                  });
                };

                return (
                  <div key={idx} className="p-3 rounded-[2px] border border-[var(--border-subtle)] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="inline-flex gap-1">
                        {(["cash", "upi", "card"] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() =>
                              setTenders((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, method: m } : x))
                              )
                            }
                            className={`px-2.5 py-1 text-xs uppercase rounded-[2px] border cursor-pointer ${
                              t.method === m
                                ? "bg-[#6B5B7B] text-white border-[#6B5B7B] font-semibold"
                                : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-2">
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => updateRowAmount(fromPaise(leftAfterPriorPaise))}
                            className="px-2 py-0.5 text-[11px] font-mono rounded-[2px] bg-[#F4F0F7] border border-[#6B5B7B]/40 text-[#6B5B7B] hover:bg-[#6B5B7B]/10 cursor-pointer"
                            title="Fill remaining amount left to receive"
                          >
                            Left to receive: ₹{fromPaise(leftAfterPriorPaise)}
                          </button>
                        )}
                        {tenders.length > 1 ? (
                          <button
                            type="button"
                            onClick={() => setTenders((prev) => prev.filter((_, i) => i !== idx))}
                            className="text-xs text-rose-600 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-medium text-[var(--text-muted)] mb-0.5">
                          {t.method === "cash" ? "Money received (₹)" : "Amount (₹)"}
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={t.amountRupees}
                          onChange={(e) => updateRowAmount(e.target.value)}
                          placeholder="Amount ₹"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                        />
                      </div>
                      {t.method === "cash" ? (
                        <div>
                          <label className="block text-[10px] font-medium text-[var(--text-muted)] mb-0.5">
                            Money to return (₹)
                          </label>
                          <div
                            className={`w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-[2px] border ${
                              cashReturnPaise > 0
                                ? "bg-[#FEF9EC] border-[#F2C14E] text-[#28282E]"
                                : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)]"
                            }`}
                          >
                            ₹{fromPaise(cashReturnPaise)}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[10px] text-[var(--text-muted)] mb-0.5">
                            Reference (optional)
                          </label>
                          <input
                            type="text"
                            value={t.reference}
                            onChange={(e) =>
                              setTenders((prev) =>
                                prev.map((x, i) => (i === idx ? { ...x, reference: e.target.value } : x))
                              )
                            }
                            placeholder="UPI ref / last 4 digits"
                            className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                          />
                        </div>
                      )}
                    </div>

                    {t.method === "cash" ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] text-[var(--text-muted)] mr-0.5">Quick cash:</span>
                        <button
                          type="button"
                          onClick={() => updateRowAmount(fromPaise(remainingForThisRowPaise))}
                          className="px-2 py-0.5 text-[11px] font-mono rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] cursor-pointer"
                        >
                          Exact (₹{fromPaise(remainingForThisRowPaise)})
                        </button>
                        {[100, 200, 500, 1000, 2000].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => updateRowAmount(String(amt))}
                            className="px-2 py-0.5 text-[11px] font-mono rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] cursor-pointer"
                          >
                            ₹{amt}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  const currentSumPaise = tenders.reduce((acc, row) => {
                    try {
                      return acc + Math.max(0, toPaise(row.amountRupees || "0"));
                    } catch {
                      return acc;
                    }
                  }, 0);
                  const rem = Math.max(0, totals.total_paise - currentSumPaise);
                  setTenders((prev) => [
                    ...prev,
                    {
                      method: prev.some((p) => p.method === "upi") ? "cash" : "upi",
                      amountRupees: rem > 0 ? fromPaise(rem) : "",
                      reference: "",
                    },
                  ]);
                }}
                className="text-xs font-medium text-[#6B5B7B] hover:underline cursor-pointer"
              >
                + Add another payment method
              </button>
            </div>

            {tenderValidation.ok ? (
              <div className="p-3 rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E] space-y-1 text-xs">
                <div className="flex items-center justify-between text-[var(--text-muted)]">
                  <span>Total tendered</span>
                  <span className="font-mono">
                    ₹{fromPaise(tenderValidation.data.totalAppliedPaise + tenderValidation.data.changeDuePaise)}
                  </span>
                </div>
                <div className="flex items-center justify-between font-semibold text-[#28282E]">
                  <span>
                    {tenderValidation.data.changeDuePaise > 0
                      ? "Return change"
                      : "Change due"}
                  </span>
                  <span className="font-mono text-sm">
                    ₹{fromPaise(tenderValidation.data.changeDuePaise)}
                  </span>
                </div>
                {tenderValidation.data.changeDuePaise > 0 && (
                  <div className="pt-2 mt-1 border-t border-[#F2C14E]/60 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#28282E]">
                        Change given from:
                      </span>
                      <div className="inline-flex border border-[#28282E]/25 rounded-[2px] bg-white p-0.5">
                        <button
                          type="button"
                          onClick={() => setChangeSource("drawer")}
                          className={`px-2 py-0.5 text-[11px] rounded-[2px] cursor-pointer ${
                            changeSource === "drawer"
                              ? "bg-[#28282E] text-white font-medium"
                              : "text-[#28282E]"
                          }`}
                        >
                          Cash Drawer
                        </button>
                        <button
                          type="button"
                          onClick={() => setChangeSource("staff")}
                          className={`px-2 py-0.5 text-[11px] rounded-[2px] cursor-pointer ${
                            changeSource === "staff"
                              ? "bg-[#6B5B7B] text-white font-medium"
                              : "text-[#28282E]"
                          }`}
                        >
                          Staff Pocket
                        </button>
                      </div>
                    </div>
                    {changeSource === "staff" && (
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={changeStaffName}
                          onChange={(e) => setChangeStaffName(e.target.value)}
                          placeholder="Staff name (leave blank for yourself)"
                          className="w-full px-2.5 py-1.5 rounded-[2px] border border-[#28282E]/25 bg-white text-xs text-[#28282E] outline-none focus:border-[#6B5B7B]"
                        />
                        <p className="text-[10px] text-[#555562]">
                          Drawer keeps full cash tendered; ₹
                          {fromPaise(tenderValidation.data.changeDuePaise)} will be logged as owed
                          to staff so you can pay them back anytime.
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 rounded-[2px] bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {tenderValidation.error}
              </div>
            )}

            <button
              type="button"
              disabled={!tenderValidation.ok || submittingSale}
              onClick={() => void handleCompleteSale()}
              className="w-full px-4 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] disabled:opacity-50 text-[#28282E] text-xs font-semibold cursor-pointer"
            >
              {submittingSale ? "Completing sale..." : "Complete sale"}
            </button>
          </div>
        </div>
      ) : null}

      {/* Receipt Modal + Print View (80mm thermal or A4) */}
      {receipt ? (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 print:static print:bg-transparent print:p-0">
          <div
            className={`bg-white text-[#28282E] border border-[#E3E0E8] rounded-[2px] p-5 space-y-4 w-full max-h-[92vh] overflow-y-auto ${
              printStyle === "thermal" ? "max-w-[320px]" : "max-w-xl"
            } print:border-0 print:shadow-none print:max-h-none`}
          >
            <div className="flex items-center justify-between print:hidden">
              {receipt.isHistorical ? (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#28282E]">
                  <Receipt className="w-4 h-4 text-[#6B5B7B]" />
                  <span>
                    {receipt.invoice.status === "cancelled" ? "Voided bill" : "Bill receipt"}
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 text-emerald-700 text-xs font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Sale completed</span>
                </div>
              )}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPrintStyle((s) => (s === "thermal" ? "a4" : "thermal"))}
                  className="px-2 py-1 text-[11px] rounded-[2px] border border-[#E3E0E8] cursor-pointer"
                >
                  {printStyle === "thermal" ? "80mm" : "A4"}
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-2.5 py-1 text-xs rounded-[2px] border border-[#E3E0E8] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            {receipt.warnings.length > 0 ? (
              <div className="p-2.5 rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E] text-[11px] space-y-1 print:hidden">
                {receipt.warnings.map((w) => (
                  <p key={w.item_id} className="flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>{w.message}</span>
                  </p>
                ))}
              </div>
            ) : null}

            <div className="space-y-2 text-xs font-mono">
              <div className="text-center border-b border-dashed border-[#E3E0E8] pb-2">
                {receipt.businessName ? (
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B5B7B]">
                    {receipt.businessName}
                  </p>
                ) : null}
                {isGrocery && fssaiNumber ? (
                  <p className="text-[10px] font-mono text-[#555562]">
                    FSSAI: {fssaiNumber}
                  </p>
                ) : null}
                <p className="font-semibold text-sm">{receipt.invoice.invoice_number}</p>
                <p className="text-[11px] text-[#555562]">
                  {receipt.createdAt ? new Date(receipt.createdAt).toLocaleString("en-IN") : ""}
                </p>
                {receipt.customerName ? (
                  <p className="text-[11px] text-[#555562]">{receipt.customerName}</p>
                ) : null}
                {isHardware && receipt.contractorName ? (
                  <p className="text-[10px] text-[#555562]">Contractor: {receipt.contractorName}</p>
                ) : null}
                {isHardware && receipt.siteAddress ? (
                  <p className="text-[10px] text-[#555562]">Site: {receipt.siteAddress}</p>
                ) : null}
              </div>
              <div className="space-y-1 border-b border-dashed border-[#E3E0E8] pb-2">
                {receipt.linesSnapshot.map((l, i) => (
                  <div key={i} className="space-y-0.5">
                    <div className="flex justify-between gap-2">
                      <span className="truncate">
                        {l.name} × {l.quantity}
                      </span>
                      <span>₹{fromPaise(Math.round(l.unitPricePaise * l.quantity))}</span>
                    </div>
                    {isServices && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-1">
                  <label className="block text-[11px] font-medium text-[#6B5B7B]">
                    Assigned Staff / Stylist / Technician (optional)
                  </label>
                  <input
                    type="text"
                    value={salespersonName}
                    onChange={(e) => setSalespersonName(e.target.value)}
                    placeholder="e.g. Priya / Technician 1"
                    className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
              )}

              {isPharmacy && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Pharmacy: Patient &amp; Doctor Rx
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Patient Name"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={doctorName}
                      onChange={(e) => setDoctorName(e.target.value)}
                      placeholder="Doctor Name"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={prescriptionNo}
                      onChange={(e) => setPrescriptionNo(e.target.value)}
                      placeholder="Rx / Prescription #"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isBookstore && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Bookstore: Gift Wrap &amp; Voucher
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={giftNote}
                      onChange={(e) => setGiftNote(e.target.value)}
                      placeholder="Gift Message / Wrap Note"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={voucherCode}
                      onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                      placeholder="Gift Voucher Code"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={voucherAmount}
                      onChange={(e) => {
                        setVoucherAmount(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Redeem ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isJewellery && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Jewellery: Old Gold Exchange
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={oldGoldDesc}
                      onChange={(e) => setOldGoldDesc(e.target.value)}
                      placeholder="Old Gold Item"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.001"
                      value={oldGoldWeight}
                      onChange={(e) => setOldGoldWeight(e.target.value)}
                      placeholder="Weight (g)"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={oldGoldPurity}
                      onChange={(e) => setOldGoldPurity(e.target.value)}
                      placeholder="Purity (22K)"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={oldGoldValue}
                      onChange={(e) => {
                        setOldGoldValue(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Exchange ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isRestaurant && (
            <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as "dine_in" | "takeaway" | "delivery")}
                  className="px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <option value="dine_in">Dine-In</option>
                  <option value="takeaway">Takeaway</option>
                  <option value="delivery">Delivery</option>
                </select>
                <input
                  type="text"
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                  placeholder="Table # (e.g. T4)"
                  className="w-28 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  value={kitchenNote}
                  onChange={(e) => setKitchenNote(e.target.value)}
                  placeholder="Kitchen note (e.g. No onion)"
                  className="w-40 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <button
                type="button"
                disabled={cart.length === 0 || sendingKot}
                onClick={async () => {
                  if (cart.length === 0) return;
                  setSendingKot(true);
                  try {
                    const summary = cart.map((c) => `${c.quantity}× ${c.item.name}`).join(", ");
                    const res = await fetch("/api/accounting/restaurant/kots", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        orderType,
                        tableName: tableName.trim() || null,
                        itemsSummary: summary,
                        notes: kitchenNote.trim() || null,
                      }),
                    });
                    const d = await res.json();
                    if (res.ok && d.kot) {
                      showToast(`Sent ${d.kot.kot_number} to Kitchen!`);
                      setKitchenNote("");
                    }
                  } finally {
                    setSendingKot(false);
                  }
                }}
                className="px-2.5 py-1 text-xs font-semibold rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] disabled:opacity-40 cursor-pointer"
              >
                {sendingKot ? "Sending…" : "Send KOT"}
              </button>
            </div>
          )}

          {isJewellery && metalRates && (
            <div className="p-2.5 rounded-[2px] border border-[#F2C14E]/50 bg-[#F2C14E]/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-bold uppercase text-[11px] text-[#28282E] dark:text-[#F2C14E]">
                Today&apos;s Rates (/g):
              </span>
              <div className="flex flex-wrap gap-3">
                {metalRates.gold24k ? <span>24K: ₹{metalRates.gold24k}</span> : null}
                {metalRates.gold22k ? <span>22K: ₹{metalRates.gold22k}</span> : null}
                {metalRates.gold18k ? <span>18K: ₹{metalRates.gold18k}</span> : null}
                {metalRates.silverGram ? <span>Silver: ₹{metalRates.silverGram}</span> : null}
              </div>
            </div>
          )}

          {isHardware && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Hardware: Contractor &amp; Site Dispatch
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={contractorName}
                      onChange={(e) => setContractorName(e.target.value)}
                      placeholder="Contractor / Mason"
                      className="sm:col-span-2 px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.5"
                      value={contractorCommPct}
                      onChange={(e) => setContractorCommPct(e.target.value)}
                      placeholder="Comm %"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={siteAddress}
                      onChange={(e) => setSiteAddress(e.target.value)}
                      placeholder="Site Delivery Address (creates Challan)"
                      className="sm:col-span-2 px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={siteVehicle}
                      onChange={(e) => setSiteVehicle(e.target.value)}
                      placeholder="Vehicle / Driver"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isElectronics && ((l.serials && l.serials.length > 0) || (l.warrantyMonths && l.warrantyMonths > 0)) && (
                      <div className="text-[10px] text-[#555562]">
                        {l.serials && l.serials.length > 0 ? `IMEI/SN: ${l.serials.join(", ")}` : ""}
                        {l.serials && l.serials.length > 0 && l.warrantyMonths ? " · " : ""}
                        {l.warrantyMonths ? `Warranty: ${l.warrantyMonths} mo` : ""}
                      </div>
                    )}
                    {isJewellery && l.jewelleryMeta && (
                      <div className="text-[10px] text-[#555562]">{l.jewelleryMeta}</div>
                    )}
                  </div>
                ))}
              </div>
              <div className="space-y-0.5">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>₹{fromPaise(receipt.invoice.subtotal_paise)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Tax</span>
                  <span>₹{fromPaise(receipt.invoice.tax_total_paise)}</span>
                </div>
                <div className="flex justify-between font-bold text-sm pt-1">
                  <span>Total</span>
                  <span>₹{fromPaise(receipt.invoice.total_paise)}</span>
                </div>
                {isJewellery && receipt.oldGoldSummary && (
                  <div className="text-[10px] text-[#6B5B7B] text-center pt-0.5">
                    Old Gold Exchange: {receipt.oldGoldSummary}
                  </div>
                )}
                {isBookstore && receipt.giftNote && (
                  <div className="text-[10px] text-[#6B5B7B] text-center pt-0.5">
                    Gift Note: {receipt.giftNote}
                  </div>
                )}
                {isPharmacy && receipt.rxSummary && (
                  <div className="text-[10px] text-[#6B5B7B] text-center pt-0.5">
                    {receipt.rxSummary}
                  </div>
                )}
                {isServices && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-1">
                  <label className="block text-[11px] font-medium text-[#6B5B7B]">
                    Assigned Staff / Stylist / Technician (optional)
                  </label>
                  <input
                    type="text"
                    value={salespersonName}
                    onChange={(e) => setSalespersonName(e.target.value)}
                    placeholder="e.g. Priya / Technician 1"
                    className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
              )}

              {isPharmacy && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Pharmacy: Patient &amp; Doctor Rx
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Patient Name"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={doctorName}
                      onChange={(e) => setDoctorName(e.target.value)}
                      placeholder="Doctor Name"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={prescriptionNo}
                      onChange={(e) => setPrescriptionNo(e.target.value)}
                      placeholder="Rx / Prescription #"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isBookstore && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Bookstore: Gift Wrap &amp; Voucher
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={giftNote}
                      onChange={(e) => setGiftNote(e.target.value)}
                      placeholder="Gift Message / Wrap Note"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={voucherCode}
                      onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                      placeholder="Gift Voucher Code"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={voucherAmount}
                      onChange={(e) => {
                        setVoucherAmount(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Redeem ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isJewellery && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Jewellery: Old Gold Exchange
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={oldGoldDesc}
                      onChange={(e) => setOldGoldDesc(e.target.value)}
                      placeholder="Old Gold Item"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.001"
                      value={oldGoldWeight}
                      onChange={(e) => setOldGoldWeight(e.target.value)}
                      placeholder="Weight (g)"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={oldGoldPurity}
                      onChange={(e) => setOldGoldPurity(e.target.value)}
                      placeholder="Purity (22K)"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={oldGoldValue}
                      onChange={(e) => {
                        setOldGoldValue(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Exchange ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isRestaurant && (
            <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as "dine_in" | "takeaway" | "delivery")}
                  className="px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <option value="dine_in">Dine-In</option>
                  <option value="takeaway">Takeaway</option>
                  <option value="delivery">Delivery</option>
                </select>
                <input
                  type="text"
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                  placeholder="Table # (e.g. T4)"
                  className="w-28 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  value={kitchenNote}
                  onChange={(e) => setKitchenNote(e.target.value)}
                  placeholder="Kitchen note (e.g. No onion)"
                  className="w-40 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <button
                type="button"
                disabled={cart.length === 0 || sendingKot}
                onClick={async () => {
                  if (cart.length === 0) return;
                  setSendingKot(true);
                  try {
                    const summary = cart.map((c) => `${c.quantity}× ${c.item.name}`).join(", ");
                    const res = await fetch("/api/accounting/restaurant/kots", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        orderType,
                        tableName: tableName.trim() || null,
                        itemsSummary: summary,
                        notes: kitchenNote.trim() || null,
                      }),
                    });
                    const d = await res.json();
                    if (res.ok && d.kot) {
                      showToast(`Sent ${d.kot.kot_number} to Kitchen!`);
                      setKitchenNote("");
                    }
                  } finally {
                    setSendingKot(false);
                  }
                }}
                className="px-2.5 py-1 text-xs font-semibold rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] disabled:opacity-40 cursor-pointer"
              >
                {sendingKot ? "Sending…" : "Send KOT"}
              </button>
            </div>
          )}

          {isJewellery && metalRates && (
            <div className="p-2.5 rounded-[2px] border border-[#F2C14E]/50 bg-[#F2C14E]/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-bold uppercase text-[11px] text-[#28282E] dark:text-[#F2C14E]">
                Today&apos;s Rates (/g):
              </span>
              <div className="flex flex-wrap gap-3">
                {metalRates.gold24k ? <span>24K: ₹{metalRates.gold24k}</span> : null}
                {metalRates.gold22k ? <span>22K: ₹{metalRates.gold22k}</span> : null}
                {metalRates.gold18k ? <span>18K: ₹{metalRates.gold18k}</span> : null}
                {metalRates.silverGram ? <span>Silver: ₹{metalRates.silverGram}</span> : null}
              </div>
            </div>
          )}

          {isHardware && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Hardware: Contractor &amp; Site Dispatch
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={contractorName}
                      onChange={(e) => setContractorName(e.target.value)}
                      placeholder="Contractor / Mason"
                      className="sm:col-span-2 px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step="0.5"
                      value={contractorCommPct}
                      onChange={(e) => setContractorCommPct(e.target.value)}
                      placeholder="Comm %"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={siteAddress}
                      onChange={(e) => setSiteAddress(e.target.value)}
                      placeholder="Site Delivery Address (creates Challan)"
                      className="sm:col-span-2 px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={siteVehicle}
                      onChange={(e) => setSiteVehicle(e.target.value)}
                      placeholder="Vehicle / Driver"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isElectronics && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                      Electronics: IMEI / Serial &amp; Trade-In
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        void fetch("/api/accounting/electronics/serials?status=in_stock", {
                          cache: "no-store",
                        })
                          .then((r) => (r.ok ? r.json() : null))
                          .then((d) => {
                            if (d?.serials) setAvailableSerials(d.serials);
                          });
                      }}
                      className="text-[10px] text-[#6B5B7B] hover:underline cursor-pointer"
                    >
                      Load in-stock IMEIs
                    </button>
                  </div>
                  {cart.map((c) => {
                    const itemSerials = availableSerials.filter((s) => s.item_id === c.item.id);
                    return (
                      <div key={c.item.id} className="space-y-1">
                        <label className="block text-[11px] font-medium">
                          {c.item.name} — IMEI / Serial # {c.item.requires_serial ? "*" : "(optional)"}
                        </label>
                        <input
                          type="text"
                          value={serialMap[c.item.id] ?? ""}
                          onChange={(e) =>
                            setSerialMap((prev) => ({ ...prev, [c.item.id]: e.target.value }))
                          }
                          placeholder="Enter IMEI / Serial # (comma-separated if qty > 1)"
                          className="w-full px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                        />
                        {itemSerials.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {itemSerials.slice(0, 8).map((sn) => (
                              <button
                                key={sn.id}
                                type="button"
                                onClick={() => {
                                  const existing = (serialMap[c.item.id] || "")
                                    .split(",")
                                    .map((x) => x.trim())
                                    .filter(Boolean);
                                  if (!existing.includes(sn.serial_number)) {
                                    setSerialMap((prev) => ({
                                      ...prev,
                                      [c.item.id]: [...existing, sn.serial_number].join(", "),
                                    }));
                                  }
                                }}
                                className="px-1.5 py-0.5 text-[10px] font-mono rounded-[2px] border border-[#6B5B7B]/40 bg-[var(--bg-surface)] text-[#6B5B7B] hover:bg-[#6B5B7B] hover:text-white cursor-pointer"
                              >
                                + {sn.serial_number}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <div className="pt-2 border-t border-[var(--border-subtle)]/60 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={tradeInDevice}
                      onChange={(e) => setTradeInDevice(e.target.value)}
                      placeholder="Trade-In Old Device"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={tradeInSerial}
                      onChange={(e) => setTradeInSerial(e.target.value)}
                      placeholder="Old IMEI / Serial"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={tradeInValue}
                      onChange={(e) => {
                        setTradeInValue(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Trade-In ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isServices && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-1">
                  <label className="block text-[11px] font-medium text-[#6B5B7B]">
                    Assigned Staff / Stylist / Technician (optional)
                  </label>
                  <input
                    type="text"
                    value={salespersonName}
                    onChange={(e) => setSalespersonName(e.target.value)}
                    placeholder="e.g. Priya / Technician 1"
                    className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
              )}

              {isPharmacy && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Pharmacy: Patient &amp; Doctor Rx
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Patient Name"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={doctorName}
                      onChange={(e) => setDoctorName(e.target.value)}
                      placeholder="Doctor Name"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={prescriptionNo}
                      onChange={(e) => setPrescriptionNo(e.target.value)}
                      placeholder="Rx / Prescription #"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isBookstore && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Bookstore: Gift Wrap &amp; Voucher
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={giftNote}
                      onChange={(e) => setGiftNote(e.target.value)}
                      placeholder="Gift Message / Wrap Note"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={voucherCode}
                      onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                      placeholder="Gift Voucher Code"
                      className="px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={voucherAmount}
                      onChange={(e) => {
                        setVoucherAmount(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Redeem ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isJewellery && (
                <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Jewellery: Old Gold Exchange
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={oldGoldDesc}
                      onChange={(e) => setOldGoldDesc(e.target.value)}
                      placeholder="Old Gold Item"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.001"
                      value={oldGoldWeight}
                      onChange={(e) => setOldGoldWeight(e.target.value)}
                      placeholder="Weight (g)"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="text"
                      value={oldGoldPurity}
                      onChange={(e) => setOldGoldPurity(e.target.value)}
                      placeholder="Purity (22K)"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                    <input
                      type="number"
                      min={0}
                      value={oldGoldValue}
                      onChange={(e) => {
                        setOldGoldValue(e.target.value);
                        setDiscountType("flat");
                        setDiscountStr(e.target.value || "0");
                      }}
                      placeholder="Exchange ₹"
                      className="px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    />
                  </div>
                </div>
              )}

              {isRestaurant && (
            <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as "dine_in" | "takeaway" | "delivery")}
                  className="px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                >
                  <option value="dine_in">Dine-In</option>
                  <option value="takeaway">Takeaway</option>
                  <option value="delivery">Delivery</option>
                </select>
                <input
                  type="text"
                  value={tableName}
                  onChange={(e) => setTableName(e.target.value)}
                  placeholder="Table # (e.g. T4)"
                  className="w-28 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <input
                  type="text"
                  value={kitchenNote}
                  onChange={(e) => setKitchenNote(e.target.value)}
                  placeholder="Kitchen note (e.g. No onion)"
                  className="w-40 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
              </div>
              <button
                type="button"
                disabled={cart.length === 0 || sendingKot}
                onClick={async () => {
                  if (cart.length === 0) return;
                  setSendingKot(true);
                  try {
                    const summary = cart.map((c) => `${c.quantity}× ${c.item.name}`).join(", ");
                    const res = await fetch("/api/accounting/restaurant/kots", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        orderType,
                        tableName: tableName.trim() || null,
                        itemsSummary: summary,
                        notes: kitchenNote.trim() || null,
                      }),
                    });
                    const d = await res.json();
                    if (res.ok && d.kot) {
                      showToast(`Sent ${d.kot.kot_number} to Kitchen!`);
                      setKitchenNote("");
                    }
                  } finally {
                    setSendingKot(false);
                  }
                }}
                className="px-2.5 py-1 text-xs font-semibold rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] disabled:opacity-40 cursor-pointer"
              >
                {sendingKot ? "Sending…" : "Send KOT"}
              </button>
            </div>
          )}

          {isJewellery && metalRates && (
            <div className="p-2.5 rounded-[2px] border border-[#F2C14E]/50 bg-[#F2C14E]/10 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="font-bold uppercase text-[11px] text-[#28282E] dark:text-[#F2C14E]">
                Today&apos;s Rates (/g):
              </span>
              <div className="flex flex-wrap gap-3">
                {metalRates.gold24k ? <span>24K: ₹{metalRates.gold24k}</span> : null}
                {metalRates.gold22k ? <span>22K: ₹{metalRates.gold22k}</span> : null}
                {metalRates.gold18k ? <span>18K: ₹{metalRates.gold18k}</span> : null}
                {metalRates.silverGram ? <span>Silver: ₹{metalRates.silverGram}</span> : null}
              </div>
            </div>
          )}

          {isHardware && (
            <div className="p-2.5 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                Box / Sq.Ft Calculator
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  value={calcSqft}
                  onChange={(e) => setCalcSqft(e.target.value)}
                  placeholder="Needed sq.ft"
                  className="w-24 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <span className="text-[11px] text-[var(--text-muted)]">÷</span>
                <input
                  type="number"
                  min={0.1}
                  step="0.1"
                  value={calcPerBox}
                  onChange={(e) => setCalcPerBox(e.target.value)}
                  placeholder="Sq.ft/box"
                  className="w-20 px-2 py-1 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                />
                <button
                  type="button"
                  disabled={cart.length === 0 || !(Number(calcSqft) > 0) || !(Number(calcPerBox) > 0)}
                  onClick={() => {
                    const boxes = Math.ceil(Number(calcSqft) / Number(calcPerBox));
                    const last = cart[cart.length - 1];
                    setCart((prev) =>
                      prev.map((c, idx) => (idx === prev.length - 1 ? { ...c, quantity: boxes } : c))
                    );
                    showToast(`Set ${last.item.name} → ${boxes} boxes (${boxes * Number(calcPerBox)} sq.ft)`);
                  }}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-[2px] bg-[#6B5B7B] text-white hover:bg-[#8E7D9F] disabled:opacity-40 cursor-pointer"
                >
                  {Number(calcSqft) > 0 && Number(calcPerBox) > 0
                    ? `Apply ${Math.ceil(Number(calcSqft) / Number(calcPerBox))} Boxes`
                    : "Apply to Last Item"}
                </button>
              </div>
            </div>
          )}

          {(isGrocery || isBakery) && (() => {
                  const savedPaise = receipt.linesSnapshot.reduce((acc, l) => {
                    const mrpPaise =
                      l.mrpPaise ?? items.find((i) => i.name === l.name)?.mrp_paise ?? null;
                    if (mrpPaise && mrpPaise > l.unitPricePaise) {
                      return acc + Math.round((mrpPaise - l.unitPricePaise) * l.quantity);
                    }
                    return acc;
                  }, 0);
                  return savedPaise > 0 ? (
                    <div className="text-[11px] font-medium text-emerald-700 text-center pt-0.5">
                      You saved ₹{fromPaise(savedPaise)} on MRP!
                    </div>
                  ) : null;
                })()}
                {receipt.payments.length > 0 ? (
                  <div className="pt-1.5 border-t border-dashed border-[#E3E0E8] space-y-0.5 text-[11px] text-[#555562]">
                    {receipt.payments.map((p) => (
                      <div key={p.id} className="flex justify-between uppercase">
                        <span>Paid ({p.method})</span>
                        <span>₹{fromPaise(p.amount_paise)}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
                {receipt.changeDuePaise > 0 ? (
                  <div className="flex justify-between text-[#6B5B7B]">
                    <span>Change due</span>
                    <span>₹{fromPaise(receipt.changeDuePaise)}</span>
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 print:hidden">
              {receipt.customerPhone ? (
                <a
                  href={buildWhatsAppLink(
                    receipt.customerPhone,
                    `Receipt ${receipt.invoice.invoice_number}: Total ₹${fromPaise(receipt.invoice.total_paise)}. Thank you!`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 px-3 py-2 rounded-[2px] bg-[#6B5B7B] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>Send on WhatsApp</span>
                </a>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setReceipt(null);
                  barcodeRef.current?.focus();
                }}
                className="flex-1 px-3 py-2 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-xs font-semibold cursor-pointer"
              >
                {receipt.isHistorical ? "Close" : "New sale"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Held Bills Drawer */}
      {holdsOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 print:hidden">
          <div className="w-full max-w-md bg-[var(--bg-surface)] h-full p-5 flex flex-col border-l border-[var(--border-subtle)] space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-sm font-semibold">Held bills (expire after 24h)</h2>
              <button type="button" onClick={() => setHoldsOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {holds.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No held bills.</p>
              ) : (
                holds.map((h) => (
                  <div
                    key={h.id}
                    className="p-3 rounded-[2px] border border-[var(--border-subtle)] flex items-center justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-semibold">{h.label}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {h.cart.length} item(s)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void restoreHold(h)}
                      className="px-2.5 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-xs font-semibold cursor-pointer"
                    >
                      Resume
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Session Sales & Previous Sessions Drawer */}
      {salesOpen ? (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 print:hidden">
          <div className="w-full max-w-lg bg-[var(--bg-surface)] h-full p-5 flex flex-col border-l border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h2 className="text-sm font-semibold">Sales &amp; Past Sessions</h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Click any bill to open and print its receipt
                </p>
              </div>
              <button type="button" onClick={() => setSalesOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {canDiscountOrPrice && (
              <div className="grid grid-cols-3 gap-1 p-1 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setSalesTab("session");
                    setFilterSessionId(null);
                    setFilterSessionLabel(null);
                    void fetchSalesPage({ tab: "session", page: 1, q: salesSearch });
                  }}
                  className={`px-2 py-1.5 rounded-[2px] font-medium cursor-pointer ${
                    salesTab === "session"
                      ? "bg-[#6B5B7B] text-white"
                      : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                  }`}
                >
                  This Session
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSalesTab("all");
                    void fetchSalesPage({
                      tab: "all",
                      page: 1,
                      q: salesSearch,
                      overrideSessionId: filterSessionId,
                    });
                  }}
                  className={`px-2 py-1.5 rounded-[2px] font-medium cursor-pointer ${
                    salesTab === "all"
                      ? "bg-[#6B5B7B] text-white"
                      : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                  }`}
                >
                  All Past Bills
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSalesTab("sessions");
                    void fetchSessionsPage(1);
                  }}
                  className={`px-2 py-1.5 rounded-[2px] font-medium cursor-pointer ${
                    salesTab === "sessions"
                      ? "bg-[#6B5B7B] text-white"
                      : "text-[var(--text-muted)] hover:text-[var(--text-main)]"
                  }`}
                >
                  Sessions
                </button>
              </div>
            )}

            {salesTab !== "sessions" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void fetchSalesPage({
                    tab: salesTab === "all" && canDiscountOrPrice ? "all" : "session",
                    page: 1,
                    q: salesSearch,
                    overrideSessionId: filterSessionId,
                  });
                }}
                className="flex items-center gap-1.5"
              >
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={salesSearch}
                    onChange={(e) => setSalesSearch(e.target.value)}
                    placeholder="Search bill # or customer..."
                    className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] cursor-pointer"
                >
                  Search
                </button>
              </form>
            )}

            {salesTab === "all" && filterSessionId && (
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[2px] bg-[#F4F0F7] border border-[#6B5B7B]/30 text-[11px] text-[#28282E]">
                <span>Session: {filterSessionLabel}</span>
                <button
                  type="button"
                  onClick={() => {
                    setFilterSessionId(null);
                    setFilterSessionLabel(null);
                    void fetchSalesPage({ tab: "all", page: 1, q: salesSearch, overrideSessionId: null });
                  }}
                  className="text-[#6B5B7B] hover:underline cursor-pointer"
                >
                  Show all sessions
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto space-y-2">
              {salesTab === "sessions" ? (
                sessionsLoading ? (
                  <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] py-4">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Loading sessions...</span>
                  </div>
                ) : pastSessions.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)]">No register sessions found.</p>
                ) : (
                  pastSessions.map((ps) => {
                    const label = new Date(ps.opened_at).toLocaleString("en-IN", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    });
                    return (
                      <div
                        key={ps.id}
                        onClick={() => {
                          setFilterSessionId(ps.id);
                          setFilterSessionLabel(label);
                          setSalesTab("all");
                          void fetchSalesPage({
                            tab: "all",
                            page: 1,
                            q: salesSearch,
                            overrideSessionId: ps.id,
                          });
                        }}
                        className="p-3 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[var(--text-main)]">{label}</span>
                            <span
                              className={`px-1.5 py-0.5 text-[10px] uppercase rounded-[2px] font-medium ${
                                ps.status === "open"
                                  ? "bg-[#FEF9EC] text-[#28282E] border border-[#F2C14E]"
                                  : "bg-[var(--bg-elevated)] text-[var(--text-muted)] border border-[var(--border-subtle)]"
                              }`}
                            >
                              {ps.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                            {ps.opened_by_name} • {ps.sales_count} bill{ps.sales_count === 1 ? "" : "s"}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono font-semibold text-[var(--text-main)]">
                            ₹{fromPaise(ps.total_sales_paise)}
                          </p>
                          <span className="text-[10px] text-[#6B5B7B]">View bills →</span>
                        </div>
                      </div>
                    );
                  })
                )
              ) : salesLoading ? (
                <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] py-4">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading bills...</span>
                </div>
              ) : sales.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No bills found.</p>
              ) : (
                sales.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => void handleOpenBillReceipt(s.id)}
                    className="p-3 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-mono font-semibold">{s.invoice_number}</p>
                        {loadingReceiptId === s.id && (
                          <Loader2 className="w-3 h-3 animate-spin text-[#6B5B7B]" />
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        {s.customer_name} • {s.status} •{" "}
                        {new Date(s.created_at).toLocaleString("en-IN", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </p>
                    </div>
                    <div
                      className="flex items-center gap-2 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="font-mono font-semibold">
                        ₹{Number(s.total).toFixed(2)}
                      </span>
                      {s.status !== "cancelled" ? (
                        <>
                          {canDiscountOrPrice ? (
                            <Link
                              href="/accounting/credit-notes/new"
                              className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] text-[11px] inline-flex items-center gap-1"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Credit</span>
                            </Link>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setVoidTarget(s)}
                            className="px-2 py-1 rounded-[2px] border border-rose-300 text-rose-700 text-[11px] cursor-pointer"
                          >
                            Void
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Pagination Footer */}
            {salesTab === "sessions" ? (
              sessionsTotalPages > 1 && (
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
                  <span className="text-[var(--text-muted)]">
                    Page {sessionsPage} of {sessionsTotalPages} ({sessionsTotal} sessions)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={sessionsPage <= 1 || sessionsLoading}
                      onClick={() => void fetchSessionsPage(sessionsPage - 1)}
                      className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={sessionsPage >= sessionsTotalPages || sessionsLoading}
                      onClick={() => void fetchSessionsPage(sessionsPage + 1)}
                      className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )
            ) : (
              salesTotalPages > 1 && (
                <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)] text-xs">
                  <span className="text-[var(--text-muted)]">
                    Page {salesPage} of {salesTotalPages} ({salesTotal} bills)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={salesPage <= 1 || salesLoading}
                      onClick={() =>
                        void fetchSalesPage({
                          tab: salesTab === "all" && canDiscountOrPrice ? "all" : "session",
                          page: salesPage - 1,
                          q: salesSearch,
                          overrideSessionId: filterSessionId,
                        })
                      }
                      className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                    >
                      Prev
                    </button>
                    <button
                      type="button"
                      disabled={salesPage >= salesTotalPages || salesLoading}
                      onClick={() =>
                        void fetchSalesPage({
                          tab: salesTab === "all" && canDiscountOrPrice ? "all" : "session",
                          page: salesPage + 1,
                          q: salesSearch,
                          overrideSessionId: filterSessionId,
                        })
                      }
                      className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] disabled:opacity-40 cursor-pointer"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      ) : null}

      {/* Void Modal */}
      {voidTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:hidden">
          <div className="w-full max-w-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-3">
            <h3 className="text-sm font-semibold">Void {voidTarget.invoice_number}</h3>
            <input
              type="text"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Reason for voiding..."
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setVoidTarget(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!voidReason.trim()}
                onClick={() => void handleVoidSale()}
                className="px-3 py-1.5 rounded-[2px] bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm void
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Close the Day Modal */}
      {closeOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden">
          <div className="w-full max-w-md bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <h3 className="text-sm font-semibold">Close the day</h3>
              <button type="button" onClick={() => setCloseOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {closeResult ? (
              <div className="space-y-3 text-xs">
                {closeResult.warnings.map((w, i) => (
                  <p key={i} className="p-2 rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E]">
                    {w}
                  </p>
                ))}
                <div className="space-y-1 font-mono">
                  <div className="flex justify-between">
                    <span>Expected cash</span>
                    <span>₹{closeResult.report.expectedCashFormatted}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Counted cash</span>
                    <span>₹{fromPaise(closeResult.report.session.counted_cash_paise ?? 0)}</span>
                  </div>
                  <div className="flex justify-between font-semibold border-t border-[var(--border-subtle)] pt-1">
                    <span>Difference</span>
                    <span>₹{fromPaise(closeResult.report.session.difference_paise ?? 0)}</span>
                  </div>
                  <div className="flex justify-between pt-2 text-[var(--text-muted)]">
                    <span>Sales ({closeResult.report.salesCount})</span>
                    <span>₹{closeResult.report.totalSalesFormatted}</span>
                  </div>
                  <div className="flex justify-between text-[var(--text-muted)]">
                    <span>Cash / UPI / Card</span>
                    <span>
                      ₹{closeResult.report.totalsByMethod.cash_formatted} / ₹
                      {closeResult.report.totalsByMethod.upi_formatted} / ₹
                      {closeResult.report.totalsByMethod.card_formatted}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setCloseOpen(false);
                    setSession(null);
                  }}
                  className="w-full px-4 py-2 rounded-[2px] bg-[#28282E] text-white text-xs font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleCloseDay} className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium">Counted cash in drawer (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={countedCashRupees}
                    onChange={(e) => setCountedCashRupees(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium">Closing notes (optional)</label>
                  <input
                    type="text"
                    value={closeNotes}
                    onChange={(e) => setCloseNotes(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)]"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full px-4 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold cursor-pointer"
                >
                  Close session & view summary
                </button>
              </form>
            )}
          </div>
        </div>
      ) : null}

      {/* Staff Change Reimbursements Modal */}
      {staffChangeOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-[#6B5B7B]" />
                <h3 className="text-sm font-semibold text-[var(--text-main)]">
                  Staff Change Reimbursements
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setStaffChangeOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2">
              {staffChangeLoading ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Loading reimbursements...</span>
                </div>
              ) : staffChanges.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                  No staff pocket change records yet.
                </p>
              ) : (
                staffChanges.map((sc) => (
                  <div
                    key={sc.id}
                    className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="text-xs space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--text-main)]">
                          {sc.staff_name}
                        </span>
                        <span className="font-mono font-bold text-[var(--text-main)]">
                          ₹{sc.amount_formatted}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded-[2px] text-[10px] font-mono uppercase ${
                            sc.status === "settled"
                              ? "bg-emerald-500/10 text-emerald-600"
                              : "bg-[#FEF9EC] text-[#28282E] border border-[#F2C14E]"
                          }`}
                        >
                          {sc.status === "settled"
                            ? `Paid (${sc.settled_method || "cash"})`
                            : "Pending"}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {sc.invoice_number ? `Bill ${sc.invoice_number} · ` : ""}
                        {new Date(sc.created_at).toLocaleString()}
                      </p>
                    </div>

                    {sc.status === "pending" && (
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { id: "cash", label: "Pay Cash" },
                            { id: "upi", label: "UPI" },
                            { id: "bank", label: "Bank" },
                          ] as const
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            disabled={settlingId === sc.id}
                            onClick={async () => {
                              setSettlingId(sc.id);
                              try {
                                const res = await fetch(`/api/pos/staff-change/${sc.id}/settle`, {
                                  method: "POST",
                                  headers: { "Content-Type": "application/json" },
                                  body: JSON.stringify({
                                    method: m.id,
                                    sessionId: session?.id ?? null,
                                  }),
                                });
                                const d = (await res.json().catch(() => ({}))) as {
                                  success?: boolean;
                                  error?: string;
                                };
                                if (!res.ok || !d.success) {
                                  showToast(d.error || "Failed to settle reimbursement");
                                  return;
                                }
                                showToast(
                                  `Reimbursed ₹${sc.amount_formatted} to ${sc.staff_name} via ${m.id}`
                                );
                                await loadStaffChanges();
                              } finally {
                                setSettlingId(null);
                              }
                            }}
                            className="px-2.5 py-1 rounded-[2px] border border-[#6B5B7B] text-[#6B5B7B] hover:bg-[#6B5B7B] hover:text-white text-[11px] font-medium cursor-pointer disabled:opacity-50"
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Manager MPIN Price Override Modal */}
      {overrideTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#6B5B7B]" />
                <h3 className="text-sm font-semibold text-[var(--text-main)]">
                  Override Price (MPIN Required)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOverrideTarget(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setOverrideError(null);
                const parsedPrice = Number(overridePriceStr);
                if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
                  setOverrideError("Enter a valid non-negative price.");
                  return;
                }
                if (
                  isGrocery &&
                  overrideTarget.item.mrp_paise &&
                  overrideTarget.item.mrp_paise > 0 &&
                  toPaise(parsedPrice) > overrideTarget.item.mrp_paise
                ) {
                  setOverrideError(
                    `Selling price cannot exceed MRP (₹${fromPaise(overrideTarget.item.mrp_paise)}).`
                  );
                  return;
                }
                if (!/^\d{4}$/.test(overrideMpinInput)) {
                  setOverrideError("Enter the 4-digit Manager MPIN.");
                  return;
                }
                setOverrideBusy(true);
                try {
                  const res = await fetch("/api/pos/verify-mpin", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ mpin: overrideMpinInput }),
                  });
                  const d = (await res.json().catch(() => ({}))) as {
                    success?: boolean;
                    error?: string;
                  };
                  if (!res.ok || !d.success) {
                    setOverrideError(d.error || "Invalid Manager MPIN");
                    return;
                  }
                  const nextPaise = toPaise(parsedPrice);
                  setVerifiedMpin(overrideMpinInput);
                  setCart((prev) =>
                    prev.map((x) =>
                      x.item.id === overrideTarget.item.id
                        ? { ...x, unitPricePaise: nextPaise }
                        : x
                    )
                  );
                  showToast(
                    `Price updated: ${overrideTarget.item.name} → ₹${fromPaise(nextPaise)}`
                  );
                  setOverrideTarget(null);
                } finally {
                  setOverrideBusy(false);
                }
              }}
              className="space-y-3"
            >
              <div className="p-2.5 rounded-[2px] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-xs space-y-0.5">
                <p className="font-semibold text-[var(--text-main)] truncate">
                  {overrideTarget.item.name}
                </p>
                <p className="text-[11px] font-mono text-[var(--text-muted)]">
                  Original price: ₹{fromPaise(overrideTarget.item.sale_price_paise)}
                </p>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  New Selling Price (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={overridePriceStr}
                  onChange={(e) => setOverridePriceStr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] outline-none focus:border-[#6B5B7B]"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Manager MPIN (4 digits)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={overrideMpinInput}
                  onChange={(e) => setOverrideMpinInput(e.target.value.replace(/\D/g, ""))}
                  placeholder="••••"
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] outline-none focus:border-[#6B5B7B]"
                />
              </div>

              {overrideError && <p className="text-xs text-rose-600">{overrideError}</p>}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setOverrideTarget(null)}
                  className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={overrideBusy}
                  className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {overrideBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Verify &amp; Apply Price</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Apparel 1-Click Size Exchange Modal */}
      {isApparel && exchangeOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-sm font-semibold">1-Click Size Exchange</h3>
              <button
                type="button"
                onClick={() => setExchangeOpen(false)}
                className="p-1 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setExMessage(null);
                if (!exReturnedId || !exReplacementId || exReturnedId === exReplacementId) {
                  setExMessage("Pick two different variants (Returned vs Replacement).");
                  return;
                }
                setExSaving(true);
                try {
                  const res = await fetch("/api/accounting/apparel/exchanges", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      returnedItemId: exReturnedId,
                      replacementItemId: exReplacementId,
                      qty: Math.max(1, Number(exQty) || 1),
                      note: exNote.trim() || null,
                    }),
                  });
                  const d = await res.json();
                  if (!res.ok || !d.success) {
                    setExMessage(d.error || "Exchange failed.");
                  } else {
                    const diff = Number(d.exchange?.price_difference || 0);
                    setExMessage(
                      `Exchanged! Stock updated.${diff === 0 ? " Price difference: ₹0." : ` Price difference: ₹${diff.toFixed(2)}`}`
                    );
                    setExNote("");
                  }
                } finally {
                  setExSaving(false);
                }
              }}
              className="p-4 space-y-3"
            >
              <div>
                <label className="block text-xs font-medium mb-1">Returned Item / Size (Back into stock)</label>
                <select
                  value={exReturnedId}
                  onChange={(e) => setExReturnedId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  <option value="">Select returned item…</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({it.stock_qty} left)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Replacement Item / Size (Deducted from stock)</label>
                <select
                  value={exReplacementId}
                  onChange={(e) => setExReplacementId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  <option value="">Select replacement item…</option>
                  {items.map((it) => (
                    <option key={it.id} value={it.id}>
                      {it.name} ({it.stock_qty} left)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-medium mb-1">Qty</label>
                  <input
                    type="number"
                    min={1}
                    value={exQty}
                    onChange={(e) => setExQty(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium mb-1">Reason / Note (optional)</label>
                  <input
                    type="text"
                    value={exNote}
                    onChange={(e) => setExNote(e.target.value)}
                    placeholder="e.g. Size M tight, swapped for L"
                    className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
              </div>
              {exMessage && (
                <div className="p-2 text-xs rounded-[2px] border border-[#6B5B7B]/40 bg-[#6B5B7B]/10">
                  {exMessage}
                </div>
              )}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setExchangeOpen(false)}
                  className="px-3 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={exSaving}
                  className="px-4 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer disabled:opacity-50"
                >
                  {exSaving ? "Processing…" : "Complete Size Exchange"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Apparel Alteration Slips Modal */}
      {isApparel && alterationsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <h3 className="text-sm font-semibold">Tailoring &amp; Alteration Slips</h3>
              <button
                type="button"
                onClick={() => setAlterationsOpen(false)}
                className="p-1 rounded-[2px] border border-[var(--border-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-4 max-h-[78vh] overflow-y-auto">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!altCustomer.trim() || !altItem.trim() || !altInstructions.trim()) return;
                  setAltSaving(true);
                  try {
                    const res = await fetch("/api/accounting/apparel/alterations", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({
                        customerName: altCustomer.trim(),
                        customerPhone: altPhone.trim() || null,
                        itemName: altItem.trim(),
                        instructions: altInstructions.trim(),
                        dueDate: altDueDate || null,
                      }),
                    });
                    const d = await res.json();
                    if (res.ok && d.alteration) {
                      setAlterations((prev) => [d.alteration, ...prev]);
                      setAltCustomer("");
                      setAltPhone("");
                      setAltItem("");
                      setAltInstructions("");
                      setAltDueDate("");
                    }
                  } finally {
                    setAltSaving(false);
                  }
                }}
                className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 space-y-2.5"
              >
                <div className="text-xs font-semibold">New Alteration Slip</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={altCustomer}
                    onChange={(e) => setAltCustomer(e.target.value)}
                    placeholder="Customer Name *"
                    className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                  <input
                    type="text"
                    value={altPhone}
                    onChange={(e) => setAltPhone(e.target.value)}
                    placeholder="Phone"
                    className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                  <input
                    type="date"
                    value={altDueDate}
                    onChange={(e) => setAltDueDate(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={altItem}
                    onChange={(e) => setAltItem(e.target.value)}
                    placeholder="Garment / Item (e.g. Navy Chinos 32) *"
                    className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                  <input
                    type="text"
                    required
                    value={altInstructions}
                    onChange={(e) => setAltInstructions(e.target.value)}
                    placeholder="Instructions (e.g. Hem 1.5 inch) *"
                    className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={altSaving}
                    className="px-3.5 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer disabled:opacity-50"
                  >
                    {altSaving ? "Creating…" : "Create Alteration Slip"}
                  </button>
                </div>
              </form>

              <div className="space-y-2">
                {alterations.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] text-center py-4">
                    No alteration slips yet.
                  </p>
                ) : (
                  alterations.map((al) => (
                    <div
                      key={al.id}
                      className="p-3 rounded-[2px] border border-[var(--border-subtle)] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[#6B5B7B]">
                            {al.slip_number}
                          </span>
                          <span className="text-xs font-medium">{al.customer_name}</span>
                          {al.customer_phone && (
                            <span className="text-[11px] text-[var(--text-muted)]">
                              ({al.customer_phone})
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--text-main)] mt-0.5">
                          {al.item_name} — <span className="text-[var(--text-muted)]">{al.instructions}</span>
                        </p>
                        {al.due_date && (
                          <p className="text-[10px] text-[var(--text-muted)] mt-0.5">
                            Pickup: {al.due_date.slice(0, 10)}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {(["pending", "ready", "delivered"] as const).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={async () => {
                              const res = await fetch("/api/accounting/apparel/alterations", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ id: al.id, status: st }),
                              });
                              if (res.ok) {
                                setAlterations((prev) =>
                                  prev.map((row) => (row.id === al.id ? { ...row, status: st } : row))
                                );
                              }
                            }}
                            className={`px-2 py-1 text-[10px] uppercase font-mono rounded-[2px] border cursor-pointer ${
                              al.status === st
                                ? "bg-[#6B5B7B] text-white border-[#6B5B7B]"
                                : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:border-[#6B5B7B]"
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
