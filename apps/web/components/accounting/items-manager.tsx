"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Edit3,
  ExternalLink,
  History,
  Loader2,
  Package,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useToast } from "@/components/ui/toast-provider";
import {
  AccountingSelect,
  DeleteConfirmModal,
} from "@/components/accounting/accounting-ui";
import { formatINR, localTodayIso } from "@/components/accounting/format";
import HsnSelect from "@/components/accounting/hsn-select";
import {
  VariantBuilder,
  type GeneratedVariantRow,
  type VariantOptionDef,
} from "@/components/accounting/variant-builder";
import { suggestSkuFromName } from "@/lib/accounting/barcode";
import { generateInternalEan13 } from "@/lib/accounting/pos-math";

type ItemType = "product" | "service";
type ItemTypeFilter = "all" | ItemType;

interface AccountingItem {
  id: string;
  name: string;
  description: string | null;
  type: ItemType;
  unit: string;
  sale_price: number;
  mrp?: number | null;
  purchase_price: number | null;
  wholesale_price?: number | null;
  gst_rate: number;
  hsn_code: string | null;
  barcode?: string | null;
  sku?: string | null;
  bin_location?: string | null;
  apparel_brand?: string | null;
  apparel_season?: string | null;
  apparel_gender?: string | null;
  apparel_fabric?: string | null;
  apparel_style_code?: string | null;
  is_loose_item?: boolean;
  pack_unit?: string | null;
  pack_size?: number | null;
  requires_serial?: boolean;
  warranty_months?: number | null;
  coverage_sqft_per_unit?: number | null;
  jewellery_purity?: string | null;
  net_weight_grams?: number | null;
  making_charge_per_gram?: number | null;
  huid_code?: string | null;
  isbn_code?: string | null;
  book_author?: string | null;
  book_publisher?: string | null;
  is_schedule_h?: boolean;
  drug_composition?: string | null;
  reorder_level?: number | null;
  track_stock: boolean;
  stock_qty: number;
  opening_unit_cost?: number;
  average_cost?: number | null;
  is_active?: boolean;
  show_in_store?: boolean;
  is_variant_parent?: boolean;
  parent_item_id?: string | null;
  variant_options?: Array<{ name: string; values: string[] }> | Record<string, string> | null;
}

interface StockMovementRow {
  id: string;
  qty_change: string;
  value_paise?: number;
  value?: string;
  unit_cost_paise?: number | null;
  unit_cost?: string | null;
  cost_estimated?: boolean;
  source_type: string;
  source_id: string | null;
  movement_date: string;
  note: string | null;
  reversed_at: string | null;
  invoice_number: string | null;
  bill_number?: string | null;
  credit_note_number?: string | null;
  vendor_credit_number?: string | null;
}

interface StockValuationSummary {
  qty_on_hand: string;
  average_cost: string | null;
  value_on_hand_paise: number;
  value_on_hand: string;
  has_estimated: boolean;
}

interface ItemFormState {
  name: string;
  type: ItemType;
  unit: string;
  sale_price: string;
  mrp: string;
  purchase_price: string;
  wholesale_price: string;
  gst_rate: "0" | "5" | "12" | "18" | "28";
  hsn_code: string;
  barcode: string;
  sku: string;
  bin_location: string;
  apparel_brand: string;
  apparel_season: string;
  apparel_gender: string;
  apparel_fabric: string;
  apparel_style_code: string;
  is_loose_item: boolean;
  pack_unit: string;
  pack_size: string;
  requires_serial: boolean;
  warranty_months: string;
  coverage_sqft_per_unit: string;
  jewellery_purity: string;
  net_weight_grams: string;
  making_charge_per_gram: string;
  huid_code: string;
  isbn_code: string;
  book_author: string;
  book_publisher: string;
  is_schedule_h: boolean;
  drug_composition: string;
  reorder_level: string;
  track_stock: boolean;
  stock_qty: string;
  opening_unit_cost: string;
}

const EMPTY_FORM: ItemFormState = {
  name: "",
  type: "product",
  unit: "pcs",
  sale_price: "0",
  mrp: "",
  purchase_price: "",
  wholesale_price: "",
  gst_rate: "18",
  hsn_code: "",
  barcode: "",
  sku: "",
  bin_location: "",
  apparel_brand: "",
  apparel_season: "",
  apparel_gender: "",
  apparel_fabric: "",
  apparel_style_code: "",
  is_loose_item: false,
  pack_unit: "",
  pack_size: "",
  requires_serial: false,
  warranty_months: "",
  coverage_sqft_per_unit: "",
  jewellery_purity: "22K",
  net_weight_grams: "",
  making_charge_per_gram: "",
  huid_code: "",
  isbn_code: "",
  book_author: "",
  book_publisher: "",
  is_schedule_h: false,
  drug_composition: "",
  reorder_level: "",
  track_stock: false,
  stock_qty: "0",
  opening_unit_cost: "0",
};

const ITEM_TYPE_OPTIONS: { value: ItemType; label: string }[] = [
  { value: "product", label: "Product" },
  { value: "service", label: "Service" },
];

const GST_RATE_OPTIONS: {
  value: "0" | "5" | "12" | "18" | "28";
  label: string;
}[] = [
  { value: "0", label: "0% GST (Exempt)" },
  { value: "5", label: "5% GST" },
  { value: "12", label: "12% GST" },
  { value: "18", label: "18% GST" },
  { value: "28", label: "28% GST" },
];

const TYPE_FILTERS: { value: ItemTypeFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "product", label: "Products" },
  { value: "service", label: "Services" },
];

function ItemTypeBadge({ type }: { type: ItemType }) {
  const cls =
    type === "product"
      ? "bg-[#6B5B7B]/15 text-[#6B5B7B]"
      : "bg-emerald-500/10 text-emerald-600";

  return (
    <span
      title={type === "product" ? "Product" : "Service"}
      className={`inline-flex items-center justify-center w-5 h-5 rounded-[2px] text-[10px] uppercase font-mono font-semibold ${cls}`}
    >
      {type === "product" ? "P" : "S"}
    </span>
  );
}

function StockBadge({ item }: { item: AccountingItem }) {
  if (!item.track_stock) {
    return <span className="text-[var(--text-faint)] font-mono">—</span>;
  }
  const hasStock = item.stock_qty > 0;
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-[2px] text-[10px] font-mono font-semibold ${
        hasStock
          ? "bg-emerald-500/10 text-emerald-600"
          : "bg-rose-500/10 text-rose-600"
      }`}
    >
      {item.stock_qty} {item.unit}
    </span>
  );
}

export function ItemsManager() {
  const router = useRouter();
  const toast = useToast();
  const { role, storeType } = useActiveBusinessRole();
  const isApparel = storeType === "apparel";
  const isGrocery = storeType === "grocery";
  const isElectronics = storeType === "electronics";
  const isHardware = storeType === "hardware";
  const isJewellery = storeType === "jewellery";
  const isBookstore = storeType === "bookstore";
  const isPharmacy = storeType === "pharmacy";
  const canWrite = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [matrixParent, setMatrixParent] = useState<AccountingItem | null>(null);

  const [items, setItems] = useState<AccountingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<ItemTypeFilter>("all");
  const [inStoreOnly, setInStoreOnly] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AccountingItem | null>(null);
  const [form, setForm] = useState<ItemFormState>(EMPTY_FORM);
  const [nameError, setNameError] = useState<string | null>(null);
  const [shakeForm, setShakeForm] = useState(false);
  const [saving, setSaving] = useState(false);

  // Delete state
  const [deleteTarget, setDeleteTarget] = useState<AccountingItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Active toggle & Stock History modal state
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [stockItem, setStockItem] = useState<AccountingItem | null>(null);
  const [stockValuation, setStockValuation] = useState<StockValuationSummary | null>(null);
  const [movements, setMovements] = useState<StockMovementRow[]>([]);
  const [loadingMovements, setLoadingMovements] = useState(false);
  const [adjQty, setAdjQty] = useState("");
  const [adjUnitCost, setAdjUnitCost] = useState("");
  const [adjDate, setAdjDate] = useState(() => localTodayIso());
  const [adjNote, setAdjNote] = useState("");
  const [adjAllowNeg, setAdjAllowNeg] = useState(false);
  const [savingAdj, setSavingAdj] = useState(false);

  const loadStockMovements = useCallback(async (item: AccountingItem) => {
    setStockItem(item);
    setStockValuation(null);
    setLoadingMovements(true);
    try {
      const res = await fetch(
        `/api/accounting/items/${encodeURIComponent(item.id)}/stock-movements?limit=50`
      );
      const data = await res.json();
      if (res.ok && data.success) {
        setMovements(data.movements || []);
        setStockValuation(data.valuation ?? null);
      } else {
        toast.show({ title: data.error || "Failed to load stock history", variant: "error" });
      }
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoadingMovements(false);
    }
  }, [toast]);

  const handleToggleActive = async (item: AccountingItem) => {
    if (!canWrite || togglingId) return;
    setTogglingId(item.id);
    try {
      const nextActive = !(item.is_active ?? true);
      const res = await fetch(`/api/accounting/items/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: nextActive }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to update item", variant: "error" });
        return;
      }
      toast.show({
        title: nextActive ? "Item reactivated" : "Item deactivated",
        variant: "success",
      });
      await fetchItems();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setTogglingId(null);
    }
  };

  const handleAddAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stockItem || !canWrite || savingAdj || !adjQty.trim()) return;
    setSavingAdj(true);
    try {
      const res = await fetch(
        `/api/accounting/items/${encodeURIComponent(stockItem.id)}/stock-adjustments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            quantity: adjQty.trim(),
            unit_cost:
              Number(adjQty.trim()) > 0 && adjUnitCost.trim() !== ""
                ? adjUnitCost.trim()
                : null,
            date: adjDate || localTodayIso(),
            note: adjNote.trim() || null,
            allow_negative: adjAllowNeg,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        toast.show({ title: data.error || "Failed to save adjustment", variant: "error" });
        return;
      }
      toast.show({ title: "Stock adjusted", variant: "success" });
      setAdjQty("");
      setAdjUnitCost("");
      setAdjNote("");
      setAdjAllowNeg(false);
      await Promise.all([fetchItems(), loadStockMovements(stockItem)]);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setSavingAdj(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput.trim()), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchItems = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ limit: "100" });
      if (typeFilter !== "all") qs.set("type", typeFilter);
      if (inStoreOnly) qs.set("in_store", "true");
      if (debouncedSearch) qs.set("search", debouncedSearch);

      const res = await fetch(`/api/accounting/items?${qs.toString()}`);
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/items");
        return;
      }
      const data = (await res.json()) as {
        success?: boolean;
        items?: AccountingItem[];
        error?: string;
      };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to load items",
          variant: "error",
        });
        return;
      }
      setItems(data.items || []);
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [typeFilter, inStoreOnly, debouncedSearch, router, toast]);

  useEffect(() => {
    const controller = new AbortController();
    const qs = new URLSearchParams({ limit: "100" });
    if (typeFilter !== "all") qs.set("type", typeFilter);
    if (inStoreOnly) qs.set("in_store", "true");
    if (debouncedSearch) qs.set("search", debouncedSearch);

    fetch(`/api/accounting/items?${qs.toString()}`, {
      signal: controller.signal,
    })
      .then(async (res) => {
        if (res.status === 401) {
          router.push("/login?callbackUrl=/accounting/items");
          return;
        }
        const data = (await res.json()) as {
          success?: boolean;
          items?: AccountingItem[];
          error?: string;
        };
        if (!res.ok || !data.success) {
          toast.show({
            title: data.error || "Failed to load items",
            variant: "error",
          });
          return;
        }
        setItems(data.items || []);
      })
      .catch((err) => {
        if ((err as { name?: string })?.name === "AbortError") return;
        toast.show({ title: "Unable to reach server", variant: "error" });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [typeFilter, inStoreOnly, debouncedSearch, router, toast]);

  const [hasVariants, setHasVariants] = useState(false);
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [variantOptions, setVariantOptions] = useState<VariantOptionDef[]>([
    { name: "Color", valuesText: "" },
    { name: "Size", valuesText: "" },
  ]);
  const [generatedVariants, setGeneratedVariants] = useState<GeneratedVariantRow[]>([]);

  const openCreateModal = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setHasVariants(false);
    setVariantOptions([
      { name: "Color", valuesText: "" },
      { name: "Size", valuesText: "" },
    ]);
    setGeneratedVariants([]);
    setNameError(null);
    setModalOpen(true);
  };

  const openEditModal = (item: AccountingItem) => {
    setHasVariants(false);
    setGeneratedVariants([]);
    const rateStr = String(Math.round(item.gst_rate));
    const safeRate = (
      ["0", "5", "12", "18", "28"].includes(rateStr) ? rateStr : "18"
    ) as "0" | "5" | "12" | "18" | "28";

    setEditingItem(item);
    setForm({
      name: item.name,
      type: item.type,
      unit: item.unit || "pcs",
      sale_price: String(item.sale_price ?? 0),
      purchase_price:
        item.purchase_price !== null && item.purchase_price !== undefined
          ? String(item.purchase_price)
          : "",
      wholesale_price:
        item.wholesale_price !== null && item.wholesale_price !== undefined
          ? String(item.wholesale_price)
          : "",
      mrp: item.mrp !== null && item.mrp !== undefined ? String(item.mrp) : "",
      gst_rate: safeRate,
      hsn_code: item.hsn_code || "",
      barcode: item.barcode || "",
      sku: item.sku || "",
      bin_location: item.bin_location || "",
      apparel_brand: item.apparel_brand || "",
      apparel_season: item.apparel_season || "",
      apparel_gender: item.apparel_gender || "",
      apparel_fabric: item.apparel_fabric || "",
      apparel_style_code: item.apparel_style_code || "",
      is_loose_item: Boolean(item.is_loose_item ?? false),
      pack_unit: item.pack_unit || "",
      pack_size: item.pack_size !== null && item.pack_size !== undefined ? String(item.pack_size) : "",
      requires_serial: Boolean(item.requires_serial ?? false),
      warranty_months:
        item.warranty_months !== null && item.warranty_months !== undefined
          ? String(item.warranty_months)
          : "",
      coverage_sqft_per_unit:
        item.coverage_sqft_per_unit !== null && item.coverage_sqft_per_unit !== undefined
          ? String(item.coverage_sqft_per_unit)
          : "",
      jewellery_purity: item.jewellery_purity || "22K",
      net_weight_grams:
        item.net_weight_grams !== null && item.net_weight_grams !== undefined
          ? String(item.net_weight_grams)
          : "",
      making_charge_per_gram:
        item.making_charge_per_gram !== null && item.making_charge_per_gram !== undefined
          ? String(item.making_charge_per_gram)
          : "",
      huid_code: item.huid_code || "",
      isbn_code: item.isbn_code || "",
      book_author: item.book_author || "",
      book_publisher: item.book_publisher || "",
      is_schedule_h: Boolean(item.is_schedule_h ?? false),
      drug_composition: item.drug_composition || "",
      reorder_level: item.reorder_level !== undefined && item.reorder_level !== null ? String(item.reorder_level) : "",
      track_stock: Boolean(item.track_stock),
      stock_qty: String(item.stock_qty ?? 0),
      opening_unit_cost: String(item.opening_unit_cost ?? 0),
    });
    setNameError(null);
    setModalOpen(true);
  };

  const closeModal = useCallback(() => {
    if (saving) return;
    setModalOpen(false);
  }, [saving]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, closeModal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setNameError("Item name is required");
      setShakeForm(true);
      setTimeout(() => setShakeForm(false), 300);
      return;
    }

    const salePrice = Number(form.sale_price || "0");
    if (!Number.isFinite(salePrice) || salePrice < 0) {
      toast.show({ title: "Sale price must be 0 or greater", variant: "error" });
      return;
    }

    const purchasePrice =
      form.purchase_price.trim() === "" ? null : Number(form.purchase_price);
    if (
      purchasePrice !== null &&
      (!Number.isFinite(purchasePrice) || purchasePrice < 0)
    ) {
      toast.show({
        title: "Purchase price must be 0 or greater",
        variant: "error",
      });
      return;
    }

    const stockQty = form.track_stock ? Number(form.stock_qty || "0") : 0;
    if (!Number.isFinite(stockQty)) {
      toast.show({ title: "Invalid stock quantity", variant: "error" });
      return;
    }

    const openingUnitCost =
      form.track_stock && stockQty !== 0
        ? Number(form.opening_unit_cost || "0")
        : 0;
    if (!Number.isFinite(openingUnitCost) || openingUnitCost < 0) {
      toast.show({ title: "Opening cost per unit must be 0 or greater", variant: "error" });
      return;
    }

    setSaving(true);
    try {
      if (!editingItem && hasVariants) {
        if (generatedVariants.length === 0) {
          toast.show({
            title: "Click 'Generate Variant Matrix' to create at least one variant.",
            variant: "error",
          });
          setSaving(false);
          return;
        }
        const optionDefinitions = variantOptions
          .map((o) => ({
            name: o.name.trim(),
            values: o.valuesText
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean),
          }))
          .filter((o) => o.name && o.values.length > 0);
        const variantPayload = {
          parent: {
            name: trimmedName,
            type: form.type,
            unit: form.unit.trim() || "pcs",
            sale_price: salePrice,
            purchase_price: purchasePrice,
            wholesale_price:
              form.wholesale_price.trim() === "" ? null : Number(form.wholesale_price),
            gst_rate: Number(form.gst_rate),
            hsn_code: form.hsn_code.trim() || null,
          },
          optionDefinitions,
          variants: generatedVariants.map((v) => ({
            options: v.options,
            sku: v.sku.trim() || null,
            bin_location: v.bin_location.trim() || null,
            sale_price: Number(v.sale_price || "0"),
            track_stock: true,
            stock_qty: Number(v.stock_qty || "0"),
            opening_unit_cost: Number(v.opening_unit_cost || "0"),
          })),
        };
        const res = await fetch("/api/accounting/items/variants", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(variantPayload),
        });
        const data = (await res.json()) as { success?: boolean; error?: string };
        if (!res.ok || !data.success) {
          toast.show({ title: data.error || "Failed to create variants", variant: "error" });
          setSaving(false);
          return;
        }
        toast.show({
          title: `Created ${trimmedName} with ${generatedVariants.length} variants`,
          variant: "success",
        });
        setModalOpen(false);
        setSaving(false);
        await fetchItems();
        return;
      }

      const payload = {
        name: trimmedName,
        type: form.type,
        unit: form.unit.trim() || "pcs",
        sale_price: salePrice,
        mrp: (isApparel || isGrocery) && form.mrp.trim() !== "" ? Number(form.mrp) : null,
        purchase_price: purchasePrice,
        wholesale_price:
          form.wholesale_price.trim() === "" ? null : Number(form.wholesale_price),
        gst_rate: Number(form.gst_rate),
        hsn_code: form.hsn_code.trim() || null,
        barcode: form.barcode.trim() || null,
        sku: form.sku.trim() || null,
        bin_location: form.bin_location.trim() || null,
        ...(isGrocery
          ? {
              is_loose_item: form.is_loose_item,
              pack_unit: form.pack_unit.trim() || null,
              pack_size: form.pack_size.trim() !== "" ? Number(form.pack_size) : null,
            }
          : {}),
        ...(isElectronics
          ? {
              requires_serial: form.requires_serial,
              warranty_months: form.warranty_months.trim() !== "" ? Number(form.warranty_months) : null,
            }
          : {}),
        ...(isHardware
          ? {
              coverage_sqft_per_unit:
                form.coverage_sqft_per_unit.trim() !== "" ? Number(form.coverage_sqft_per_unit) : null,
            }
          : {}),
        ...(isJewellery
          ? {
              jewellery_purity: form.jewellery_purity.trim() || null,
              net_weight_grams:
                form.net_weight_grams.trim() !== "" ? Number(form.net_weight_grams) : null,
              making_charge_per_gram:
                form.making_charge_per_gram.trim() !== "" ? Number(form.making_charge_per_gram) : null,
              huid_code: form.huid_code.trim() || null,
            }
          : {}),
        ...(isBookstore
          ? {
              isbn_code: form.isbn_code.trim() || null,
              book_author: form.book_author.trim() || null,
              book_publisher: form.book_publisher.trim() || null,
            }
          : {}),
        ...(isPharmacy
          ? {
              is_schedule_h: form.is_schedule_h,
              drug_composition: form.drug_composition.trim() || null,
            }
          : {}),
        ...(isApparel
          ? {
              apparel_brand: form.apparel_brand.trim() || null,
              apparel_season: form.apparel_season.trim() || null,
              apparel_gender: form.apparel_gender.trim() || null,
              apparel_fabric: form.apparel_fabric.trim() || null,
              apparel_style_code: form.apparel_style_code.trim() || null,
            }
          : {}),
        reorder_level: form.track_stock && form.reorder_level.trim() !== "" ? form.reorder_level.trim() : null,
        track_stock: form.track_stock,
        stock_qty: stockQty,
        opening_unit_cost: openingUnitCost,
      };

      const url = editingItem
        ? `/api/accounting/items/${editingItem.id}`
        : "/api/accounting/items";
      const method = editingItem ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/items");
        return;
      }

      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to save item",
          variant: "error",
        });
        setSaving(false);
        return;
      }

      toast.show({
        title: editingItem ? "Item updated" : "Item created",
        variant: "success",
      });
      setModalOpen(false);
      setSaving(false);
      await fetchItems();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/accounting/items/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.status === 401) {
        router.push("/login?callbackUrl=/accounting/items");
        return;
      }
      const data = (await res.json()) as { success?: boolean; error?: string };
      if (!res.ok || !data.success) {
        toast.show({
          title: data.error || "Failed to delete item",
          variant: "error",
        });
        setDeleting(false);
        return;
      }
      toast.show({ title: "Item deleted", variant: "success" });
      setDeleteTarget(null);
      setDeleting(false);
      await fetchItems();
    } catch {
      toast.show({ title: "Unable to reach server", variant: "error" });
      setDeleting(false);
    }
  };

  return (
    <main className="max-w-7xl w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight text-[var(--text-main)] shrink-0">
          Items &amp; Services
        </h1>

        <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
          {/* Search Input */}
          <div className="relative w-52 sm:w-60">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search name, SKU, HSN..."
              className="w-full pl-8 pr-7 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B] transition-colors"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Type Filter Segmented Control */}
          <div className="inline-flex p-0.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] shrink-0">
            {TYPE_FILTERS.map((f) => {
              const active = typeFilter === f.value;
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setTypeFilter(f.value)}
                  className={`px-2 py-1 text-xs rounded-[2px] transition-all duration-150 cursor-pointer ${
                    active
                      ? "bg-[#6B5B7B] text-white shadow-xs font-semibold"
                      : "text-[var(--text-muted)] hover:text-[var(--text-main)] font-medium"
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setInStoreOnly((prev) => !prev)}
            className={`px-2.5 py-1.5 text-xs rounded-[2px] border transition-all duration-150 cursor-pointer shrink-0 ${
              inStoreOnly
                ? "bg-[#6B5B7B] text-white border-[#6B5B7B] font-semibold"
                : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] font-medium"
            }`}
          >
            In store
          </button>

          <Link
            href="/accounting/items/labels"
            className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] hover:border-[#6B5B7B] font-medium shrink-0"
          >
            Print labels
          </Link>

          {canWrite && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Item</span>
            </button>
          )}
        </div>
      </div>

      {/* Content Area */}
      {loading ? (
        <div className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-11 rounded-[2px] bg-[var(--bg-elevated)] animate-pulse"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="p-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-center space-y-4">
          <div className="w-10 h-10 mx-auto rounded-[2px] bg-[#6B5B7B]/10 border border-[#6B5B7B]/20 text-[#6B5B7B] flex items-center justify-center">
            <Package className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[var(--text-main)]">
              No items found
            </p>
            <p className="text-xs text-[var(--text-muted)]">
              {debouncedSearch || typeFilter !== "all"
                ? "Try adjusting your search or filter."
                : "Add your first product or service to use in invoices."}
            </p>
          </div>
          {canWrite && !debouncedSearch && typeFilter === "all" && (
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 text-sm font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Item</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)] font-mono uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-2">Type</th>
                  <th className="py-3 px-2">Unit</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap">Sale</th>
                  <th className="py-3 px-2 text-right whitespace-nowrap">Purchase</th>
                  <th className="py-3 px-2 whitespace-nowrap">GST</th>
                  <th className="py-3 px-2">HSN</th>
                  <th className="py-3 px-2">Stock</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {(() => {
                  const childrenByParent = new Map<string, AccountingItem[]>();
                  const parentIdsInList = new Set(items.filter((i) => i.is_variant_parent).map((i) => i.id));
                  for (const it of items) {
                    if (it.parent_item_id) {
                      const list = childrenByParent.get(it.parent_item_id) ?? [];
                      list.push(it);
                      childrenByParent.set(it.parent_item_id, list);
                    }
                  }
                  const displayRoots = items.filter(
                    (i) => !i.parent_item_id || !parentIdsInList.has(i.parent_item_id)
                  );

                  const renderRow = (item: AccountingItem, isChild = false) => {
                    const childList = item.is_variant_parent
                      ? childrenByParent.get(item.id) ?? []
                      : [];
                    const isExpanded = Boolean(expandedParents[item.id]);
                    const combinedStock =
                      childList.length > 0
                        ? childList.reduce((sum, c) => sum + Number(c.stock_qty || 0), 0)
                        : Number(item.stock_qty || 0);

                    return (
                      <React.Fragment key={item.id}>
                        <tr
                          onClick={
                            item.is_variant_parent && childList.length > 0
                              ? () =>
                                  setExpandedParents((prev) => ({
                                    ...prev,
                                    [item.id]: !prev[item.id],
                                  }))
                              : undefined
                          }
                          className={`transition-colors ${
                            isChild
                              ? "bg-[var(--bg-elevated)]/25 hover:bg-[var(--bg-elevated)]/60"
                              : item.is_variant_parent && childList.length > 0
                                ? "hover:bg-[var(--bg-elevated)]/50 cursor-pointer"
                                : "hover:bg-[var(--bg-elevated)]/50"
                          }`}
                        >
                          <td
                            className={`py-3 px-4 font-medium text-[var(--text-main)] ${
                              isChild ? "pl-10 border-l-2 border-[#6B5B7B]/40" : ""
                            }`}
                          >
                            <div className="flex items-center gap-1.5 flex-wrap">
                              {item.is_variant_parent && childList.length > 0 && (
                                <span className="text-[var(--text-muted)] inline-flex items-center">
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-[#6B5B7B]" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5" />
                                  )}
                                </span>
                              )}
                              <span>{item.name}</span>
                              {item.is_variant_parent && (
                                <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E] text-[#28282E]">
                                  {childList.length > 0
                                    ? `Parent · ${childList.length} variants`
                                    : "Parent"}
                                </span>
                              )}
                              {item.parent_item_id && (
                                <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-[#F4F0F7] border border-[#6B5B7B]/30 text-[#6B5B7B]">
                                  Variant
                                </span>
                              )}
                              {item.show_in_store && item.is_active !== false && (
                                <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-[#6B5B7B]/15 border border-[#6B5B7B]/30 text-[#6B5B7B] dark:text-[#b4a0c9]">
                                  In store
                                </span>
                              )}
                              {item.is_active === false && (
                                <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                                  Inactive
                                </span>
                              )}
                            </div>
                            {(item.sku || item.bin_location) && (
                              <div
                                className={`mt-0.5 text-[11px] font-mono text-[var(--text-muted)] ${
                                  item.is_variant_parent && childList.length > 0 ? "pl-5" : ""
                                }`}
                              >
                                {item.sku ? `SKU: ${item.sku}` : ""}
                                {item.sku && item.bin_location ? " · " : ""}
                                {item.bin_location ? `Shelf: ${item.bin_location}` : ""}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-2">
                            <ItemTypeBadge type={item.type} />
                          </td>
                          <td className="py-3 px-2 font-mono text-[var(--text-muted)]">
                            {item.unit}
                          </td>
                          <td className="py-3 px-2 font-mono text-right whitespace-nowrap text-[var(--text-main)]">
                            {formatINR(item.sale_price)}
                          </td>
                          <td className="py-3 px-2 font-mono text-right whitespace-nowrap text-[var(--text-muted)]">
                            {item.purchase_price !== null
                              ? formatINR(item.purchase_price)
                              : "—"}
                          </td>
                          <td className="py-3 px-2 font-mono whitespace-nowrap text-[var(--text-main)]">
                            {item.gst_rate}%
                          </td>
                          <td className="py-3 px-2 font-mono whitespace-nowrap text-[var(--text-muted)]">
                            {item.hsn_code || "—"}
                          </td>
                          <td className="py-3 px-2">
                            {item.is_variant_parent && childList.length > 0 ? (
                              <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-[2px] font-mono text-[11px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-main)]">
                                {combinedStock} {item.unit} total
                              </span>
                            ) : (
                              <StockBadge item={item} />
                            )}
                          </td>
                          <td
                            className="py-3 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              {item.track_stock && (
                                <button
                                  type="button"
                                  onClick={() => void loadStockMovements(item)}
                                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
                                  title="Stock history & adjust"
                                >
                                  <History className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {isApparel && item.is_variant_parent && childList.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setMatrixParent(item)}
                                  className="px-2 py-1.5 text-xs rounded-[2px] border border-[#6B5B7B]/40 bg-[#6B5B7B]/10 text-[#6B5B7B] hover:bg-[#6B5B7B] hover:text-white font-medium whitespace-nowrap cursor-pointer transition-colors"
                                  title="View Size × Color Stock Matrix"
                                >
                                  Matrix
                                </button>
                              )}
                              {!item.is_variant_parent && (
                                <Link
                                  href={`/accounting/items/labels?itemId=${item.id}`}
                                  className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] hover:border-[#6B5B7B] font-medium whitespace-nowrap"
                                >
                                  Print labels
                                </Link>
                              )}

          {canWrite && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
                              title="Edit item"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={togglingId === item.id}
                              onClick={() => void handleToggleActive(item)}
                              className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer disabled:opacity-50"
                              title={item.is_active === false ? "Reactivate item" : "Deactivate item"}
                            >
                              <Power className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="p-1.5 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-colors cursor-pointer"
                            title="Delete item"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                            </div>
                          </td>
                        </tr>
                        {isExpanded && childList.map((child) => renderRow(child, true))}
                        {isExpanded && childList.length > 0 && (
                          <tr
                            onClick={() =>
                              setExpandedParents((prev) => ({
                                ...prev,
                                [item.id]: false,
                              }))
                            }
                            className="bg-[var(--bg-elevated)]/35 hover:bg-[var(--bg-elevated)]/65 cursor-pointer transition-colors"
                          >
                            <td
                              colSpan={9}
                              className="py-1.5 pl-10 pr-4 border-l-2 border-[#6B5B7B]/40 text-[11px] text-[var(--text-muted)] hover:text-[#6B5B7B]"
                            >
                              <span className="inline-flex items-center gap-1 font-medium">
                                <ChevronUp className="w-3 h-3" />
                                <span>Show less ({childList.length} variants)</span>
                              </span>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  };

                  return displayRoots.map((root) => renderRow(root, false));
                })()}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className="md:hidden space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] transition-colors duration-150 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-main)]">
                      {item.name}
                    </p>
                    <div className="mt-1 flex items-center gap-2 flex-wrap">
                      <ItemTypeBadge type={item.type} />
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">
                        {item.gst_rate}% GST
                      </span>
                      {item.show_in_store && item.is_active !== false && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-[#6B5B7B]/15 border border-[#6B5B7B]/30 text-[#6B5B7B] dark:text-[#b4a0c9]">
                          In store
                        </span>
                      )}
                      {item.is_active === false && (
                        <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)]">
                          Inactive
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-[var(--text-muted)] hover:text-[#6B5B7B] transition-colors cursor-pointer"
                      aria-label="Edit item"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      className="p-1.5 rounded-[2px] bg-rose-600/10 hover:bg-rose-600/20 text-rose-600 border border-rose-600/20 transition-colors cursor-pointer"
                      aria-label="Delete item"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[var(--border-subtle)]">
                  <div>
                    <span className="text-[11px] text-[var(--text-muted)] block">
                      Sale Price
                    </span>
                    <span className="font-mono text-[var(--text-main)]">
                      {formatINR(item.sale_price)} / {item.unit}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[var(--text-muted)] block">
                      Purchase Price
                    </span>
                    <span className="font-mono text-[var(--text-main)]">
                      {item.purchase_price !== null
                        ? formatINR(item.purchase_price)
                        : "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[var(--text-muted)] block">
                      HSN Code
                    </span>
                    <span className="font-mono text-[var(--text-main)]">
                      {item.hsn_code || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-[var(--text-muted)] block">
                      Stock
                    </span>
                    <StockBadge item={item} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* Create / Edit Item Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-pop-in">
          <div
            role="dialog"
            aria-modal="true"
            className={`w-full ${
              !editingItem && hasVariants ? "max-w-3xl" : "max-w-xl"
            } max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] rounded-[2px] border border-[var(--border-subtle)] shadow-2xl p-6 space-y-5 ${
              shakeForm ? "animate-shake" : ""
            }`}
          >
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-sm font-bold text-[var(--text-main)]">
                {editingItem ? "Edit Item" : "New Item"}
              </h2>
              <button
                type="button"
                disabled={saving}
                onClick={closeModal}
                className="p-1 rounded-[2px] text-[var(--text-muted)] hover:text-[var(--text-main)] hover:bg-[var(--border-subtle)]/40 transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value });
                    if (nameError) setNameError(null);
                  }}
                  placeholder="e.g. Consulting Retainer"
                  className={`w-full px-3 py-2 text-sm rounded-[2px] border text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none transition-colors ${
                    nameError
                      ? "border-rose-500 bg-rose-500/5 focus:ring-1 focus:ring-rose-500"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  }`}
                />
                {nameError && (
                  <p className="text-[11px] text-rose-500 font-medium">
                    {nameError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Type
                  </label>
                  <AccountingSelect
                    ariaLabel="Item type"
                    value={form.type}
                    options={ITEM_TYPE_OPTIONS}
                    onChange={(val) => setForm({ ...form, type: val })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Unit
                  </label>
                  <input
                    type="text"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    placeholder="pcs, kg, hr"
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Sale Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.sale_price}
                    onChange={(e) =>
                      setForm({ ...form, sale_price: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Purchase Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.purchase_price}
                    onChange={(e) =>
                      setForm({ ...form, purchase_price: e.target.value })
                    }
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Wholesale Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={form.wholesale_price}
                    onChange={(e) =>
                      setForm({ ...form, wholesale_price: e.target.value })
                    }
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    GST Rate
                  </label>
                  <AccountingSelect
                    ariaLabel="GST Rate"
                    value={form.gst_rate}
                    options={GST_RATE_OPTIONS}
                    onChange={(val) => setForm({ ...form, gst_rate: val })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    HSN / SAC Code
                  </label>
                  <HsnSelect
                    value={form.hsn_code}
                    onChange={(code) => setForm({ ...form, hsn_code: code })}
                    onSelectEntry={(entry) => {
                      const rateStr = String(entry.gstRate);
                      if (
                        rateStr === "0" ||
                        rateStr === "5" ||
                        rateStr === "12" ||
                        rateStr === "18" ||
                        rateStr === "28"
                      ) {
                        setForm((prev) => ({ ...prev, hsn_code: entry.code, gst_rate: rateStr }));
                      }
                    }}
                  />
                </div>
              </div>

              {!editingItem && form.type === "product" && (
                <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-[var(--text-main)]">
                      Multiple Variants (Size / Color / etc.)
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Create a Parent item with separate SKUs and stock per variation
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={hasVariants}
                    onClick={() => setHasVariants(!hasVariants)}
                    className={`w-10 h-5 rounded-[2px] transition-colors duration-150 relative cursor-pointer ${
                      hasVariants
                        ? "bg-[#F2C14E]"
                        : "bg-[var(--border-strong)]"
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-[2px] bg-white shadow transition-transform duration-150 ${
                        hasVariants ? "translate-x-5" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </div>
              )}

              {!editingItem && hasVariants ? (
                <VariantBuilder
                  productName={form.name}
                  defaultPrice={form.sale_price}
                  defaultCost={form.purchase_price || form.opening_unit_cost}
                  options={variantOptions}
                  onOptionsChange={setVariantOptions}
                  variants={generatedVariants}
                  onVariantsChange={setGeneratedVariants}
                  isApparel={isApparel}
                />
              ) : (
                <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-[var(--text-main)]">
                      SKU (optional)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, sku: suggestSkuFromName(form.name) })
                      }
                      className="text-[11px] font-medium text-[#6B5B7B] hover:underline cursor-pointer"
                    >
                      Generate SKU
                    </button>
                  </div>
                  <input
                    type="text"
                    value={form.sku}
                    onChange={(e) =>
                      setForm({ ...form, sku: e.target.value })
                    }
                    placeholder="e.g. TSH-POLO-BLU-M"
                    className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Shelf / Bin Location (optional)
                  </label>
                  <input
                    type="text"
                    value={form.bin_location}
                    onChange={(e) =>
                      setForm({ ...form, bin_location: e.target.value })
                    }
                    placeholder="e.g. Aisle 2, Rack B"
                    className="w-full px-3 py-2 text-sm rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                  />
                </div>
              </div>

              {isGrocery && form.type === "product" && (
                <div className="p-3 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-3">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Grocery &amp; Bulk Pack Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-main)]">
                        MRP (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={form.mrp}
                        onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                        placeholder="Max Retail Price"
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-main)]">
                        Bulk Pack Unit (PO)
                      </label>
                      <input
                        type="text"
                        value={form.pack_unit}
                        onChange={(e) => setForm({ ...form, pack_unit: e.target.value })}
                        placeholder="e.g. Sack, Carton"
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-main)]">
                        Units per Pack
                      </label>
                      <input
                        type="number"
                        min={0.001}
                        step="0.001"
                        value={form.pack_size}
                        onChange={(e) => setForm({ ...form, pack_size: e.target.value })}
                        placeholder="e.g. 50"
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.is_loose_item}
                      onChange={(e) => setForm({ ...form, is_loose_item: e.target.checked })}
                      className="accent-[#6B5B7B]"
                    />
                    <span>Loose / Counter Quick-Tap Item (e.g. Onions, Loose Rice)</span>
                  </label>
                </div>
              )}

              {isPharmacy && form.type === "product" && (
                <div className="p-3 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2.5">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Pharmacy &amp; Drug Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium">Composition / Salt</label>
                      <input
                        type="text"
                        value={form.drug_composition}
                        onChange={(e) => setForm({ ...form, drug_composition: e.target.value })}
                        placeholder="e.g. Paracetamol 500mg"
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer pt-4">
                      <input
                        type="checkbox"
                        checked={form.is_schedule_h}
                        onChange={(e) => setForm({ ...form, is_schedule_h: e.target.checked })}
                        className="accent-[#6B5B7B]"
                      />
                      <span>Schedule H / Prescription Drug</span>
                    </label>
                  </div>
                </div>
              )}

              {isBookstore && form.type === "product" && (
                <div className="p-3 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-3">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Bookstore &amp; ISBN Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium">ISBN</label>
                      <input
                        type="text"
                        value={form.isbn_code}
                        onChange={(e) => setForm({ ...form, isbn_code: e.target.value })}
                        placeholder="e.g. 978-0-14-312774-1"
                        className="w-full px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium">Author</label>
                      <input
                        type="text"
                        value={form.book_author}
                        onChange={(e) => setForm({ ...form, book_author: e.target.value })}
                        placeholder="e.g. R.K. Narayan"
                        className="w-full px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium">Publisher</label>
                      <input
                        type="text"
                        value={form.book_publisher}
                        onChange={(e) => setForm({ ...form, book_publisher: e.target.value })}
                        placeholder="e.g. Penguin"
                        className="w-full px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {isJewellery && form.type === "product" && (
                <div className="p-3 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-3">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Jewellery Purity, Weight &amp; HUID
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium">Purity</label>
                      <select
                        value={form.jewellery_purity}
                        onChange={(e) => setForm({ ...form, jewellery_purity: e.target.value })}
                        className="w-full px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      >
                        <option value="22K">22K Gold</option>
                        <option value="24K">24K Gold</option>
                        <option value="18K">18K Gold</option>
                        <option value="Silver">Silver</option>
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium">Net Weight (g)</label>
                      <input
                        type="number"
                        min={0}
                        step="0.001"
                        value={form.net_weight_grams}
                        onChange={(e) => setForm({ ...form, net_weight_grams: e.target.value })}
                        placeholder="e.g. 10.5"
                        className="w-full px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium">Making (₹/g)</label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={form.making_charge_per_gram}
                        onChange={(e) => setForm({ ...form, making_charge_per_gram: e.target.value })}
                        placeholder="e.g. 450"
                        className="w-full px-2 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium">HUID Code</label>
                      <input
                        type="text"
                        value={form.huid_code}
                        onChange={(e) => setForm({ ...form, huid_code: e.target.value.toUpperCase() })}
                        placeholder="e.g. AB12CD"
                        className="w-full px-2 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {isHardware && form.type === "product" && (
                <div className="p-3 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-2">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Hardware &amp; Tile Box Coverage
                  </div>
                  <div className="space-y-1 max-w-xs">
                    <label className="block text-[11px] font-medium text-[var(--text-main)]">
                      Sq.Ft per Box / Unit (optional)
                    </label>
                    <input
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={form.coverage_sqft_per_unit}
                      onChange={(e) => setForm({ ...form, coverage_sqft_per_unit: e.target.value })}
                      placeholder="e.g. 16"
                      className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                </div>
              )}

              {isElectronics && form.type === "product" && (
                <div className="p-3 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-3">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Electronics &amp; Warranty Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-main)]">
                        Warranty Period (Months)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={120}
                        value={form.warranty_months}
                        onChange={(e) => setForm({ ...form, warranty_months: e.target.value })}
                        placeholder="e.g. 12"
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer pt-4">
                      <input
                        type="checkbox"
                        checked={form.requires_serial}
                        onChange={(e) => setForm({ ...form, requires_serial: e.target.checked })}
                        className="accent-[#6B5B7B]"
                      />
                      <span>Track IMEI / Serial # per unit</span>
                    </label>
                  </div>
                </div>
              )}

              {isApparel && form.type === "product" && (
                <div className="p-3 rounded-[2px] border border-[#6B5B7B]/30 bg-[#6B5B7B]/5 space-y-3">
                  <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-[#6B5B7B]">
                    Apparel & Hangtag Details
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-main)]">
                        MRP (₹)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={form.mrp}
                        onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                        placeholder="e.g. 1499"
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-main)]">
                        Style Code
                      </label>
                      <input
                        type="text"
                        value={form.apparel_style_code}
                        onChange={(e) => setForm({ ...form, apparel_style_code: e.target.value })}
                        placeholder="e.g. ST-2026-POLO"
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-main)]">
                        Brand
                      </label>
                      <input
                        type="text"
                        value={form.apparel_brand}
                        onChange={(e) => setForm({ ...form, apparel_brand: e.target.value })}
                        placeholder="e.g. Gluuu Studio"
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-main)]">
                        Season / Collection
                      </label>
                      <input
                        type="text"
                        value={form.apparel_season}
                        onChange={(e) => setForm({ ...form, apparel_season: e.target.value })}
                        placeholder="e.g. Summer 26"
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-main)]">
                        Gender / Dept
                      </label>
                      <input
                        type="text"
                        value={form.apparel_gender}
                        onChange={(e) => setForm({ ...form, apparel_gender: e.target.value })}
                        placeholder="e.g. Men / Women / Kids"
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-medium text-[var(--text-main)]">
                        Fabric / Material
                      </label>
                      <input
                        type="text"
                        value={form.apparel_fabric}
                        onChange={(e) => setForm({ ...form, apparel_fabric: e.target.value })}
                        placeholder="e.g. 100% Cotton"
                        className="w-full px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Barcode (optional)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setForm({ ...form, barcode: generateInternalEan13() })
                    }
                    className="text-[11px] font-medium text-[#6B5B7B] hover:underline cursor-pointer"
                  >
                    Generate barcode
                  </button>
                </div>
                <input
                  type="text"
                  value={form.barcode}
                  onChange={(e) =>
                    setForm({ ...form, barcode: e.target.value })
                  }
                  placeholder="Scan or generate EAN-13"
                  className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] placeholder-[var(--text-faint)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                />
              </div>

              {/* Rectangular 2px Track Stock Toggle */}
              <div className="p-3 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-[var(--text-main)]">
                      Track Stock
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Monitor available inventory quantity
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.track_stock}
                    onClick={() =>
                      setForm({ ...form, track_stock: !form.track_stock })
                    }
                    className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-[2px] border border-transparent transition-colors duration-150 ease-in-out focus:outline-none ${
                      form.track_stock
                        ? "bg-[#6B5B7B]"
                        : "bg-[var(--border-subtle)]"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-[2px] bg-white dark:bg-[#28282E] shadow-sm transition duration-150 ease-in-out mt-[1px] ${
                        form.track_stock ? "translate-x-5" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </div>

                {form.track_stock && (
                  <div className="space-y-3 pt-2 border-t border-[var(--border-subtle)] animate-slide-down">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[var(--text-main)]">
                        Stock Quantity ({form.unit || "pcs"})
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={form.stock_qty}
                        onChange={(e) =>
                          setForm({ ...form, stock_qty: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-[var(--text-main)]">
                        Reorder level (optional)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.001"
                        value={form.reorder_level}
                        onChange={(e) =>
                          setForm({ ...form, reorder_level: e.target.value })
                        }
                        placeholder="Alert on dashboard at or below"
                        className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                      />
                    </div>
                    {Number(form.stock_qty || "0") !== 0 && (
                      <div className="space-y-1">
                        <label className="block text-xs font-medium text-[var(--text-main)]">
                          Opening cost per unit (₹)
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          value={form.opening_unit_cost}
                          onChange={(e) =>
                            setForm({ ...form, opening_unit_cost: e.target.value })
                          }
                          className="w-full px-3 py-2 text-sm font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B] focus:ring-1 focus:ring-[#6B5B7B]"
                        />
                        <p className="text-[11px] text-[var(--text-muted)]">
                          What one unit cost you
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  className="px-4 py-2 text-xs font-medium rounded-[2px] border border-[var(--border-subtle)] hover:bg-[var(--border-subtle)]/30 text-[var(--text-main)] transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] shadow-xs hover:scale-[1.01] active:scale-[0.98] transition-all duration-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingItem ? "Save Changes" : "Create Item"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirm Modal */}
      <DeleteConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete item?"
        description={`Are you sure you want to delete "${deleteTarget?.name || ""}"? Existing invoices keep their line-item snapshot.`}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Stock History & Adjustment Modal */}
      {stockItem && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-main)]">
                  Stock History — {stockItem.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-muted)] font-mono">
                  <span>
                    Qty on hand:{" "}
                    <strong className="text-[var(--text-main)]">
                      {stockValuation ? stockValuation.qty_on_hand : stockItem.stock_qty}{" "}
                      {stockItem.unit}
                    </strong>
                  </span>
                  <span>
                    Avg cost:{" "}
                    <strong className="text-[var(--text-main)]">
                      {stockValuation?.average_cost
                        ? `₹${stockValuation.average_cost}`
                        : "—"}
                    </strong>
                  </span>
                  <span>
                    Stock value:{" "}
                    <strong className="text-[var(--text-main)]">
                      {stockValuation ? `₹${stockValuation.value_on_hand}` : "—"}
                    </strong>
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStockItem(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                aria-label="Close stock history"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {stockValuation?.has_estimated && (
                <div className="px-3.5 py-2.5 rounded-[2px] border border-[#F2C14E]/40 bg-[#FEF9EC] text-[#9A6E10] text-xs">
                  Some sales were costed with an estimate. Add the missing purchase bill to correct them.
                </div>
              )}

              <Link
            href="/accounting/items/labels"
            className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-main)] hover:border-[#6B5B7B] font-medium"
          >
            Print labels
          </Link>

          {canWrite && (
                <form
                  onSubmit={handleAddAdjustment}
                  className="p-3.5 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 space-y-3"
                >
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] font-semibold">
                    New Stock Adjustment
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="number"
                      step="0.001"
                      required
                      value={adjQty}
                      onChange={(e) => setAdjQty(e.target.value)}
                      placeholder="Qty (+/- e.g. 5 or -2)"
                      className="px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                    <input
                      type="date"
                      value={adjDate}
                      onChange={(e) => setAdjDate(e.target.value)}
                      className="px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                    <input
                      type="text"
                      value={adjNote}
                      onChange={(e) => setAdjNote(e.target.value)}
                      placeholder="Reason / note"
                      className="px-2.5 py-1.5 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                  {Number(adjQty) > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="text-[11px] text-[var(--text-muted)]">
                        Cost per unit (₹):
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={adjUnitCost}
                        onChange={(e) => setAdjUnitCost(e.target.value)}
                        placeholder={
                          stockValuation?.average_cost
                            ? `Default: ${stockValuation.average_cost}`
                            : "0.00"
                        }
                        className="w-44 px-2.5 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] focus:outline-none focus:border-[#6B5B7B]"
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={adjAllowNeg}
                        onChange={(e) => setAdjAllowNeg(e.target.checked)}
                      />
                      <span>Allow negative stock</span>
                    </label>
                    <button
                      type="submit"
                      disabled={savingAdj}
                      className="px-3 py-1.5 text-xs font-semibold rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] cursor-pointer disabled:opacity-50"
                    >
                      {savingAdj ? "Saving..." : "Apply Adjustment"}
                    </button>
                  </div>
                </form>
              )}

              {loadingMovements ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                  Loading movements...
                </div>
              ) : movements.length === 0 ? (
                <div className="py-8 text-center text-xs text-[var(--text-muted)]">
                  No stock movements recorded yet.
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 px-3">Type</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Unit Cost</th>
                      <th className="py-2 px-3 text-right">Value</th>
                      <th className="py-2 px-3">Note / Source</th>
                      <th className="py-2 pl-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {movements.map((m) => {
                      const qtyNum = Number(m.qty_change);
                      return (
                        <tr key={m.id}>
                          <td className="py-2 pr-3 font-mono text-[var(--text-muted)]">
                            {m.movement_date}
                          </td>
                          <td className="py-2 px-3 uppercase font-mono text-[10px]">
                            {m.source_type}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-mono font-semibold ${
                              qtyNum >= 0 ? "text-emerald-600" : "text-rose-600"
                            }`}
                          >
                            {qtyNum > 0 ? `+${m.qty_change}` : m.qty_change}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[var(--text-muted)]">
                            {m.unit_cost !== null && m.unit_cost !== undefined
                              ? `₹${m.unit_cost}`
                              : "—"}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-[var(--text-main)]">
                            {m.value !== undefined ? `₹${m.value}` : "—"}
                            {m.cost_estimated && !m.reversed_at && (
                              <span className="ml-1.5 px-1.5 py-0.5 text-[9px] font-medium rounded-[2px] bg-[#FEF9EC] text-[#9A6E10] border border-[#F2C14E]/40">
                                Estimated
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-[var(--text-main)]">
                            {m.source_type === "invoice" && m.source_id ? (
                              <Link
                                href={`/accounting/invoices/${m.source_id}`}
                                className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                              >
                                <span>{m.invoice_number || m.note || "Invoice"}</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            ) : m.source_type === "bill" && m.source_id ? (
                              <Link
                                href={`/accounting/bills/${m.source_id}`}
                                className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                              >
                                <span>{m.bill_number || m.note || "Bill"}</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            ) : m.source_type === "credit_note" && m.source_id ? (
                              <Link
                                href={`/accounting/credit-notes/${m.source_id}`}
                                className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                              >
                                <span>{m.credit_note_number || m.note || "Credit Note"}</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            ) : m.source_type === "vendor_credit" && m.source_id ? (
                              <Link
                                href={`/accounting/vendor-credits/${m.source_id}`}
                                className="text-[#6B5B7B] hover:underline inline-flex items-center gap-1"
                              >
                                <span>{m.vendor_credit_number || m.note || "Vendor Credit"}</span>
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            ) : (
                              m.note || "—"
                            )}
                          </td>
                          <td className="py-2 pl-3 text-right">
                            {m.reversed_at ? (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-amber-500/15 text-amber-600">
                                Reversed
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase rounded-[2px] bg-emerald-500/10 text-emerald-600">
                                Live
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
      {matrixParent && (() => {
        const children = items.filter((c) => c.parent_item_id === matrixParent.id);
        const rowSet = new Set<string>();
        const colSet = new Set<string>();
        const cellMap = new Map<string, AccountingItem>();

        for (const ch of children) {
          const suffix = ch.name.includes(" — ") ? ch.name.split(" — ").slice(1).join(" — ") : ch.name;
          const parts = suffix.split(" / ").map((p) => p.trim()).filter(Boolean);
          const rowKey = parts[0] || "Standard";
          const colKey = parts.slice(1).join(" / ") || "Default";
          rowSet.add(rowKey);
          colSet.add(colKey);
          cellMap.set(`${rowKey}|||${colKey}`, ch);
        }
        const rows = Array.from(rowSet);
        const cols = Array.from(colSet);

        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-3xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] shadow-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--text-main)]">
                    Size × Color Stock Matrix — {matrixParent.name}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)]">
                    {children.length} variants across {rows.length} group{rows.length === 1 ? "" : "s"} × {cols.length} size{cols.length === 1 ? "" : "s"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMatrixParent(null)}
                  className="p-1.5 rounded-[2px] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 overflow-x-auto max-h-[70vh]">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)]">
                      <th className="py-2 pr-3 text-left font-mono uppercase text-[10px] text-[var(--text-muted)]">
                        Color / Option
                      </th>
                      {cols.map((col) => (
                        <th
                          key={col}
                          className="py-2 px-2.5 text-center font-mono uppercase text-[10px] text-[var(--text-muted)]"
                        >
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row} className="border-b border-[var(--border-subtle)]/60">
                        <td className="py-2.5 pr-3 font-medium text-[var(--text-main)] whitespace-nowrap">
                          {row}
                        </td>
                        {cols.map((col) => {
                          const cell = cellMap.get(`${row}|||${col}`);
                          if (!cell) {
                            return (
                              <td key={col} className="py-2 px-2.5 text-center text-[var(--text-faint)]">
                                —
                              </td>
                            );
                          }
                          return (
                            <td key={col} className="py-2 px-2.5 text-center">
                              <div
                                className={`inline-flex flex-col items-center px-2.5 py-1 rounded-[2px] border ${
                                  cell.stock_qty > 0
                                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                    : "border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400"
                                }`}
                              >
                                <span className="font-mono font-bold text-xs">
                                  {cell.stock_qty} {cell.unit}
                                </span>
                                {cell.sku && (
                                  <span className="text-[9px] font-mono opacity-75">
                                    {cell.sku}
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}
    </main>
  );
}
