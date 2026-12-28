"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ExternalLink,
  ImagePlus,
  Loader2,
  Maximize2,
  Minimize2,
  Save,
  Trash2,
} from "lucide-react";
import { useActiveBusinessRole } from "@/components/accounting/use-active-business-role";
import {
  ClassicStoreTemplate,
  type EditableStoreField,
} from "@/components/store/classic-store-template";
import {
  StoreSetupWizard,
  type StoreBuilderMode,
} from "@/components/store/store-setup-wizard";
import {
  getStoreTemplateMeta,
  normalizeStoreTemplateId,
  type StoreTemplateId,
} from "@/lib/store/store-templates";
import { formatStorePriceInr } from "@/lib/store/store-math";
import { uploadImageWithProgress } from "@/lib/store/upload-client";
import { fromPaise, toPaise } from "@/lib/accounting/money";

interface StoreSettingsForm {
  store_name: string;
  slug: string;
  is_published: boolean;
  hero_image_url: string;
  hero_title: string;
  hero_subtitle: string;
  primary_button_label: string;
  secondary_button_label: string;
  whatsapp_number: string;
  products_heading: string;
  orders_enabled: boolean;
  cod_enabled: boolean;
  upi_enabled: boolean;
  upi_id: string;
  payment_instructions: string;
  min_order_rupees: string;
  order_note: string;
  announcement_text: string;
  announcement_enabled: boolean;
  seo_title: string;
  seo_description: string;
  meta_pixel_id: string;
  ga_measurement_id: string;
  instagram_url: string;
  facebook_url: string;
  lead_capture_enabled: boolean;
}

interface ProductItem {
  id: string;
  name: string;
  unit?: string;
  sale_price: number;
  track_stock: boolean;
  stock_qty: number;
  is_active: boolean;
  image_url: string | null;
  image_urls?: string[];
  shop_description: string | null;
  show_in_store: boolean;
  store_sort: number;
}

const DEFAULT_FORM: StoreSettingsForm = {
  store_name: "",
  slug: "",
  is_published: false,
  hero_image_url: "",
  hero_title: "Welcome",
  hero_subtitle: "",
  primary_button_label: "See products",
  secondary_button_label: "Chat on WhatsApp",
  whatsapp_number: "",
  products_heading: "Our products",
  orders_enabled: false,
  cod_enabled: true,
  upi_enabled: false,
  upi_id: "",
  payment_instructions: "",
  min_order_rupees: "0",
  order_note: "",
  announcement_text: "",
  announcement_enabled: false,
  seo_title: "",
  seo_description: "",
  meta_pixel_id: "",
  ga_measurement_id: "",
  instagram_url: "",
  facebook_url: "",
  lead_capture_enabled: true,
};

export function StoreDesignManager() {
  const { role } = useActiveBusinessRole();
  const canEdit = role === "owner" || role === "accountant";

  const [form, setForm] = useState<StoreSettingsForm>(DEFAULT_FORM);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showWizard, setShowWizard] = useState(false);
  const [builderMode, setBuilderMode] = useState<StoreBuilderMode>("prebuilt");
  const [templateStyle, setTemplateStyle] = useState<StoreTemplateId>("atelier");
  const [showAdvancedForm, setShowAdvancedForm] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isFullscreen]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [slugStatus, setSlugStatus] = useState<{
    checking: boolean;
    valid: boolean;
    available: boolean;
    error?: string;
  } | null>(null);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://app.example.com";

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((prev) => (prev === msg ? null : prev)), 4000);
  };

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/store/settings", { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/store/products", { cache: "no-store" }).then((r) => r.json()),
    ])
      .then(([sData, pData]) => {
        if (!active) return;
        if (sData?.settings) {
          const s = sData.settings;
          setForm({
            store_name: s.store_name || "",
            slug: s.slug || "",
            is_published: Boolean(s.is_published),
            hero_image_url: s.hero_image_url || "",
            hero_title: s.hero_title || "Welcome",
            hero_subtitle: s.hero_subtitle || "",
            primary_button_label: s.primary_button_label || "See products",
            secondary_button_label: s.secondary_button_label || "Chat on WhatsApp",
            whatsapp_number: s.whatsapp_number || "",
            products_heading: s.products_heading || "Our products",
            orders_enabled: Boolean(s.orders_enabled),
            cod_enabled: s.cod_enabled !== undefined ? Boolean(s.cod_enabled) : true,
            upi_enabled: Boolean(s.upi_enabled),
            upi_id: s.upi_id || "",
            payment_instructions: s.payment_instructions || "",
            min_order_rupees: fromPaise(Number(s.min_order_paise ?? 0)),
            order_note: s.order_note || "",
            announcement_text: s.announcement_text || "",
            announcement_enabled: Boolean(s.announcement_enabled),
            seo_title: s.seo_title || "",
            seo_description: s.seo_description || "",
            meta_pixel_id: s.meta_pixel_id || "",
            ga_measurement_id: s.ga_measurement_id || "",
            instagram_url: s.instagram_url || "",
            facebook_url: s.facebook_url || "",
            lead_capture_enabled: s.lead_capture_enabled !== undefined ? Boolean(s.lead_capture_enabled) : true,
          });
          const wantsWizard =
            typeof window !== "undefined" &&
            new URLSearchParams(window.location.search).get("wizard") === "1";
          if (!s.slug || wantsWizard) {
            setShowWizard(true);
          } else if (typeof window !== "undefined") {
            const savedTpl = window.localStorage.getItem(`gluuu_store_tpl_${s.slug}`);
            if (savedTpl) {
              setTemplateStyle(normalizeStoreTemplateId(savedTpl));
            }
          }
        } else {
          setShowWizard(true);
        }
        if (Array.isArray(pData?.products)) {
          setProducts(pData.products);
        }
      })
      .catch(() => {
        if (active) setErrorMsg("Failed to load store settings.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const trimmed = form.slug.trim();
    if (!trimmed) {
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSlugStatus({ checking: true, valid: true, available: true });
      try {
        const res = await fetch(
          `/api/store/slug-check?slug=${encodeURIComponent(trimmed)}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          valid?: boolean;
          available?: boolean;
          error?: string;
        };
        if (!active) return;
        setSlugStatus({
          checking: false,
          valid: Boolean(data.valid),
          available: Boolean(data.available),
          error: data.error,
        });
      } catch {
        if (active) setSlugStatus(null);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [form.slug]);

  const uploadHeroFile = async (file: File) => {
    if (!canEdit) return;
    setUploading(true);
    setUploadProgress(0);
    setErrorMsg(null);
    try {
      const data = await uploadImageWithProgress(file, setUploadProgress);
      if (!data.url) {
        setErrorMsg(data.error || "Failed to upload image.");
        return;
      }
      setForm((prev) => ({ ...prev, hero_image_url: data.url! }));
      showToast("Hero image uploaded.");
    } catch {
      setErrorMsg("Unable to upload image right now.");
    } finally {
      setUploading(false);
    }
  };

  const handleHeroUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    await uploadHeroFile(file);
  };

  const saveSettings = async (overridePublished?: boolean) => {
    if (!canEdit || saving) return;
    setSaving(true);
    setErrorMsg(null);
    const nextPublished =
      overridePublished !== undefined ? overridePublished : form.is_published;
    let minOrderPaise = 0;
    try {
      minOrderPaise = toPaise(form.min_order_rupees || "0");
    } catch {
      setErrorMsg("Minimum order amount must be a valid amount.");
      setSaving(false);
      return;
    }
    try {
      const res = await fetch("/api/store/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          store_name: form.store_name,
          slug: form.slug,
          is_published: nextPublished,
          hero_image_url: form.hero_image_url.trim() || null,
          hero_title: form.hero_title,
          hero_subtitle: form.hero_subtitle.trim() || null,
          primary_button_label: form.primary_button_label,
          secondary_button_label: form.secondary_button_label,
          whatsapp_number: form.whatsapp_number.trim() || null,
          products_heading: form.products_heading,
          orders_enabled: form.orders_enabled,
          cod_enabled: form.cod_enabled,
          upi_enabled: form.upi_enabled,
          upi_id: form.upi_id.trim() || null,
          payment_instructions: form.payment_instructions.trim() || null,
          min_order_paise: minOrderPaise,
          order_note: form.order_note.trim() || null,
          announcement_text: form.announcement_text.trim() || null,
          announcement_enabled: form.announcement_enabled,
          seo_title: form.seo_title.trim() || null,
          seo_description: form.seo_description.trim() || null,
          meta_pixel_id: form.meta_pixel_id.trim() || null,
          ga_measurement_id: form.ga_measurement_id.trim() || null,
          instagram_url: form.instagram_url.trim() || null,
          facebook_url: form.facebook_url.trim() || null,
          lead_capture_enabled: form.lead_capture_enabled,
        }),
      });
      const data = (await res.json()) as { error?: string; settings?: { slug: string } };
      if (!res.ok) {
        setErrorMsg(data.error || "Could not save store settings.");
        return;
      }
      if (data.settings?.slug) {
        setForm((prev) => ({
          ...prev,
          slug: data.settings!.slug,
          is_published: nextPublished,
        }));
      } else {
        setForm((prev) => ({ ...prev, is_published: nextPublished }));
      }
      showToast(nextPublished ? "Store published live!" : "Store settings saved.");
    } catch {
      setErrorMsg("Unable to save store settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveSettings();
  };

  const handleInlineFieldChange = (field: EditableStoreField, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const previewProducts = products
    .filter((p) => p.is_active && p.show_in_store)
    .sort((a, b) => a.store_sort - b.store_sort)
    .map((p) => {
      const { pricePaise, priceFormatted } = formatStorePriceInr(p.sale_price);
      return {
        id: p.id,
        name: p.name,
        unit: p.unit || "pcs",
        pricePaise,
        priceFormatted,
        imageUrl: p.image_url,
        imageUrls:
          Array.isArray(p.image_urls) && p.image_urls.length > 0
            ? p.image_urls
            : p.image_url
              ? [p.image_url]
              : [],
        description: p.shop_description,
        inStock: p.track_stock ? p.stock_qty > 0 : true,
      };
    });

  const handleWizardComplete = async ({
    store_name,
    slug,
    mode,
    templateId,
  }: {
    store_name: string;
    slug: string;
    mode: StoreBuilderMode;
    templateId: StoreTemplateId;
  }) => {
    const tplMeta = getStoreTemplateMeta(templateId);
    const heroTitle =
      form.hero_title && form.hero_title !== "Welcome"
        ? form.hero_title
        : tplMeta.defaultHeroTitle;
    const heroSubtitle = form.hero_subtitle.trim() || tplMeta.defaultHeroSubtitle;
    const primaryLabel =
      form.primary_button_label && form.primary_button_label !== "See products"
        ? form.primary_button_label
        : tplMeta.defaultPrimaryBtn;
    const secondaryLabel =
      form.secondary_button_label && form.secondary_button_label !== "Chat on WhatsApp"
        ? form.secondary_button_label
        : tplMeta.defaultSecondaryBtn;
    const productsHeading =
      form.products_heading && form.products_heading !== "Our products"
        ? form.products_heading
        : tplMeta.defaultProductsHeading;
    const announcementText = form.announcement_text.trim() || tplMeta.defaultAnnouncement;
    const res = await fetch("/api/store/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        store_name,
        slug,
        is_published: form.is_published,
        hero_image_url: form.hero_image_url.trim() || null,
        hero_title: heroTitle,
        hero_subtitle: heroSubtitle,
        primary_button_label: primaryLabel,
        secondary_button_label: secondaryLabel,
        whatsapp_number: form.whatsapp_number.trim() || null,
        products_heading: productsHeading,
        orders_enabled: form.orders_enabled,
        cod_enabled: form.cod_enabled,
        upi_enabled: form.upi_enabled,
        upi_id: form.upi_id.trim() || null,
        payment_instructions: form.payment_instructions.trim() || null,
        min_order_paise: 0,
        order_note: form.order_note.trim() || null,
        announcement_text: announcementText,
        announcement_enabled: true,
        seo_title: form.seo_title.trim() || null,
        seo_description: form.seo_description.trim() || null,
        meta_pixel_id: form.meta_pixel_id.trim() || null,
        ga_measurement_id: form.ga_measurement_id.trim() || null,
        instagram_url: form.instagram_url.trim() || null,
        facebook_url: form.facebook_url.trim() || null,
        lead_capture_enabled: form.lead_capture_enabled,
      }),
    });
    const data = (await res.json()) as { error?: string; settings?: { slug: string } };
    if (!res.ok) {
      throw new Error(data.error || "Could not create storefront.");
    }
    const finalSlug = data.settings?.slug || slug;
    setForm((prev) => ({
      ...prev,
      store_name,
      slug: finalSlug,
      hero_title: heroTitle,
      hero_subtitle: heroSubtitle,
      primary_button_label: primaryLabel,
      secondary_button_label: secondaryLabel,
      products_heading: productsHeading,
      announcement_text: announcementText,
      announcement_enabled: true,
    }));
    setTemplateStyle(templateId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`gluuu_store_tpl_${finalSlug}`, templateId);
    }
    setBuilderMode(mode);
    setShowAdvancedForm(false);
    setShowWizard(false);
    showToast(
      mode === "prebuilt"
        ? "Template ready! Click any text or photo inside the page to edit it."
        : "Custom component mode ready! Toggle your storefront blocks below."
    );
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center gap-2 text-xs text-[var(--text-muted)]">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Loading store design...</span>
      </div>
    );
  }

  if (showWizard) {
    return (
      <StoreSetupWizard
        initialStoreName={form.store_name}
        initialSlug={form.slug}
        initialTemplate={templateStyle}
        canEdit={canEdit}
        onComplete={handleWizardComplete}
        onSkipToAdvanced={form.slug.trim() ? () => setShowWizard(false) : undefined}
      />
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] mb-1">
            <Link href="/store" className="hover:text-[#6B5B7B]">
              Store
            </Link>
            <span>/</span>
            <span>Design</span>
          </div>
          <h1 className="text-lg font-semibold text-[var(--text-main)]">Store Design</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/store/products"
            className="px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-main)] hover:border-[#6B5B7B]"
          >
            Manage products
          </Link>
          {form.slug.trim() ? (
            <a
              href={`/${form.slug.trim()}`}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <span>Open store</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          ) : null}
          {canEdit ? (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveSettings(false)}
                className="px-3.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] hover:border-[#6B5B7B] bg-[var(--bg-surface)] text-[var(--text-main)] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Draft</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveSettings(true)}
                className="px-4 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                <span>{form.is_published ? "Publish Changes" : "Publish Store"}</span>
              </button>
            </>
          ) : null}
        </div>
      </div>

      {builderMode === "custom" ? (
        <div className="px-4 py-3 rounded-[2px] border border-[#6B5B7B]/40 bg-[#F4F0F7] dark:bg-[#2C2535] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <span className="font-semibold text-[#6B5B7B] dark:text-[#F2C14E]">
              Custom Component Builder Active
            </span>
            <p className="text-[var(--text-muted)] mt-0.5">
              Quickly toggle which blocks appear on your storefront, then fine-tune each section below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[#6B5B7B]/30 bg-[var(--bg-surface)] cursor-pointer">
              <input
                type="checkbox"
                checked={form.announcement_enabled}
                onChange={(e) => setForm((p) => ({ ...p, announcement_enabled: e.target.checked }))}
              />
              <span>Announcement Bar</span>
            </label>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[#6B5B7B]/30 bg-[var(--bg-surface)] cursor-pointer">
              <input
                type="checkbox"
                checked={form.orders_enabled}
                onChange={(e) => setForm((p) => ({ ...p, orders_enabled: e.target.checked }))}
              />
              <span>Cart &amp; Orders</span>
            </label>
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] border border-[#6B5B7B]/30 bg-[var(--bg-surface)] cursor-pointer">
              <input
                type="checkbox"
                checked={form.lead_capture_enabled}
                onChange={(e) => setForm((p) => ({ ...p, lead_capture_enabled: e.target.checked }))}
              />
              <span>Callback Lead Form</span>
            </label>
          </div>
        </div>
      ) : null}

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

      <div className={showAdvancedForm ? "grid grid-cols-1 xl:grid-cols-12 gap-6 items-start" : ""}>
        {/* Form (only when Advanced Settings is toggled open) */}
        {showAdvancedForm ? (
        <form
          onSubmit={handleSave}
          className="xl:col-span-5 border border-[var(--border-subtle)] bg-[var(--bg-surface)] rounded-[2px] p-5 space-y-4"
        >
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">Store name</label>
            <input
              type="text"
              required
              disabled={!canEdit}
              value={form.store_name}
              onChange={(e) => setForm((p) => ({ ...p, store_name: e.target.value }))}
              placeholder="e.g. Sharma Hardware"
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">
              Page name (slug)
            </label>
            <input
              type="text"
              required
              disabled={!canEdit}
              value={form.slug}
              onChange={(e) =>
                setForm((p) => ({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }))
              }
              placeholder="sharma-hardware"
              className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
            />
            <p className="text-[11px] text-[var(--text-muted)] font-mono break-all">
              {origin}/{form.slug || "your-store"} • https://{form.slug || "your-store"}.gluuu.com
            </p>
            {form.slug.trim() && slugStatus && !slugStatus.checking ? (
              <p
                className={`text-[11px] ${
                  slugStatus.valid && slugStatus.available ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {slugStatus.valid && slugStatus.available
                  ? "Page name is available."
                  : slugStatus.error || "Page name is unavailable."}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">Hero image</label>
            <div className="flex items-center gap-2">
              <label
                className={`px-3 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-xs font-medium inline-flex items-center gap-1.5 ${
                  canEdit
                    ? "cursor-pointer hover:border-[#6B5B7B] text-[var(--text-main)]"
                    : "opacity-50 pointer-events-none"
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{uploading ? `Uploading ${uploadProgress}%...` : "Upload JPG/PNG/WebP"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={!canEdit || uploading}
                  onChange={handleHeroUpload}
                />
              </label>
              {form.hero_image_url && canEdit ? (
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, hero_image_url: "" }))}
                  className="px-2.5 py-1.5 rounded-[2px] border border-[var(--border-subtle)] text-rose-600 text-xs inline-flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear</span>
                </button>
              ) : null}
            </div>
            {uploading && (
              <div className="w-full h-1.5 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] overflow-hidden">
                <div
                  className="h-full bg-[#6B5B7B] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}
            {form.hero_image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.hero_image_url}
                alt="Hero preview"
                className="w-full h-28 object-cover rounded-[2px] border border-[var(--border-subtle)]"
              />
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">Hero title</label>
            <input
              type="text"
              required
              disabled={!canEdit}
              value={form.hero_title}
              onChange={(e) => setForm((p) => ({ ...p, hero_title: e.target.value }))}
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--text-main)]">Hero subtitle</label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={form.hero_subtitle}
              onChange={(e) => setForm((p) => ({ ...p, hero_subtitle: e.target.value }))}
              className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Primary button
              </label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={form.primary_button_label}
                onChange={(e) => setForm((p) => ({ ...p, primary_button_label: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                WhatsApp button
              </label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={form.secondary_button_label}
                onChange={(e) => setForm((p) => ({ ...p, secondary_button_label: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                WhatsApp number (digits)
              </label>
              <input
                type="text"
                disabled={!canEdit}
                value={form.whatsapp_number}
                onChange={(e) => setForm((p) => ({ ...p, whatsapp_number: e.target.value }))}
                placeholder="919876543210"
                className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-main)]">
                Products heading
              </label>
              <input
                type="text"
                required
                disabled={!canEdit}
                value={form.products_heading}
                onChange={(e) => setForm((p) => ({ ...p, products_heading: e.target.value }))}
                className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
              />
            </div>
          </div>

          {/* Published 2px rectangular toggle */}
          <div className="flex items-center justify-between pt-2 border-t border-[var(--border-subtle)]">
            <div>
              <p className="text-xs font-medium text-[var(--text-main)]">Published</p>
              <p className="text-[11px] text-[var(--text-muted)]">
                Make this store visible to the public.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={form.is_published}
              disabled={!canEdit}
              onClick={() => setForm((p) => ({ ...p, is_published: !p.is_published }))}
              className={`w-10 h-5 rounded-[2px] p-0.5 transition-colors cursor-pointer disabled:opacity-50 ${
                form.is_published ? "bg-[#F2C14E]" : "bg-[var(--border-subtle)]"
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-[2px] bg-[#28282E] transition-transform ${
                  form.is_published ? "translate-x-5" : "translate-x-0"
                }`}
              />
            </button>
          </div>

          {/* Online Ordering Settings */}
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-[var(--text-main)]">Accept online orders</p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Show cart and checkout on your public store.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={form.orders_enabled}
                disabled={!canEdit}
                onClick={() => setForm((p) => ({ ...p, orders_enabled: !p.orders_enabled }))}
                className={`w-10 h-5 rounded-[2px] p-0.5 transition-colors cursor-pointer disabled:opacity-50 ${
                  form.orders_enabled ? "bg-[#F2C14E]" : "bg-[var(--border-subtle)]"
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-[2px] bg-[#28282E] transition-transform ${
                    form.orders_enabled ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>

            {form.orders_enabled ? (
              <div className="p-3 rounded-[2px] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] space-y-3">
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={form.cod_enabled}
                      onChange={(e) => setForm((p) => ({ ...p, cod_enabled: e.target.checked }))}
                      className="rounded-[2px]"
                    />
                    <span>Cash on Delivery (COD)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={!canEdit}
                      checked={form.upi_enabled}
                      onChange={(e) => setForm((p) => ({ ...p, upi_enabled: e.target.checked }))}
                      className="rounded-[2px]"
                    />
                    <span>UPI Transfer</span>
                  </label>
                </div>

                {form.upi_enabled ? (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-main)]">
                      UPI ID *
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={form.upi_id}
                      onChange={(e) => setForm((p) => ({ ...p, upi_id: e.target.value }))}
                      placeholder="shop@upi"
                      className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                ) : null}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-main)]">
                      Minimum order (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      disabled={!canEdit}
                      value={form.min_order_rupees}
                      onChange={(e) => setForm((p) => ({ ...p, min_order_rupees: e.target.value }))}
                      className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-[var(--text-main)]">
                      Payment instructions
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={form.payment_instructions}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, payment_instructions: e.target.value }))
                      }
                      placeholder="Share screenshot on WhatsApp after paying"
                      className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-[var(--text-main)]">
                    Message shown after ordering
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={form.order_note}
                    onChange={(e) => setForm((p) => ({ ...p, order_note: e.target.value }))}
                    placeholder="Thank you! We deliver within 24 hours."
                    className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                  />
                </div>
              </div>
            ) : null}
          </div>

          {/* Marketing, SEO & Tracking (Tier 1) */}
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-3">
            <div className="text-xs font-semibold text-[var(--text-main)]">
              Marketing, SEO &amp; Lead Capture
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={form.announcement_enabled}
                onChange={(e) =>
                  setForm((p) => ({ ...p, announcement_enabled: e.target.checked }))
                }
                className="rounded-[2px]"
              />
              <span>Show top promo announcement bar</span>
            </label>
            {form.announcement_enabled ? (
              <input
                type="text"
                disabled={!canEdit}
                value={form.announcement_text}
                onChange={(e) => setForm((p) => ({ ...p, announcement_text: e.target.value }))}
                placeholder="Festive Offer: Free delivery on orders above ₹499!"
                className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
              />
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] text-[var(--text-muted)]">SEO Page Title</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.seo_title}
                  onChange={(e) => setForm((p) => ({ ...p, seo_title: e.target.value }))}
                  placeholder="Best Bakery in Kochi"
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] text-[var(--text-muted)]">SEO Description</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.seo_description}
                  onChange={(e) => setForm((p) => ({ ...p, seo_description: e.target.value }))}
                  placeholder="Order fresh cakes & snacks online"
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] text-[var(--text-muted)]">Meta Pixel ID</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.meta_pixel_id}
                  onChange={(e) => setForm((p) => ({ ...p, meta_pixel_id: e.target.value }))}
                  placeholder="123456789012345"
                  className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] text-[var(--text-muted)]">Google Analytics (GA4) ID</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.ga_measurement_id}
                  onChange={(e) => setForm((p) => ({ ...p, ga_measurement_id: e.target.value }))}
                  placeholder="G-XXXXXXXXXX"
                  className="w-full px-3 py-2 text-xs font-mono rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] text-[var(--text-muted)]">Instagram URL</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.instagram_url}
                  onChange={(e) => setForm((p) => ({ ...p, instagram_url: e.target.value }))}
                  placeholder="https://instagram.com/yourshop"
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] text-[var(--text-muted)]">Facebook URL</label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.facebook_url}
                  onChange={(e) => setForm((p) => ({ ...p, facebook_url: e.target.value }))}
                  placeholder="https://facebook.com/yourshop"
                  className="w-full px-3 py-2 text-xs rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-main)] outline-none focus:border-[#6B5B7B]"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[var(--text-main)] cursor-pointer">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={form.lead_capture_enabled}
                onChange={(e) =>
                  setForm((p) => ({ ...p, lead_capture_enabled: e.target.checked }))
                }
                className="rounded-[2px]"
              />
              <span>Enable &ldquo;Request Callback / Get Offers&rdquo; lead form on store</span>
            </label>
          </div>

          {canEdit ? (
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] font-medium text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? "Saving..." : "Save store settings"}</span>
            </button>
          ) : null}
        </form>
        ) : null}

        {/* Live In-Template Visual Editor */}
        <div
          className={
            isFullscreen
              ? "fixed inset-0 z-50 bg-[var(--bg-surface)] flex flex-col"
              : `${
                  showAdvancedForm ? "xl:col-span-7" : "w-full"
                } border border-[var(--border-subtle)] rounded-[2px] overflow-hidden bg-[var(--bg-surface)]`
          }
        >
          <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
            <span className="font-medium">
              Click any text or photo below to edit directly
            </span>
            <div className="flex items-center gap-2.5">
              <span className="font-mono">/{form.slug || "your-store"}</span>
              {isFullscreen && canEdit ? (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveSettings(false)}
                    className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[var(--text-main)] text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3 h-3" />
                    <span>Save Draft</span>
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void saveSettings(true)}
                    className="px-3 py-1 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                    <span>{form.is_published ? "Publish Changes" : "Publish Store"}</span>
                  </button>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => setIsFullscreen((f) => !f)}
                className="px-2.5 py-1 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[#6B5B7B] text-[11px] font-medium text-[var(--text-main)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                {isFullscreen ? (
                  <>
                    <Minimize2 className="w-3 h-3" />
                    <span>Exit Full Screen</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3 h-3" />
                    <span>Full Screen</span>
                    <span className="text-[10px] text-[var(--text-muted)] font-normal hidden sm:inline">
                      · Edit in full screen is better
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
          <div
            className={
              isFullscreen
                ? "flex-1 overflow-y-auto"
                : showAdvancedForm
                  ? "max-h-[760px] overflow-y-auto"
                  : ""
            }
          >
            <ClassicStoreTemplate
              isPreview
              editable={canEdit}
              templateStyle={templateStyle}
              announcementEnabled={form.announcement_enabled}
              announcementText={form.announcement_text}
              onFieldChange={handleInlineFieldChange}
              onHeroUpload={(file) => void uploadHeroFile(file)}
              uploadingHero={uploading}
              storeName={form.store_name || "Your Store"}
              heroImageUrl={form.hero_image_url || null}
              heroTitle={form.hero_title || "Welcome"}
              heroSubtitle={form.hero_subtitle || null}
              primaryButtonLabel={form.primary_button_label || "See products"}
              secondaryButtonLabel={form.secondary_button_label || "Chat on WhatsApp"}
              whatsappNumber={form.whatsapp_number || null}
              productsHeading={form.products_heading || "Our products"}
              products={previewProducts}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
