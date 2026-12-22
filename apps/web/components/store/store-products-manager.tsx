"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Loader2,
  Package,
  Pencil,
  Plus,
  Power,
  Trash2,
  X,
} from "lucide-react";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import HsnSelect from "@/components/accounting/hsn-select";
import { generateInternalEan13 } from "@/lib/accounting/pos-math";
import { computeLowStockStatus, formatStorePriceInr } from "@/lib/store/store-math";
import { uploadImageWithProgress } from "@/lib/store/upload-client";

const MAX_PHOTOS = 5;

interface StoreProductItem {
  id: string;
  name: string;
  type: "product" | "service";
  sale_price: number;
  purchase_price?: number | null;
  wholesale_price?: number | null;
  gst_rate: number;
  hsn_code: string | null;
  barcode?: string | null;
  unit: string;
  track_stock: boolean;
  stock_qty: number;
  reorder_level?: number | null;
  latest_intake_qty?: number | null;
  is_low_stock?: boolean;
  low_stock_threshold?: number | null;
  is_auto_ten_percent?: boolean;
  is_active: boolean;
  image_url: string | null;
  image_urls?: string[];
  shop_description: string | null;
  show_in_store: boolean;
  store_sort: number;
}

interface AddProductForm {
  name: string;
  sale_price: string;
  purchase_price: string;
  wholesale_price: string;
  image_urls: string[];
  shop_description: string;
  store_sort: string;
  unit: string;
  gst_rate: string;
  hsn_code: string;
  barcode: string;
  show_in_store: boolean;
  track_stock: boolean;
  stock_qty: string;
  reorder_level: string;
  opening_unit_cost: string;
}

const DEFAULT_ADD_FORM: AddProductForm = {
  name: "",
  sale_price: "0",
  purchase_price: "",
  wholesale_price: "",
  image_urls: [],
  shop_description: "",
  store_sort: "0",
  unit: "pcs",
  gst_rate: "18",
  hsn_code: "",
  barcode: "",
  show_in_store: true,
  track_stock: false,
  stock_qty: "0",
  reorder_level: "",
  opening_unit_cost: "",
};

function PhotoGalleryField({
  urls,
  uploading,
  uploadProgress = 0,
  onUpload,
  onChange,
}: {
  urls: string[];
  uploading: boolean;
  uploadProgress?: number;
  onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onChange: (next: string[]) => void;
}) {
  const movePhoto = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= urls.length || fromIdx === toIdx) return;
    const copy = [...urls];
    const [item] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, item);
    onChange(copy);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-medium text-[var(--text-main)]">
          Product photos ({urls.length}/{MAX_PHOTOS})
        </label>
        {urls.length < MAX_PHOTOS && (
          <label className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
            <ImagePlus className="w-3.5 h-3.5" />
            <span>{uploading ? `Uploading ${uploadProgress}%...` : "Add photos"}</span>
            <input
              type="file"
              multiple
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={uploading}
              onChange={onUpload}
            />
          </label>
        )}
      </div>

      {uploading && (
        <div className="w-full h-1.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] overflow-hidden">
          <div
            className="h-full bg-[#6B5B7B] transition-all duration-150"
            style={{ width: `${uploadProgress}%` }}
          />
        </div>
      )}

      {urls.length > 0 && (
        <>
          <div className="flex flex-wrap gap-2">
            {urls.map((url, idx) => (
              <div
                key={url}
                className={`w-24 rounded-[2px] border bg-[var(--bg-elevated)] overflow-hidden ${
                  idx === 0 ? "border-[#F2C14E]" : "border-[var(--border-subtle)]"
                }`}
              >
                <div className="relative w-24 h-20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`Product photo ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => onChange(urls.filter((u) => u !== url))}
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-[2px] bg-[#28282E]/85 text-white flex items-center justify-center cursor-pointer"
                    title="Remove photo"
                  >
                    <X className="w-3 h-3" />
                  </button>
                  {idx === 0 ? (
                    <span className="absolute bottom-0.5 left-0.5 px-1 py-0.2 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-[9px] font-semibold">
                      1st photo
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => movePhoto(idx, 0)}
                      className="absolute bottom-0.5 left-0.5 px-1 py-0.2 rounded-[2px] bg-[#28282E]/85 text-white text-[9px] hover:bg-[#6B5B7B] cursor-pointer"
                    >
                      Make 1st
                    </button>
                  )}
                </div>
                {urls.length > 1 && (
                  <div className="flex items-center justify-between px-1 py-0.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[10px] text-[var(--text-muted)]">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => movePhoto(idx, idx - 1)}
                      className="p-0.5 hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                      title="Move earlier"
                    >
                      <ArrowLeft className="w-3 h-3" />
                    </button>
                    <span className="font-mono">#{idx + 1}</span>
                    <button
                      type="button"
                      disabled={idx === urls.length - 1}
                      onClick={() => movePhoto(idx, idx + 1)}
                      className="p-0.5 hover:text-[var(--text-main)] disabled:opacity-30 cursor-pointer"
                      title="Move later"
                    >
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
          <p className="text-[10px] text-[var(--text-muted)]">
            The 1st photo appears on your store card and opens first in the gallery. Use arrows or &ldquo;Make 1st&rdquo; to reorder.
          </p>
        </>
      )}
    </div>
  );
}

export function StoreProductsManager() {
  const { role } = useActiveBusinessRole();
  const canEdit = role === "owner" || role === "accountant";
  const canDelete = role === "owner";

  const [products, setProducts] = useState<StoreProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Add modal
  const [addOpen, setAddOpen] = useState(false);
  const [addForm, setAddForm] = useState<AddProductForm>(DEFAULT_ADD_FORM);
  const [addUploading, setAddUploading] = useState(false);
  const [addUploadProgress, setAddUploadProgress] = useState(0);
  const [addAdvancedCostOpen, setAddAdvancedCostOpen] = useState(false);
  const [adding, setAdding] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<StoreProductItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("0");
  const [editPurchasePrice, setEditPurchasePrice] = useState("");
  const [editWholesalePrice, setEditWholesalePrice] = useState("");
  const [editGst, setEditGst] = useState("18");
  const [editHsn, setEditHsn] = useState("");
  const [editBarcode, setEditBarcode] = useState("");
  const [editTrackStock, setEditTrackStock] = useState(false);
  const [editReorderLevel, setEditReorderLevel] = useState("");
  const [editUnit, setEditUnit] = useState("pcs");
  const [editImages, setEditImages] = useState<string[]>([]);
  const [editDesc, setEditDesc] = useState("");
  const [editSort, setEditSort] = useState("0");
  const [editShow, setEditShow] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [editUploadProgress, setEditUploadProgress] = useState(0);
  const [savingEdit, setSavingEdit] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<StoreProductItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4000);
  };

  useEffect(() => {
    let active = true;
    fetch("/api/store/products", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: { products?: StoreProductItem[]; error?: string }) => {
        if (!active) return;
        if (Array.isArray(data.products)) setProducts(data.products);
        else setErrorMsg(data.error || "Failed to load store products.");
      })
      .catch(() => {
        if (active) setErrorMsg("Failed to load store products.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const duplicateNameMatch =
    addForm.name.trim() !== "" &&
    products.some(
      (p) => p.is_active && p.name.trim().toLowerCase() === addForm.name.trim().toLowerCase()
    );

  const uploadManyFiles = async (
    files: FileList | null,
    existing: string[],
    onProgress?: (pct: number) => void
  ): Promise<string[]> => {
    if (!files || files.length === 0 || !canEdit) return existing;
    const remaining = Math.max(0, MAX_PHOTOS - existing.length);
    if (remaining === 0) {
      showToast(`Maximum ${MAX_PHOTOS} photos allowed.`);
      return existing;
    }
    const chosen = Array.from(files).slice(0, remaining);
    const next = [...existing];
    for (let i = 0; i < chosen.length; i++) {
      const file = chosen[i];
      const res = await uploadImageWithProgress(file, (pct) => {
        const overall = Math.round(((i + pct / 100) / chosen.length) * 100);
        onProgress?.(overall);
      });
      if (!res.url) {
        showToast(res.error || "Failed to upload image.");
      } else if (!next.includes(res.url)) {
        next.push(res.url);
      }
    }
    if (next.length > existing.length) {
      showToast(
        next.length - existing.length === 1
          ? "Product photo uploaded."
          : `${next.length - existing.length} product photos uploaded.`
      );
    }
    return next;
  };

  const handleAddUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !canEdit) return;
    setAddUploading(true);
    setAddUploadProgress(0);
    try {
      const next = await uploadManyFiles(files, addForm.image_urls, setAddUploadProgress);
      setAddForm((p) => ({ ...p, image_urls: next }));
    } finally {
      e.target.value = "";
      setAddUploading(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || adding) return;
    setAdding(true);
    try {
      const sortNum = Number.parseInt(addForm.store_sort, 10);
      const effectiveOpeningCost =
        addForm.opening_unit_cost.trim() !== ""
          ? addForm.opening_unit_cost.trim()
          : addForm.purchase_price.trim() || "0";
      const res = await fetch("/api/store/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: addForm.name.trim(),
          sale_price: addForm.sale_price.trim() || "0",
          purchase_price: addForm.purchase_price.trim() === "" ? null : addForm.purchase_price.trim(),
          wholesale_price: addForm.wholesale_price.trim() === "" ? null : addForm.wholesale_price.trim(),
          image_urls: addForm.image_urls,
          image_url: addForm.image_urls[0] ?? null,
          shop_description: addForm.shop_description.trim() || null,
          store_sort: Number.isFinite(sortNum) && sortNum >= 0 ? sortNum : 0,
          unit: addForm.unit.trim() || "pcs",
          gst_rate: addForm.gst_rate.trim() || "18",
          hsn_code: addForm.hsn_code.trim() || null,
          barcode: addForm.barcode.trim() || null,
          show_in_store: addForm.show_in_store,
          track_stock: addForm.track_stock,
          stock_qty: addForm.track_stock ? addForm.stock_qty.trim() || "0" : "0",
          reorder_level:
            addForm.track_stock && addForm.reorder_level.trim() !== ""
              ? addForm.reorder_level.trim()
              : null,
          opening_unit_cost: addForm.track_stock ? effectiveOpeningCost : "0",
        }),
      });
      const data = (await res.json()) as {
        product?: StoreProductItem;
        duplicateNameWarning?: string | null;
        error?: string;
      };
      if (!res.ok || !data.product) {
        showToast(data.error || "Could not create product.");
        return;
      }
      setProducts((prev) => [data.product!, ...prev]);
      setAddForm(DEFAULT_ADD_FORM);
      setAddAdvancedCostOpen(false);
      setAddOpen(false);
      showToast(
        data.duplicateNameWarning
          ? `Product added (${data.duplicateNameWarning})`
          : "Product added to catalog and store."
      );
    } finally {
      setAdding(false);
    }
  };

  const handleToggleShow = async (item: StoreProductItem) => {
    if (!canEdit || !item.is_active) return;
    const nextVal = !item.show_in_store;
    setProducts((prev) =>
      prev.map((p) => (p.id === item.id ? { ...p, show_in_store: nextVal } : p))
    );
    try {
      const res = await fetch(`/api/store/products/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ show_in_store: nextVal }),
      });
      const data = (await res.json()) as { error?: string; product?: StoreProductItem };
      if (!res.ok) {
        setProducts((prev) =>
          prev.map((p) => (p.id === item.id ? { ...p, show_in_store: item.show_in_store } : p))
        );
        showToast(data.error || "Could not update item.");
        return;
      }
      showToast(
        nextVal ? `${item.name} is now shown in your store.` : `${item.name} hidden from store.`
      );
    } catch {
      setProducts((prev) =>
        prev.map((p) => (p.id === item.id ? { ...p, show_in_store: item.show_in_store } : p))
      );
      showToast("Failed to update item.");
    }
  };

  const handleToggleActive = async (item: StoreProductItem) => {
    if (!canEdit) return;
    const nextActive = !item.is_active;
    const res = await fetch(`/api/store/products/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: nextActive }),
    });
    const data = (await res.json()) as { product?: StoreProductItem; error?: string };
    if (!res.ok || !data.product) {
      showToast(data.error || "Could not update item status.");
      return;
    }
    setProducts((prev) => prev.map((p) => (p.id === item.id ? data.product! : p)));
    showToast(nextActive ? `${item.name} reactivated.` : `${item.name} deactivated.`);
  };

  const handleDeleteProduct = async () => {
    if (!deleteTarget || !canDelete || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/store/products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        showToast(data.error || "Could not delete product.");
        setDeleteTarget(null);
        return;
      }
      setProducts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      showToast(`${deleteTarget.name} deleted.`);
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const openEdit = (item: StoreProductItem) => {
    setEditing(item);
    setEditName(item.name);
    setEditPrice(String(item.sale_price ?? 0));
    setEditPurchasePrice(
      item.purchase_price !== null && item.purchase_price !== undefined
        ? String(item.purchase_price)
        : ""
    );
    setEditWholesalePrice(
      item.wholesale_price !== null && item.wholesale_price !== undefined
        ? String(item.wholesale_price)
        : ""
    );
    setEditGst(String(item.gst_rate ?? 18));
    setEditHsn(item.hsn_code || "");
    setEditBarcode(item.barcode || "");
    setEditTrackStock(Boolean(item.track_stock));
    setEditReorderLevel(
      item.reorder_level !== null && item.reorder_level !== undefined
        ? String(item.reorder_level)
        : ""
    );
    setEditUnit(item.unit || "pcs");
    const imgs =
      Array.isArray(item.image_urls) && item.image_urls.length > 0
        ? item.image_urls
        : item.image_url
          ? [item.image_url]
          : [];
    setEditImages(imgs);
    setEditDesc(item.shop_description || "");
    setEditSort(String(item.store_sort ?? 0));
    setEditShow(Boolean(item.show_in_store));
  };

  const handleUploadProductImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !canEdit) return;
    setUploading(true);
    setEditUploadProgress(0);
    try {
      const next = await uploadManyFiles(files, editImages, setEditUploadProgress);
      setEditImages(next);
    } finally {
      e.target.value = "";
      setUploading(false);
    }
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !canEdit || savingEdit) return;
    setSavingEdit(true);
    try {
      const sortNum = Number.parseInt(editSort, 10);
      const res = await fetch(`/api/store/products/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          sale_price: editPrice.trim() || "0",
          purchase_price: editPurchasePrice.trim() === "" ? null : editPurchasePrice.trim(),
          wholesale_price: editWholesalePrice.trim() === "" ? null : editWholesalePrice.trim(),
          gst_rate: editGst.trim() || "18",
          hsn_code: editHsn.trim() || null,
          barcode: editBarcode.trim() || null,
          track_stock: editTrackStock,
          reorder_level:
            editTrackStock && editReorderLevel.trim() !== ""
              ? editReorderLevel.trim()
              : editTrackStock
                ? null
                : undefined,
          unit: editUnit.trim() || "pcs",
          image_urls: editImages,
          image_url: editImages[0] ?? null,
          shop_description: editDesc.trim() || null,
          show_in_store: editing.is_active ? editShow : false,
          store_sort: Number.isFinite(sortNum) && sortNum >= 0 ? sortNum : 0,
        }),
      });
      const data = (await res.json()) as { product?: StoreProductItem; error?: string };
      if (!res.ok || !data.product) {
        showToast(data.error || "Could not save product changes.");
        return;
      }
      setProducts((prev) =>
        prev.map((p) => (p.id === editing.id ? data.product! : p))
      );
      setEditing(null);
      window.dispatchEvent(new Event("gluuu:invites-updated"));
      showToast("Product details saved.");
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] mb-1">
            <Link href="/store" className="hover:text-[#6B5B7B]">
              Store
            </Link>
            <span>/</span>
            <span>Products</span>
          </div>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">Store Products</h1>
          <p className="text-xs text-[var(--text-muted)]">
            Add products directly or choose which active items appear on your public store.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/store/design"
            className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-main)] hover:border-[#6B5B7B]"
          >
            Store design
          </Link>
          {canEdit ? (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="px-3.5 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add product</span>
            </button>
          ) : null}
        </div>
      </div>

      {toastMsg ? (
        <div className="px-3 py-2 rounded-[2px] border border-[#6B5B7B]/40 bg-[#F4F0F7] dark:bg-[#2C2535] text-xs text-[var(--text-main)]">
          {toastMsg}
        </div>
      ) : null}

      {errorMsg ? (
        <div className="px-3 py-2 rounded-[2px] border border-rose-500/40 bg-rose-500/10 text-xs text-rose-600">
          {errorMsg}
        </div>
      ) : null}

      <div className="border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] overflow-hidden">
        {loading ? (
          <div className="p-6 flex items-center gap-2 text-xs text-[var(--text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Loading items...</span>
          </div>
        ) : products.length === 0 ? (
          <div className="p-6 text-xs text-[var(--text-muted)]">
            No items found. Click &ldquo;Add product&rdquo; to create your first product.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                  <th className="py-2.5 px-4 font-medium">Photo</th>
                  <th className="py-2.5 px-4 font-medium">Name</th>
                  <th className="py-2.5 px-4 font-medium">Price</th>
                  <th className="py-2.5 px-4 font-medium">Stock</th>
                  <th className="py-2.5 px-4 font-medium">Show in store</th>
                  {canEdit ? <th className="py-2.5 px-4 font-medium text-right">Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {products.map((item) => {
                  const { priceFormatted } = formatStorePriceInr(item.sale_price);
                  const lowStatus = computeLowStockStatus({
                    is_active: item.is_active,
                    track_stock: item.track_stock,
                    stock_qty: item.stock_qty,
                    reorder_level: item.reorder_level ?? null,
                    latest_intake_qty: item.latest_intake_qty ?? null,
                  });
                  const isLow = item.is_low_stock ?? lowStatus.isLowStock;
                  const threshold = item.low_stock_threshold ?? lowStatus.thresholdQty;
                  const isAutoTen = item.is_auto_ten_percent ?? lowStatus.isAutoTenPercent;
                  return (
                    <tr
                      key={item.id}
                      className="border-b border-[var(--border-subtle)] last:border-b-0"
                    >
                      <td className="py-2.5 px-4">
                        <div className="w-10 h-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-center overflow-hidden">
                          {item.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={item.image_url}
                              alt={item.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Package className="w-4 h-4 text-[var(--text-faint)]" />
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-medium text-[var(--text-main)]">
                        <div className="flex items-center gap-2">
                          {isLow ? (
                            <span
                              className="w-2 h-2 rounded-full bg-[#F2C14E] shrink-0"
                              title={`Low stock (${item.stock_qty} ${item.unit} left)`}
                            />
                          ) : null}
                          <span>{item.name}</span>
                          {!item.is_active ? (
                            <span className="px-1.5 py-0.5 text-[10px] rounded-[2px] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                              Inactive
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[var(--text-main)]">
                        {priceFormatted}
                      </td>
                      <td className="py-2.5 px-4 text-[var(--text-muted)]">
                        {item.track_stock ? (
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={
                                  isLow
                                    ? "font-mono font-semibold text-[#B8891B]"
                                    : "font-mono"
                                }
                              >
                                {item.stock_qty} {item.unit}
                              </span>
                              {isLow ? (
                                <span className="px-1.5 py-0.5 text-[10px] font-medium rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E] text-[#28282E]">
                                  Low stock
                                </span>
                              ) : null}
                            </div>
                            {threshold !== null && (
                              <p className="text-[10px] text-[var(--text-faint)]">
                                Alert ≤ {threshold}
                                {isAutoTen ? " (10% of intake)" : ""}
                              </p>
                            )}
                          </div>
                        ) : (
                          "Not tracked"
                        )}
                      </td>
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.show_in_store}
                          disabled={!canEdit || !item.is_active}
                          onClick={() => handleToggleShow(item)}
                          title={
                            !item.is_active
                              ? "Only active items can be shown in the store"
                              : undefined
                          }
                          className={`w-9 h-5 rounded-[2px] p-0.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            item.show_in_store ? "bg-[#F2C14E]" : "bg-[var(--border-subtle)]"
                          }`}
                        >
                          <span
                            className={`block w-4 h-4 rounded-[2px] bg-[#28282E] transition-transform ${
                              item.show_in_store ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </td>
                      {canEdit ? (
                        <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(item)}
                            className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs inline-flex items-center gap-1 cursor-pointer"
                            title={item.is_active ? "Deactivate" : "Reactivate"}
                          >
                            <Power className="w-3 h-3" />
                            <span>{item.is_active ? "Deactivate" : "Reactivate"}</span>
                          </button>
                          {canDelete ? (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] hover:border-rose-500 text-rose-600 text-xs inline-flex items-center gap-1 cursor-pointer"
                              title="Delete"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          ) : null}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Product Modal */}
      {addOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-main)]">Add product</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Product name *
                </label>
                <input
                  type="text"
                  required
                  value={addForm.name}
                  onChange={(e) => setAddForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. Steel Office Chair"
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
                {duplicateNameMatch ? (
                  <p className="text-[11px] text-[#B8891B] flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>An active item with this name already exists.</span>
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Selling Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={addForm.sale_price}
                    onChange={(e) => setAddForm((p) => ({ ...p, sale_price: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Purchase / Cost (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Optional"
                    value={addForm.purchase_price}
                    onChange={(e) => setAddForm((p) => ({ ...p, purchase_price: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Wholesale Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Optional"
                    value={addForm.wholesale_price}
                    onChange={(e) => setAddForm((p) => ({ ...p, wholesale_price: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">Unit</label>
                  <input
                    type="text"
                    value={addForm.unit}
                    onChange={(e) => setAddForm((p) => ({ ...p, unit: e.target.value }))}
                    className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    GST %
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={addForm.gst_rate}
                    onChange={(e) => setAddForm((p) => ({ ...p, gst_rate: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    HSN / SAC
                  </label>
                  <HsnSelect
                    value={addForm.hsn_code}
                    onChange={(code) => setAddForm((p) => ({ ...p, hsn_code: code }))}
                    onSelectEntry={(entry) =>
                      setAddForm((p) => ({
                        ...p,
                        hsn_code: entry.code,
                        gst_rate: String(entry.gstRate),
                      }))
                    }
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-[var(--text-main)]">
                      Barcode (optional)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setAddForm((p) => ({ ...p, barcode: generateInternalEan13() }))
                      }
                      className="text-[11px] font-medium text-[#6B5B7B] hover:underline cursor-pointer"
                    >
                      Generate
                    </button>
                  </div>
                  <input
                    type="text"
                    value={addForm.barcode}
                    onChange={(e) => setAddForm((p) => ({ ...p, barcode: e.target.value }))}
                    placeholder="Scan or generate EAN-13"
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              <PhotoGalleryField
                urls={addForm.image_urls}
                uploading={addUploading}
                uploadProgress={addUploadProgress}
                onUpload={handleAddUpload}
                onChange={(next) => setAddForm((p) => ({ ...p, image_urls: next }))}
              />

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Product description
                </label>
                <textarea
                  rows={2}
                  value={addForm.shop_description}
                  onChange={(e) => setAddForm((p) => ({ ...p, shop_description: e.target.value }))}
                  placeholder="Describe your product for customers (material, size, usage)..."
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-[var(--text-main)]">Show in store</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={addForm.show_in_store}
                    onClick={() => setAddForm((p) => ({ ...p, show_in_store: !p.show_in_store }))}
                    className={`w-9 h-5 rounded-[2px] p-0.5 transition-colors cursor-pointer ${
                      addForm.show_in_store ? "bg-[#F2C14E]" : "bg-[var(--border-subtle)]"
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-[2px] bg-[#28282E] transition-transform ${
                        addForm.show_in_store ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
                {addForm.show_in_store && (
                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] text-[var(--text-muted)]">
                      Display order (optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      placeholder="0"
                      value={addForm.store_sort}
                      onChange={(e) => setAddForm((p) => ({ ...p, store_sort: e.target.value }))}
                      className="w-16 px-2 py-1 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-main)]">Track stock</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={addForm.track_stock}
                  onClick={() => setAddForm((p) => ({ ...p, track_stock: !p.track_stock }))}
                  className={`w-9 h-5 rounded-[2px] p-0.5 transition-colors cursor-pointer ${
                    addForm.track_stock ? "bg-[#6B5B7B]" : "bg-[var(--border-subtle)]"
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-[2px] bg-white transition-transform ${
                      addForm.track_stock ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {addForm.track_stock ? (
                <div className="space-y-2.5 p-3 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[var(--text-main)]">
                        Opening quantity
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        value={addForm.stock_qty}
                        onChange={(e) => setAddForm((p) => ({ ...p, stock_qty: e.target.value }))}
                        className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-medium text-[var(--text-main)]">
                        Low-stock alert threshold (optional)
                      </label>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        placeholder="Auto 10% of intake"
                        value={addForm.reorder_level}
                        onChange={(e) => setAddForm((p) => ({ ...p, reorder_level: e.target.value }))}
                        className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none"
                      />
                      <p className="text-[10px] text-[var(--text-muted)]">
                        Leave blank to auto-alert at 10% of intake qty.
                      </p>
                    </div>
                  </div>

                  <div className="pt-1 border-t border-[var(--border-subtle)]">
                    <button
                      type="button"
                      onClick={() => setAddAdvancedCostOpen((v) => !v)}
                      className="text-[11px] font-medium text-[#6B5B7B] hover:underline cursor-pointer"
                    >
                      {addAdvancedCostOpen
                        ? "Hide Advanced: Starting Stock Cost"
                        : "Advanced: Starting Stock Cost"}
                    </button>
                    {addAdvancedCostOpen && (
                      <div className="mt-2 space-y-1">
                        <label className="block text-xs font-medium text-[var(--text-main)]">
                          Opening cost / unit (₹)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder={addForm.purchase_price || "Defaults to Purchase Price"}
                          value={addForm.opening_unit_cost}
                          onChange={(e) =>
                            setAddForm((p) => ({ ...p, opening_unit_cost: e.target.value }))
                          }
                          className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none"
                        />
                        <p className="text-[10px] text-[var(--text-muted)]">
                          Cost of your existing stock already on the shelf before today. Leave blank to use Purchase Price.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium text-xs cursor-pointer disabled:opacity-50"
                >
                  {adding ? "Creating..." : "Create product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Edit Product Modal (no stock quantity edit here) */}
      {editing ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-4 shadow-lg">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[var(--text-main)]">
                Edit product: {editing.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-main)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveModal} className="space-y-3.5">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">Name *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Selling Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Purchase / Cost (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Optional"
                    value={editPurchasePrice}
                    onChange={(e) => setEditPurchasePrice(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Wholesale Price (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Optional"
                    value={editWholesalePrice}
                    onChange={(e) => setEditWholesalePrice(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">Unit</label>
                  <input
                    type="text"
                    value={editUnit}
                    onChange={(e) => setEditUnit(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    GST %
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    value={editGst}
                    onChange={(e) => setEditGst(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    HSN / SAC
                  </label>
                  <HsnSelect
                    value={editHsn}
                    onChange={setEditHsn}
                    onSelectEntry={(entry) => {
                      setEditHsn(entry.code);
                      setEditGst(String(entry.gstRate));
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-[var(--text-main)]">
                      Barcode (optional)
                    </label>
                    <button
                      type="button"
                      onClick={() => setEditBarcode(generateInternalEan13())}
                      className="text-[11px] font-medium text-[#6B5B7B] hover:underline cursor-pointer"
                    >
                      Generate
                    </button>
                  </div>
                  <input
                    type="text"
                    value={editBarcode}
                    onChange={(e) => setEditBarcode(e.target.value)}
                    placeholder="Scan or generate EAN-13"
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-main)]">Track stock</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={editTrackStock}
                  onClick={() => setEditTrackStock((v) => !v)}
                  className={`w-9 h-5 rounded-[2px] p-0.5 transition-colors cursor-pointer ${
                    editTrackStock ? "bg-[#6B5B7B]" : "bg-[var(--border-subtle)]"
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-[2px] bg-white transition-transform ${
                      editTrackStock ? "translate-x-4" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {editTrackStock && (
                <div className="space-y-1 p-3 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Low-stock alert threshold (current stock: {editing.stock_qty} {editing.unit})
                  </label>
                  <input
                    type="number"
                    step="0.001"
                    min="0"
                    placeholder="Auto 10% of intake"
                    value={editReorderLevel}
                    onChange={(e) => setEditReorderLevel(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                  <p className="text-[10px] text-[var(--text-muted)]">
                    Leave blank to automatically alert when stock drops to 10% of your latest intake.
                  </p>
                </div>
              )}

              <PhotoGalleryField
                urls={editImages}
                uploading={uploading}
                uploadProgress={editUploadProgress}
                onUpload={handleUploadProductImage}
                onChange={setEditImages}
              />

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Product description
                </label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Describe your product for customers (material, size, usage)..."
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--border-subtle)]">
                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-[var(--text-main)]">Show in store</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={editShow}
                    disabled={!editing.is_active}
                    onClick={() => setEditShow((v) => !v)}
                    className={`w-9 h-5 rounded-[2px] p-0.5 transition-colors cursor-pointer disabled:opacity-40 ${
                      editShow ? "bg-[#F2C14E]" : "bg-[var(--border-subtle)]"
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-[2px] bg-[#28282E] transition-transform ${
                        editShow ? "translate-x-4" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
                {editShow && (
                  <div className="flex items-center gap-1.5">
                    <label className="text-[11px] text-[var(--text-muted)]">
                      Display order (optional)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100000"
                      placeholder="0"
                      value={editSort}
                      onChange={(e) => setEditSort(e.target.value)}
                      className="w-16 px-2 py-1 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium text-xs cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? "Saving..." : "Save"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Delete Confirm Modal */}
      {deleteTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-[2px] p-5 space-y-3 shadow-lg">
            <h3 className="text-sm font-semibold text-[var(--text-main)]">Delete product?</h3>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              Delete <strong>{deleteTarget.name}</strong>? Items used on invoices cannot be deleted and must be deactivated instead.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs text-[var(--text-muted)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteProduct}
                className="px-3 py-1.5 rounded-[2px] bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
