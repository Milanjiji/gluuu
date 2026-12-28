"use client";

import React, { useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Minus,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";
import {
  buildStoreWhatsAppUrl,
  type PublicStoreProduct,
  type PublicStoreVariant,
} from "@/lib/store/store-math";
import { PublicStoreInteractive } from "@/components/store/public-store-cart";
import { ProductImageGallery } from "@/components/store/product-image-gallery";
import {
  getStoreTemplateMeta,
  type StoreTemplateId,
} from "@/lib/store/store-templates";

export type EditableStoreField =
  | "store_name"
  | "announcement_text"
  | "hero_title"
  | "hero_subtitle"
  | "primary_button_label"
  | "secondary_button_label"
  | "products_heading";

export interface ClassicStoreTemplateProps {
  slug?: string;
  storeName: string;
  heroImageUrl: string | null;
  heroTitle: string;
  heroSubtitle: string | null;
  primaryButtonLabel: string;
  secondaryButtonLabel: string;
  whatsappNumber: string | null;
  productsHeading: string;
  products: PublicStoreProduct[];
  isPreview?: boolean;
  ordersEnabled?: boolean;
  codEnabled?: boolean;
  upiEnabled?: boolean;
  minOrderPaise?: number;
  templateStyle?: StoreTemplateId;
  announcementText?: string | null;
  announcementEnabled?: boolean;
  editable?: boolean;
  onFieldChange?: (field: EditableStoreField, value: string) => void;
  onHeroUpload?: (file: File) => void;
  uploadingHero?: boolean;
}

const SAMPLE_PREVIEW_PRODUCTS: PublicStoreProduct[] = [
  {
    id: "sample-1",
    name: "Signature Bestseller Pack",
    unit: "pack",
    pricePaise: 49900,
    priceFormatted: "₹499",
    imageUrl: null,
    imageUrls: [],
    description: "Top customer favorite with fast dispatch and quality guarantee.",
    inStock: true,
  },
  {
    id: "sample-2",
    name: "Artisan Classic Collection",
    unit: "pcs",
    pricePaise: 89900,
    priceFormatted: "₹899",
    imageUrl: null,
    imageUrls: [],
    description: "Carefully curated everyday essential ready to order online.",
    inStock: true,
  },
  {
    id: "sample-3",
    name: "Festive Gift Combo",
    unit: "box",
    pricePaise: 129900,
    priceFormatted: "₹1,299",
    imageUrl: null,
    imageUrls: [],
    description: "Special value bundle available for direct WhatsApp or cart order.",
    inStock: true,
  },
];

function InlineEditText({
  value,
  placeholder,
  editable,
  multiline = false,
  className = "",
  onChange,
}: {
  value: string;
  placeholder: string;
  editable?: boolean;
  multiline?: boolean;
  className?: string;
  onChange?: (val: string) => void;
}) {
  if (!editable || !onChange) {
    return <span className={className}>{value || placeholder}</span>;
  }
  if (multiline) {
    return (
      <span className="relative inline-flex items-start group w-full">
        <textarea
          rows={2}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`w-full bg-transparent resize-none border border-dashed border-transparent hover:border-[#F2C14E] focus:border-[#F2C14E] focus:bg-black/15 rounded-[2px] px-1.5 py-0.5 outline-none transition-colors ${className}`}
        />
        <Pencil className="w-3 h-3 opacity-0 group-hover:opacity-80 text-[#F2C14E] shrink-0 mt-1.5 ml-1 pointer-events-none" />
      </span>
    );
  }
  return (
    <span className="relative inline-flex items-center group max-w-full">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        style={{ width: `${Math.max((value || placeholder).length + 2, 10)}ch`, maxWidth: "100%" }}
        className={`bg-transparent border border-dashed border-transparent hover:border-[#F2C14E] focus:border-[#F2C14E] focus:bg-black/15 rounded-[2px] px-1.5 py-0.5 outline-none transition-colors ${className}`}
      />
      <Pencil className="w-3 h-3 opacity-0 group-hover:opacity-80 text-[#F2C14E] shrink-0 ml-1 pointer-events-none" />
    </span>
  );
}

function StoreProductCard({
  p,
  interactiveOrders,
  cartHelpers,
}: {
  p: PublicStoreProduct;
  interactiveOrders: boolean;
  cartHelpers?: {
    getQty: (itemId: string) => number;
    addItem: (p: PublicStoreProduct) => void;
    updateQty: (itemId: string, nextQty: number) => void;
  };
}) {
  const variants = p.variants && p.variants.length > 0 ? p.variants : null;
  const optionNames =
    p.optionNames && p.optionNames.length > 0
      ? p.optionNames
      : variants
        ? Array.from(new Set(variants.flatMap((v) => Object.keys(v.options))))
        : [];

  const [selectedOpts, setSelectedOpts] = useState<Record<string, string>>(() => {
    if (!variants) return {};
    const first = variants.find((v) => v.inStock) ?? variants[0];
    return first ? { ...first.options } : {};
  });

  const activeVariant: PublicStoreVariant | null = variants
    ? variants.find((v) =>
        optionNames.every((opt) => (v.options[opt] ?? "") === (selectedOpts[opt] ?? ""))
      ) ?? variants[0] ?? null
    : null;

  const displayPrice = activeVariant ? activeVariant.priceFormatted : p.priceFormatted;
  const displayInStock = activeVariant ? activeVariant.inStock : p.inStock;
  const cartProduct: PublicStoreProduct = activeVariant
    ? {
        ...p,
        id: activeVariant.id,
        name: activeVariant.name,
        pricePaise: activeVariant.pricePaise,
        priceFormatted: activeVariant.priceFormatted,
        inStock: activeVariant.inStock,
      }
    : p;

  return (
    <article className="border border-[#E3E0E8] bg-white rounded-[2px] overflow-hidden flex flex-col">
      <ProductImageGallery
        name={p.name}
        imageUrl={p.imageUrl}
        imageUrls={p.imageUrls}
        inStock={displayInStock}
        priceFormatted={displayPrice}
        description={p.description}
      />
      <div className="p-4 flex-1 flex flex-col justify-between gap-2">
        <div className="space-y-1.5">
          <h3 className="text-sm font-semibold text-[#28282E]">{p.name}</h3>
          {p.description ? (
            <p className="text-xs text-[#555562] leading-relaxed line-clamp-3">
              {p.description}
            </p>
          ) : null}

          {variants && optionNames.length > 0 && (
            <div className="pt-1 space-y-1.5">
              {optionNames.map((optName) => {
                const values = Array.from(
                  new Set(variants.map((v) => v.options[optName]).filter(Boolean))
                );
                return (
                  <div key={optName} className="space-y-1">
                    <span className="block text-[10px] font-mono uppercase tracking-wider text-[#6C6877]">
                      {optName}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {values.map((val) => {
                        const isSelected = selectedOpts[optName] === val;
                        return (
                          <button
                            key={val}
                            type="button"
                            onClick={() =>
                              setSelectedOpts((prev) => ({ ...prev, [optName]: val }))
                            }
                            className={`px-2 py-0.5 text-[11px] rounded-[2px] border cursor-pointer transition-colors ${
                              isSelected
                                ? "bg-[#6B5B7B] border-[#6B5B7B] text-white font-medium"
                                : "bg-white border-[#E3E0E8] text-[#28282E] hover:border-[#6B5B7B]"
                            }`}
                          >
                            {val}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <p className="text-sm font-semibold text-[#6B5B7B] font-mono">
            {displayPrice}
          </p>
          {interactiveOrders && cartHelpers ? (
            !displayInStock ? (
              <span className="text-[11px] font-medium text-[#8E7D9F]">
                Unavailable
              </span>
            ) : cartHelpers.getQty(cartProduct.id) > 0 ? (
              <div className="inline-flex items-center border border-[#6B5B7B] rounded-[2px] bg-[#F4F0F7]">
                <button
                  type="button"
                  onClick={() =>
                    cartHelpers.updateQty(
                      cartProduct.id,
                      cartHelpers.getQty(cartProduct.id) - 1
                    )
                  }
                  className="px-2 py-1 text-[#28282E] hover:bg-[#6B5B7B]/10 cursor-pointer"
                  aria-label={`Remove one ${cartProduct.name}`}
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="px-2 text-xs font-mono font-semibold text-[#28282E]">
                  {cartHelpers.getQty(cartProduct.id)}
                </span>
                <button
                  type="button"
                  onClick={() => cartHelpers.addItem(cartProduct)}
                  className="px-2 py-1 text-[#28282E] hover:bg-[#6B5B7B]/10 cursor-pointer"
                  aria-label={`Add one ${cartProduct.name}`}
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => cartHelpers.addItem(cartProduct)}
                className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-medium cursor-pointer transition-colors"
              >
                Add to cart
              </button>
            )
          ) : null}
        </div>
      </div>
    </article>
  );
}

export function ClassicStoreTemplate({
  slug = "",
  storeName,
  heroImageUrl,
  heroTitle,
  heroSubtitle,
  primaryButtonLabel,
  secondaryButtonLabel,
  whatsappNumber,
  productsHeading,
  products,
  isPreview = false,
  ordersEnabled = false,
  codEnabled = true,
  upiEnabled = false,
  minOrderPaise = 0,
  templateStyle = "editorial",
  announcementText = "",
  announcementEnabled = false,
  editable = false,
  onFieldChange,
  onHeroUpload,
  uploadingHero = false,
}: ClassicStoreTemplateProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const waUrl = buildStoreWhatsAppUrl(whatsappNumber, storeName);
  const interactiveOrders = Boolean(ordersEnabled && !isPreview && slug);
  const theme = getStoreTemplateMeta(templateStyle);
  const displayProducts =
    products.length > 0 ? products : isPreview ? SAMPLE_PREVIEW_PRODUCTS : [];
  const showingSamples = products.length === 0 && isPreview;

  const renderHeroPhotoBox = () => (
    <div className="relative w-full h-64 sm:h-80 rounded-[2px] border border-[#E3E0E8]/30 bg-[#19181D]/10 overflow-hidden flex items-center justify-center group">
      {heroImageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={heroImageUrl}
          alt={storeName}
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-center p-6 bg-gradient-to-br from-[#6B5B7B]/15 via-transparent to-[#F2C14E]/15">
          <Sparkles className="w-7 h-7 text-[#6B5B7B] opacity-75" />
          <span className="text-xs font-medium opacity-75">
            {editable ? "Click to add your store banner photo" : storeName}
          </span>
        </div>
      )}

      {editable && onHeroUpload ? (
        <>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) onHeroUpload(file);
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploadingHero}
            className="absolute bottom-3 right-3 px-3 py-1.5 rounded-[2px] bg-[#28282E]/90 hover:bg-[#28282E] text-white text-xs font-medium inline-flex items-center gap-1.5 shadow cursor-pointer"
          >
            {uploadingHero ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Camera className="w-3.5 h-3.5 text-[#F2C14E]" />
            )}
            <span>{heroImageUrl ? "Change photo" : "Upload photo"}</span>
          </button>
        </>
      ) : null}
    </div>
  );

  const renderPage = (cartHelpers?: {
    getQty: (itemId: string) => number;
    addItem: (p: PublicStoreProduct) => void;
    updateQty: (itemId: string, nextQty: number) => void;
  }) => (
    <div className={`min-h-screen flex flex-col ${theme.pageBg} text-[#28282E]`}>
      {/* Optional Top Announcement */}
      {(announcementEnabled || (editable && announcementText)) ? (
        <div className="bg-[#28282E] text-[#F2C14E] px-4 py-2 text-center text-xs font-medium">
          <InlineEditText
            value={announcementText || ""}
            placeholder="Special offer or free delivery announcement..."
            editable={editable}
            onChange={(v) => onFieldChange?.("announcement_text", v)}
            className="text-center text-[#F2C14E]"
          />
        </div>
      ) : null}

      {/* Top Store Header */}
      <header className={`border-b border-[#E3E0E8] ${theme.headerBg} ${theme.headerText}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="font-semibold tracking-tight text-sm sm:text-base flex items-center gap-2">
            <span className="w-2 h-2 rounded-[2px] bg-[#F2C14E] shrink-0" />
            <InlineEditText
              value={storeName}
              placeholder="Your Store Name"
              editable={editable}
              onChange={(v) => onFieldChange?.("store_name", v)}
            />
          </div>
          <nav className="flex items-center gap-4 text-xs font-medium">
            <a
              href={isPreview ? "#preview-products" : "#products"}
              className="opacity-80 hover:opacity-100 transition-opacity"
            >
              Products
            </a>
            {waUrl ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white inline-flex items-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            ) : null}
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      {theme.layoutVariant === "split" ? (
        <section className={`w-full border-b border-[#E3E0E8] ${theme.heroBg} ${theme.heroText}`}>
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-7 space-y-4">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-[#F2C14E]/20 text-[#F2C14E] border border-[#F2C14E]/40 text-[11px] font-medium">
                <Sparkles className="w-3 h-3" />
                <span className={theme.heroText === "text-[#28282E]" ? "text-[#28282E]" : "text-[#F2C14E]"}>
                  {theme.name}
                </span>
              </span>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
                <InlineEditText
                  value={heroTitle}
                  placeholder="Welcome to our store"
                  editable={editable}
                  onChange={(v) => onFieldChange?.("hero_title", v)}
                />
              </h1>
              <p className={`text-sm sm:text-base max-w-xl leading-relaxed ${theme.heroSubtext}`}>
                <InlineEditText
                  value={heroSubtitle || ""}
                  placeholder="Write a short welcoming line about your products or delivery..."
                  editable={editable}
                  multiline
                  onChange={(v) => onFieldChange?.("hero_subtitle", v)}
                />
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a
                  href={isPreview ? "#preview-products" : "#products"}
                  onClick={(e) => {
                    if (editable) e.preventDefault();
                  }}
                  className={`px-5 py-2.5 rounded-[2px] ${theme.accentBg} ${theme.accentText} text-xs sm:text-sm font-semibold transition-colors`}
                >
                  <InlineEditText
                    value={primaryButtonLabel}
                    placeholder="See products"
                    editable={editable}
                    onChange={(v) => onFieldChange?.("primary_button_label", v)}
                  />
                </a>
                {(waUrl || editable) ? (
                  <a
                    href={waUrl || "#"}
                    target={waUrl ? "_blank" : undefined}
                    rel={waUrl ? "noopener noreferrer" : undefined}
                    onClick={(e) => {
                      if (editable || !waUrl) e.preventDefault();
                    }}
                    className={`px-5 py-2.5 rounded-[2px] ${theme.secondaryBtnBg} ${theme.secondaryBtnText} text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors`}
                  >
                    <MessageCircle className="w-4 h-4" />
                    <InlineEditText
                      value={secondaryButtonLabel}
                      placeholder="Chat on WhatsApp"
                      editable={editable}
                      onChange={(v) => onFieldChange?.("secondary_button_label", v)}
                    />
                  </a>
                ) : null}
              </div>
            </div>
            <div className="md:col-span-5">{renderHeroPhotoBox()}</div>
          </div>
        </section>
      ) : (
        <section className={`relative w-full min-h-[340px] sm:min-h-[400px] flex items-center justify-center overflow-hidden ${theme.heroBg} ${theme.heroText}`}>
          {heroImageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={heroImageUrl}
              alt={storeName}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : null}
          <div className="absolute inset-0 bg-[#19181D]/65" />
          {editable && onHeroUpload ? (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) onHeroUpload(file);
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingHero}
                className="absolute top-4 right-4 z-20 px-3 py-1.5 rounded-[2px] bg-[#28282E]/90 hover:bg-[#28282E] text-white text-xs font-medium inline-flex items-center gap-1.5 border border-white/20 cursor-pointer"
              >
                {uploadingHero ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5 text-[#F2C14E]" />
                )}
                <span>{heroImageUrl ? "Change banner photo" : "Upload banner photo"}</span>
              </button>
            </>
          ) : null}
          <div className="relative z-10 max-w-2xl mx-auto px-4 py-14 text-center space-y-5">
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
              <InlineEditText
                value={heroTitle}
                placeholder="Welcome to our store"
                editable={editable}
                onChange={(v) => onFieldChange?.("hero_title", v)}
                className="text-center"
              />
            </h1>
            <p className="text-sm sm:text-base text-white/85 max-w-xl mx-auto leading-relaxed">
              <InlineEditText
                value={heroSubtitle || ""}
                placeholder="Write a short welcoming line..."
                editable={editable}
                multiline
                onChange={(v) => onFieldChange?.("hero_subtitle", v)}
                className="text-center"
              />
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <a
                href={isPreview ? "#preview-products" : "#products"}
                onClick={(e) => {
                  if (editable) e.preventDefault();
                }}
                className={`px-5 py-2.5 rounded-[2px] ${theme.accentBg} ${theme.accentText} text-xs sm:text-sm font-semibold transition-colors`}
              >
                <InlineEditText
                  value={primaryButtonLabel}
                  placeholder="See products"
                  editable={editable}
                  onChange={(v) => onFieldChange?.("primary_button_label", v)}
                />
              </a>
              {(waUrl || editable) ? (
                <a
                  href={waUrl || "#"}
                  target={waUrl ? "_blank" : undefined}
                  rel={waUrl ? "noopener noreferrer" : undefined}
                  onClick={(e) => {
                    if (editable || !waUrl) e.preventDefault();
                  }}
                  className={`px-5 py-2.5 rounded-[2px] ${theme.secondaryBtnBg} ${theme.secondaryBtnText} text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors`}
                >
                  <MessageCircle className="w-4 h-4" />
                  <InlineEditText
                    value={secondaryButtonLabel}
                    placeholder="Chat on WhatsApp"
                    editable={editable}
                    onChange={(v) => onFieldChange?.("secondary_button_label", v)}
                  />
                </a>
              ) : null}
            </div>
          </div>
        </section>
      )}

      {/* Trust Highlights Strip */}
      <section className={`border-b border-[#E3E0E8] ${theme.trustBg}`}>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-[#28282E]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#6B5B7B] shrink-0" />
            <span>Verified Quality Products</span>
          </div>
          <div className="flex items-center gap-2">
            <Truck className="w-4 h-4 text-[#6B5B7B] shrink-0" />
            <span>Fast Local Pickup &amp; Delivery</span>
          </div>
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#6B5B7B] shrink-0" />
            <span>Direct WhatsApp &amp; Easy Ordering</span>
          </div>
        </div>
      </section>

      {/* Products */}
      <section
        id={isPreview ? "preview-products" : "products"}
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6 scroll-mt-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3E0E8] pb-3">
          <h2 className={`text-lg sm:text-xl font-semibold ${theme.headingText}`}>
            <InlineEditText
              value={productsHeading}
              placeholder="Our products"
              editable={editable}
              onChange={(v) => onFieldChange?.("products_heading", v)}
            />
          </h2>
          <div className="flex items-center gap-2">
            {showingSamples ? (
              <span className="text-[11px] px-2 py-0.5 rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E] text-[#28282E]">
                Sample preview — add products in Manage Products
              </span>
            ) : null}
            <span className={`text-xs font-mono ${theme.mutedText}`}>
              {displayProducts.length} {displayProducts.length === 1 ? "item" : "items"}
            </span>
          </div>
        </div>

        {displayProducts.length === 0 ? (
          <div className="p-8 border border-[#E3E0E8] bg-white rounded-[2px] text-center text-xs text-[#6B5B7B]">
            No products are listed yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {displayProducts.map((p) => (
              <StoreProductCard
                key={p.id}
                p={p}
                interactiveOrders={interactiveOrders}
                cartHelpers={cartHelpers}
              />
            ))}
          </div>
        )}
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E3E0E8] bg-white py-5 px-4 text-center text-xs text-[#6B5B7B]">
        {storeName} • Powered by Gluuu
      </footer>
    </div>
  );

  if (!interactiveOrders) {
    return renderPage();
  }

  return (
    <PublicStoreInteractive
      slug={slug}
      storeName={storeName}
      ordersEnabled={ordersEnabled}
      codEnabled={codEnabled}
      upiEnabled={upiEnabled}
      minOrderPaise={minOrderPaise}
      products={products}
    >
      {(helpers) => renderPage(helpers)}
    </PublicStoreInteractive>
  );
}
