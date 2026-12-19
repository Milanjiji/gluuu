"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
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
import { formatStorePriceInr } from "@/lib/store/store-math";

interface StoreProductItem {
  id: string;
  name: string;
  type: "product" | "service";
  sale_price: number;
  gst_rate: number;
  hsn_code: string | null;
  unit: string;
  track_stock: boolean;
  stock_qty: number;
  is_active: boolean;
  image_url: string | null;
  shop_description: string | null;
  show_in_store: boolean;
  store_sort: number;
}

interface AddProductForm {
  name: string;
  sale_price: string;
  image_url: string;
  shop_description: string;
  store_sort: string;
  unit: string;
  gst_rate: string;
  hsn_code: string;
  show_in_store: boolean;
  track_stock: boolean;
  stock_qty: string;
  opening_unit_cost: string;
}

const DEFAULT_ADD_FORM: AddProductForm = {
  name: "",
  sale_price: "0",
  image_url: "",
  shop_description: "",
  store_sort: "0",
  unit: "pcs",
  gst_rate: "18",
  hsn_code: "",
  show_in_store: true,
  track_stock: false,
  stock_qty: "0",
  opening_unit_cost: "0",
};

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
  const [adding, setAdding] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<StoreProductItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("0");
  const [editGst, setEditGst] = useState("18");
  const [editHsn, setEditHsn] = useState("");
  const [editUnit, setEditUnit] = useState("pcs");
  const [editImage, setEditImage] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editSort, setEditSort] = useState("0");
  const [editShow, setEditShow] = useState(true);
  const [uploading, setUploading] = useState(false);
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

  const uploadImageFile = async (file: File): Promise<string | null> => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/store/upload", { method: "POST", body: fd });
    const data = (await res.json()) as { url?: string; error?: string };
    if (!res.ok || !data.url) {
      showToast(data.error || "Failed to upload image.");
      return null;
    }
    return data.url;
  };

  const handleAddUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !canEdit) return;
    setAddUploading(true);
    try {
      const url = await uploadImageFile(file);
      if (url) {
        setAddForm((p) => ({ ...p, image_url: url }));
        showToast("Product photo uploaded.");
      }
    } finally {
      setAddUploading(false);
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || adding) return;
    setAdding(true);
    try {
      const sortNum = Number.parseInt(addForm.store_sort, 10);
      const res = await fetch("/api/store/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: addForm.name.trim(),
          sale_price: addForm.sale_price.trim() || "0",
          image_url: addForm.image_url.trim() || null,
          shop_description: addForm.shop_description.trim() || null,
          store_sort: Number.isFinite(sortNum) && sortNum >= 0 ? sortNum : 0,
          unit: addForm.unit.trim() || "pcs",
          gst_rate: addForm.gst_rate.trim() || "18",
          hsn_code: addForm.hsn_code.trim() || null,
          show_in_store: addForm.show_in_store,
          track_stock: addForm.track_stock,
          stock_qty: addForm.track_stock ? addForm.stock_qty.trim() || "0" : "0",
          opening_unit_cost: addForm.track_stock ? addForm.opening_unit_cost.trim() || "0" : "0",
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
    setEditGst(String(item.gst_rate ?? 18));
    setEditHsn(item.hsn_code || "");
    setEditUnit(item.unit || "pcs");
    setEditImage(item.image_url || "");
    setEditDesc(item.shop_description || "");
    setEditSort(String(item.store_sort ?? 0));
    setEditShow(Boolean(item.show_in_store));
  };

  const handleUploadProductImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !canEdit) return;
    setUploading(true);
    try {
      const url = await uploadImageFile(file);
      if (url) {
        setEditImage(url);
        showToast("Product photo uploaded.");
      }
    } finally {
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
          gst_rate: editGst.trim() || "18",
          hsn_code: editHsn.trim() || null,
          unit: editUnit.trim() || "pcs",
          image_url: editImage.trim() || null,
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
      showToast("Product details saved.");
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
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
                        {item.track_stock ? `${item.stock_qty} ${item.unit}` : "Not tracked"}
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

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Price (₹)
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

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    HSN / SAC
                  </label>
                  <input
                    type="text"
                    value={addForm.hsn_code}
                    onChange={(e) => setAddForm((p) => ({ ...p, hsn_code: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Sort order
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={addForm.store_sort}
                    onChange={(e) => setAddForm((p) => ({ ...p, store_sort: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">Photo</label>
                <div className="flex items-center gap-2">
                  <label className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{addUploading ? "Uploading..." : "Upload photo"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={addUploading}
                      onChange={handleAddUpload}
                    />
                  </label>
                  {addForm.image_url ? (
                    <button
                      type="button"
                      onClick={() => setAddForm((p) => ({ ...p, image_url: "" }))}
                      className="px-2 py-1 rounded-[2px] border border-[var(--border-subtle)] text-rose-600 text-xs cursor-pointer"
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Shop description
                </label>
                <textarea
                  rows={2}
                  value={addForm.shop_description}
                  onChange={(e) => setAddForm((p) => ({ ...p, shop_description: e.target.value }))}
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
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
                <div className="grid grid-cols-2 gap-3 p-3 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)]">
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
                      Opening cost / unit (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={addForm.opening_unit_cost}
                      onChange={(e) =>
                        setAddForm((p) => ({ ...p, opening_unit_cost: e.target.value }))
                      }
                      className="w-full px-3 py-1.5 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none"
                    />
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

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Price (₹)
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

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    HSN / SAC
                  </label>
                  <input
                    type="text"
                    value={editHsn}
                    onChange={(e) => setEditHsn(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Sort order
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100000"
                    value={editSort}
                    onChange={(e) => setEditSort(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">Photo</label>
                <div className="flex items-center gap-2">
                  <label className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>{uploading ? "Uploading..." : "Upload photo"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploading}
                      onChange={handleUploadProductImage}
                    />
                  </label>
                  {editImage ? (
                    <button
                      type="button"
                      onClick={() => setEditImage("")}
                      className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-rose-600 text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Clear</span>
                    </button>
                  ) : null}
                </div>
                {editImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={editImage}
                    alt={editing.name}
                    className="w-full h-32 object-cover rounded-[2px] border border-[var(--border-subtle)]"
                  />
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[var(--text-main)]">
                  Shop description
                </label>
                <textarea
                  rows={3}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  placeholder="Short description shown on the store card..."
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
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
