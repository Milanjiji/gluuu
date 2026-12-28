"use client";

import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  BadgePercent,
  CheckCircle2,
  Clock,
  CreditCard,
  Flame,
  Gift,
  MessageCircle,
  Minus,
  PackageCheck,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Star,
  Truck,
  Zap,
} from "lucide-react";
import type { PublicStoreProduct } from "@/lib/store/store-math";
import {
  HeroUploadTrigger,
  InlineEditText,
  SAMPLE_RICH_PRODUCTS,
  StudioProductArt,
  useProductVariantState,
  type SampleRichProduct,
  type TemplateRendererProps,
} from "@/components/store/templates/template-shared";

const CATEGORIES = [
  { id: "All", label: "All Items", icon: ShoppingBag },
  { id: "Bestsellers", label: "Bestsellers", icon: Flame },
  { id: "New Arrivals", label: "New In", icon: Sparkles },
  { id: "Combos", label: "Combos", icon: Gift },
  { id: "Essentials", label: "Essentials", icon: PackageCheck },
  { id: "Limited", label: "Offers", icon: BadgePercent },
];

function BazaarProductCard({
  p,
  index,
  interactiveOrders,
  cartHelpers,
  waUrl,
}: {
  p: PublicStoreProduct | SampleRichProduct;
  index: number;
  interactiveOrders: boolean;
  cartHelpers?: TemplateRendererProps["cartHelpers"];
  waUrl: string | null;
}) {
  const {
    variants,
    optionNames,
    selectedOpts,
    setSelectedOpts,
    displayPrice,
    displayInStock,
    cartProduct,
  } = useProductVariantState(p);

  const sample = p as SampleRichProduct;
  const realPhoto = (p.imageUrls && p.imageUrls[0]) || p.imageUrl || null;
  const fallbackPhoto =
    !realPhoto && index === 0
      ? "/store-templates/sample-plant.jpg"
      : !realPhoto && index === 2
        ? "/store-templates/sample-apothecary.jpg"
        : null;
  const photo = realPhoto || fallbackPhoto;

  return (
    <article className="bg-white border border-[#E3E0E8] hover:border-[#6B5B7B] rounded-[2px] overflow-hidden flex flex-col transition-colors">
      <div className="relative aspect-[4/3] w-full bg-[#F3F1F6] overflow-hidden">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt={p.name}
            className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <StudioProductArt
            tone={sample.artTone || "amber"}
            variant="bazaar"
            index={index}
          />
        )}

        <div className="absolute top-2 left-2 flex flex-wrap gap-1">
          {sample.tag && (
            <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide rounded-[2px] bg-[#F2C14E] text-[#28282E]">
              {sample.tag}
            </span>
          )}
        </div>
        <span
          className={`absolute bottom-2 left-2 px-1.5 py-0.5 text-[10px] font-medium rounded-[2px] ${
            displayInStock
              ? "bg-[#28282E]/85 text-emerald-300"
              : "bg-[#28282E] text-[#F2C14E]"
          }`}
        >
          {displayInStock ? "In Stock" : "Out of Stock"}
        </span>
      </div>

      <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[10px] text-[#6C6877]">
            <span className="font-mono uppercase">{sample.category || p.unit || "Store Item"}</span>
            {sample.rating && (
              <span className="inline-flex items-center gap-0.5 font-medium text-[#28282E]">
                <Star className="w-3 h-3 fill-[#F2C14E] text-[#DFAC37]" />
                {sample.rating}
                <span className="text-[#9B97A6]">({sample.reviews})</span>
              </span>
            )}
          </div>
          <h3 className="text-sm font-semibold text-[#28282E] leading-snug line-clamp-1">
            {p.name}
          </h3>
          {p.description && (
            <p className="text-[11px] text-[#6C6877] leading-relaxed line-clamp-2">
              {p.description}
            </p>
          )}

          {variants && optionNames.length > 0 && (
            <div className="pt-1 flex flex-wrap gap-1">
              {optionNames.map((optName) => {
                const values = Array.from(
                  new Set(variants.map((v) => v.options[optName]).filter(Boolean))
                );
                return values.map((val) => {
                  const selected = selectedOpts[optName] === val;
                  return (
                    <button
                      key={`${optName}-${val}`}
                      type="button"
                      onClick={() =>
                        setSelectedOpts((prev) => ({ ...prev, [optName]: val }))
                      }
                      className={`px-1.5 py-0.5 text-[10px] rounded-[2px] border cursor-pointer ${
                        selected
                          ? "bg-[#6B5B7B] border-[#6B5B7B] text-white font-medium"
                          : "border-[#E3E0E8] text-[#28282E] hover:border-[#6B5B7B]"
                      }`}
                    >
                      {val}
                    </button>
                  );
                });
              })}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-[#F0EFF2] flex items-center justify-between gap-2">
          <div>
            <p className="text-base font-bold font-mono text-[#28282E]">
              {displayPrice}
            </p>
            {p.unit && (
              <p className="text-[10px] text-[#6C6877]">per {p.unit}</p>
            )}
          </div>

          {interactiveOrders && cartHelpers ? (
            !displayInStock ? (
              <span className="text-[10px] font-medium text-[#8E7D9F]">Unavailable</span>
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
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => cartHelpers.addItem(cartProduct)}
                className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-semibold cursor-pointer"
              >
                + Add
              </button>
            )
          ) : waUrl ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 rounded-[2px] bg-[#28282E] hover:bg-[#6B5B7B] text-white text-[11px] font-semibold transition-colors"
            >
              Order Now
            </a>
          ) : (
            <span className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-[11px] font-semibold">
              + Add
            </span>
          )}
        </div>
      </div>
    </article>
  );
}

/**
 * Template 2: Market Bazaar
 * High-energy modern D2C commerce platform with live search, category bar, bento hero,
 * 4-col dense catalog, weekly bundle spotlight, 3-step flow, stats & reviews.
 */
export function BazaarTemplate(props: TemplateRendererProps) {
  const {
    storeName,
    heroImageUrl,
    heroTitle,
    heroSubtitle,
    primaryButtonLabel,
    secondaryButtonLabel,
    productsHeading,
    products,
    isPreview = false,
    interactiveOrders,
    cartHelpers,
    waUrl,
    announcementText,
    announcementEnabled,
    editable,
    onFieldChange,
    onHeroUpload,
    uploadingHero,
  } = props;

  const [query, setQuery] = useState("");
  const [activeCat, setActiveCat] = useState("All");

  const showingSamples = products.length === 0 && isPreview;
  const anchorProducts = isPreview ? "#preview-products" : "#products";

  const filteredProducts = useMemo(() => {
    const baseProducts =
      products.length > 0 ? products : isPreview ? SAMPLE_RICH_PRODUCTS : [];
    const q = query.trim().toLowerCase();
    return baseProducts.filter((p) => {
      const cat = (p as SampleRichProduct).category || "All";
      const matchCat = activeCat === "All" || !showingSamples || cat === activeCat;
      const matchQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q);
      return matchCat && matchQuery;
    });
  }, [products, isPreview, query, activeCat, showingSamples]);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F7F9] text-[#28282E]">
      {/* 1. High-Contrast Promo Ticker */}
      {(announcementEnabled || (editable && announcementText)) ? (
        <div className="bg-[#F2C14E] text-[#28282E] py-1.5 overflow-hidden border-b border-[#DFAC37]">
          {editable ? (
            <div className="text-center text-xs font-semibold px-4">
              <InlineEditText
                value={announcementText || ""}
                placeholder="Free delivery above ₹999 • Same-day dispatch"
                editable={editable}
                onChange={(v) => onFieldChange?.("announcement_text", v)}
                className="text-center text-[#28282E]"
              />
            </div>
          ) : (
            <div className="store-marquee-track text-[11px] font-bold uppercase tracking-wider">
              {Array.from({ length: 2 }).map((_, dup) => (
                <div key={dup} className="flex items-center gap-8 pr-8">
                  <span>{announcementText || "Free Delivery Above ₹999"}</span>
                  <span>•</span>
                  <span>Same-Day Local Dispatch</span>
                  <span>•</span>
                  <span>Cash on Delivery &amp; UPI</span>
                  <span>•</span>
                  <span>Instant WhatsApp Ordering</span>
                  <span>•</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* 2. Utility Commerce Header with Live Search */}
      <header className="sticky top-0 z-20 bg-white border-b border-[#E3E0E8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="w-8 h-8 rounded-[2px] bg-[#28282E] text-[#F2C14E] flex items-center justify-center font-bold text-sm">
              {(storeName || "S").charAt(0).toUpperCase()}
            </span>
            <span className="font-bold tracking-tight text-sm sm:text-base text-[#28282E]">
              <InlineEditText
                value={storeName}
                placeholder="Your Market"
                editable={editable}
                onChange={(v) => onFieldChange?.("store_name", v)}
              />
            </span>
          </div>

          <div className="hidden md:flex flex-1 max-w-md items-center border border-[#E3E0E8] focus-within:border-[#6B5B7B] rounded-[2px] bg-[#F8F7F9] px-3 py-1.5 gap-2">
            <Search className="w-4 h-4 text-[#6C6877] shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products, combos, deals..."
              className="w-full bg-transparent text-xs outline-none text-[#28282E] placeholder:text-[#9B97A6]"
            />
          </div>

          <div className="flex items-center gap-2">
            <a
              href="#bazaar-deals"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[2px] text-xs font-semibold text-[#6B5B7B] hover:bg-[#F4F0F7]"
            >
              <Zap className="w-3.5 h-3.5 text-[#DFAC37]" />
              <span>Deals</span>
            </a>
            {(waUrl || editable) && (
              <a
                href={waUrl || "#"}
                target={waUrl ? "_blank" : undefined}
                rel={waUrl ? "noopener noreferrer" : undefined}
                onClick={(e) => {
                  if (editable || !waUrl) e.preventDefault();
                }}
                className="px-3.5 py-2 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#F2C14E]" />
                <span>WhatsApp</span>
              </a>
            )}
          </div>
        </div>

        {/* Category Quick Bar */}
        <div className="border-t border-[#F0EFF2] bg-[#FAF9FB] overflow-x-auto">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-10 flex items-center gap-1.5">
            {CATEGORIES.map((c) => {
              const Icon = c.icon;
              const active = activeCat === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveCat(c.id)}
                  className={`px-2.5 py-1 rounded-[2px] text-[11px] font-medium whitespace-nowrap inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? "bg-[#28282E] text-white"
                      : "text-[#555562] hover:bg-[#E3E0E8]/60"
                  }`}
                >
                  <Icon className={`w-3 h-3 ${active ? "text-[#F2C14E]" : "text-[#6B5B7B]"}`} />
                  <span>{c.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* 3. Bento Grid Hero */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-6 pb-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Primary Flagship Bento Tile (7 cols) */}
          <div className="lg:col-span-7 relative rounded-[2px] overflow-hidden border border-[#28282E] bg-[#28282E] text-white min-h-[340px] flex flex-col justify-between p-6 sm:p-8">
            {heroImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={heroImageUrl}
                alt={storeName}
                className="absolute inset-0 w-full h-full object-cover opacity-50"
              />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/store-templates/sample-apothecary.jpg"
                alt="Featured market goods"
                className="absolute inset-0 w-full h-full object-cover opacity-35"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-r from-[#1A1A1E]/95 via-[#1A1A1E]/80 to-[#1A1A1E]/35" />

            <HeroUploadTrigger
              hasImage={Boolean(heroImageUrl)}
              editable={editable}
              uploading={uploadingHero}
              onUpload={onHeroUpload}
              className="absolute top-3 right-3 z-20"
            />

            <div className="relative z-10 max-w-lg space-y-4">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-[10px] font-bold uppercase tracking-wider">
                <Flame className="w-3 h-3" />
                Live Deals · Updated Daily
              </span>
              <h1 className="text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.08]">
                <InlineEditText
                  value={heroTitle}
                  placeholder="Fresh picks, combo deals & same-day dispatch"
                  editable={editable}
                  onChange={(v) => onFieldChange?.("hero_title", v)}
                />
              </h1>
              <p className="text-xs sm:text-sm text-white/80 leading-relaxed max-w-md">
                <InlineEditText
                  value={heroSubtitle || ""}
                  placeholder="Browse our full catalog and order online or on WhatsApp in seconds."
                  editable={editable}
                  multiline
                  onChange={(v) => onFieldChange?.("hero_subtitle", v)}
                />
              </p>
            </div>

            <div className="relative z-10 flex flex-wrap items-center gap-3 pt-6">
              <a
                href={anchorProducts}
                onClick={(e) => {
                  if (editable) e.preventDefault();
                }}
                className="px-5 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <InlineEditText
                  value={primaryButtonLabel}
                  placeholder="Shop All Deals"
                  editable={editable}
                  onChange={(v) => onFieldChange?.("primary_button_label", v)}
                />
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
              {(waUrl || editable) && (
                <a
                  href={waUrl || "#"}
                  target={waUrl ? "_blank" : undefined}
                  rel={waUrl ? "noopener noreferrer" : undefined}
                  onClick={(e) => {
                    if (editable || !waUrl) e.preventDefault();
                  }}
                  className="px-4 py-2.5 rounded-[2px] bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#F2C14E]" />
                  <InlineEditText
                    value={secondaryButtonLabel}
                    placeholder="Order on WhatsApp"
                    editable={editable}
                    onChange={(v) => onFieldChange?.("secondary_button_label", v)}
                  />
                </a>
              )}
            </div>
          </div>

          {/* Right Stacked Bento Promo Tiles (5 cols) */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            <a
              href={anchorProducts}
              onClick={() => setActiveCat("Combos")}
              className="rounded-[2px] border border-[#E6D5A9] bg-[#FEF9EC] p-5 flex items-center justify-between gap-4 hover:border-[#DFAC37] transition-colors"
            >
              <div className="space-y-1.5">
                <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#B8891B]">
                  Bundle &amp; Save
                </span>
                <h2 className="text-lg font-bold text-[#28282E] leading-snug">
                  Value Combos up to 20% OFF
                </h2>
                <p className="text-xs text-[#5E5851]">
                  Stock up on customer favorites together.
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#28282E] pt-1">
                  Explore combos <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
              <div className="w-24 h-24 rounded-[2px] overflow-hidden border border-[#E6D5A9] shrink-0 hidden sm:block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/store-templates/sample-plant.jpg"
                  alt="Combo deals"
                  className="w-full h-full object-cover"
                />
              </div>
            </a>

            <div className="rounded-[2px] bg-[#6B5B7B] text-white p-5 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#F2C14E]">
                  Express Desk
                </span>
                <Clock className="w-4 h-4 text-[#F2C14E]" />
              </div>
              <div>
                <h2 className="text-lg font-bold leading-snug">
                  Need it fast? Order in 30 seconds
                </h2>
                <p className="text-xs text-white/80 mt-1">
                  Send your item list on WhatsApp — we confirm stock, share UPI link, and dispatch right away.
                </p>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium text-[#FEF9EC]">
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#F2C14E]" /> COD Ready
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#F2C14E]" /> UPI Accepted
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Quick Icon Benefits Strip */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 pb-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { icon: Truck, title: "Same-Day Dispatch", sub: "Orders placed before 5 PM" },
            { icon: ShieldCheck, title: "100% Quality Check", sub: "Inspected before packing" },
            { icon: CreditCard, title: "UPI & Cash on Delivery", sub: "Safe & flexible checkout" },
            { icon: MessageCircle, title: "WhatsApp Support", sub: "Direct reply in minutes" },
          ].map((b) => {
            const Icon = b.icon;
            return (
              <div
                key={b.title}
                className="bg-white border border-[#E3E0E8] rounded-[2px] px-4 py-3 flex items-center gap-3"
              >
                <div className="w-8 h-8 rounded-[2px] bg-[#F4F0F7] text-[#6B5B7B] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#28282E] truncate">{b.title}</p>
                  <p className="text-[10px] text-[#6C6877] truncate">{b.sub}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Filterable 4-Column Dense Product Catalog */}
      <section
        id={isPreview ? "preview-products" : "products"}
        className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-5 scroll-mt-28"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#28282E]">
              <InlineEditText
                value={productsHeading}
                placeholder="Trending Right Now"
                editable={editable}
                onChange={(v) => onFieldChange?.("products_heading", v)}
              />
            </h2>
            <p className="text-xs text-[#6C6877] mt-0.5">
              Showing {filteredProducts.length} {filteredProducts.length === 1 ? "item" : "items"}
              {activeCat !== "All" ? ` in ${activeCat}` : ""}
            </p>
          </div>
          {showingSamples && (
            <span className="text-[11px] px-2.5 py-1 rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E] text-[#28282E] font-medium">
              Sample catalog — real items sync automatically
            </span>
          )}
        </div>

        {filteredProducts.length === 0 ? (
          <div className="p-10 bg-white border border-[#E3E0E8] rounded-[2px] text-center space-y-2">
            <p className="text-xs text-[#6C6877]">No matching items found.</p>
            {(query || activeCat !== "All") && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setActiveCat("All");
                }}
                className="text-xs font-semibold text-[#6B5B7B] underline cursor-pointer"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredProducts.map((p, idx) => (
              <BazaarProductCard
                key={p.id}
                p={p}
                index={idx}
                interactiveOrders={interactiveOrders}
                cartHelpers={cartHelpers}
                waUrl={waUrl}
              />
            ))}
          </div>
        )}
      </section>

      {/* 6. Deal of the Week Spotlight Banner */}
      <section id="bazaar-deals" className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        <div className="rounded-[2px] border border-[#28282E] bg-[#28282E] text-white grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          <div className="lg:col-span-7 p-6 sm:p-10 space-y-4 flex flex-col justify-center">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-[2px] bg-[#F2C14E] text-[#28282E] text-[10px] font-bold uppercase tracking-wider">
                Deal of the Week
              </span>
              <span className="text-[11px] font-mono text-[#F2C14E]">
                LIMITED BATCH · SAVE ₹500
              </span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
              The Complete Starter Combo Box
            </h2>
            <p className="text-xs sm:text-sm text-white/80 max-w-lg leading-relaxed">
              Four top-rated bestsellers curated into one ready-to-deliver pack — perfect for restocking at home or gifting someone special.
            </p>
            <div className="flex flex-wrap gap-4 text-xs text-white/90 pt-1">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#F2C14E]" /> Free Shipping Included
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#F2C14E]" /> Verified Fresh Batch
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#F2C14E]" /> Easy Replacement
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-4 pt-3">
              <div>
                <span className="text-2xl font-bold font-mono text-[#F2C14E]">₹1,599</span>
                <span className="ml-2 text-xs font-mono text-white/50 line-through">₹2,099</span>
              </div>
              <a
                href={waUrl || anchorProducts}
                target={waUrl ? "_blank" : undefined}
                rel={waUrl ? "noopener noreferrer" : undefined}
                className="px-5 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <span>Claim This Deal</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
          <div className="lg:col-span-5 min-h-[260px] bg-[#1F1E24] relative overflow-hidden">
            <StudioProductArt tone="gold" variant="bazaar" index={2} />
          </div>
        </div>
      </section>

      {/* 7. How Ordering Works (3-Step Visual Flow) */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="text-center space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-widest text-[#6B5B7B] font-semibold">
            Simple Checkout
          </p>
          <h2 className="text-2xl font-bold text-[#28282E]">Order in 3 Quick Steps</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { num: "01", title: "Pick Your Items", desc: "Browse categories, compare prices, and tap Add on everything you need." },
            { num: "02", title: "Confirm via Cart or WhatsApp", desc: "No complicated account signup. Pay with UPI or choose Cash on Delivery." },
            { num: "03", title: "Fast Doorstep Delivery", desc: "We pack carefully, dispatch same day, and share live updates with you." },
          ].map((s) => (
            <div key={s.num} className="bg-white border border-[#E3E0E8] rounded-[2px] p-5 space-y-2">
              <span className="inline-block px-2 py-0.5 rounded-[2px] bg-[#F4F0F7] text-[#6B5B7B] font-mono text-xs font-bold">
                STEP {s.num}
              </span>
              <h3 className="text-sm font-bold text-[#28282E]">{s.title}</h3>
              <p className="text-xs text-[#6C6877] leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 8. Bold Stats + Customer Reviews */}
      <section className="bg-white border-y border-[#E3E0E8] py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 pb-8 border-b border-[#E3E0E8]">
            {[
              { value: "10K+", label: "Orders Delivered" },
              { value: "4.9/5", label: "Customer Rating" },
              { value: "24 hr", label: "Avg. Dispatch" },
              { value: "100%", label: "Authentic Stock" },
            ].map((st) => (
              <div key={st.label} className="text-center">
                <p className="text-3xl font-bold font-mono text-[#28282E]">{st.value}</p>
                <p className="text-xs text-[#6C6877] mt-1">{st.label}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { name: "Priya K.", note: "Super fast delivery and transparent pricing. Much easier than big marketplace apps." },
              { name: "Suresh R.", note: "Ordered a combo pack via WhatsApp — got confirmation in 2 minutes and doorstep delivery the next morning." },
              { name: "Neha S.", note: "Consistent quality every single time. Love the bundle deals and neat packaging." },
            ].map((r) => (
              <div key={r.name} className="p-4 bg-[#F8F7F9] border border-[#E3E0E8] rounded-[2px] space-y-2">
                <div className="flex gap-0.5 text-[#DFAC37]">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <Star key={i} className="w-3.5 h-3.5 fill-current" />
                  ))}
                </div>
                <p className="text-xs text-[#28282E] leading-relaxed">“{r.note}”</p>
                <p className="text-[11px] font-semibold text-[#6B5B7B]">— {r.name} · Verified Buyer</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Quick Help / Bulk Order Callout */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-10">
        <div className="rounded-[2px] bg-[#6B5B7B] text-white p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl font-bold">Looking for wholesale or custom bulk quotes?</h2>
            <p className="text-xs text-white/85">
              Message {storeName} directly for special volume discounts and scheduled deliveries.
            </p>
          </div>
          <a
            href={waUrl || anchorProducts}
            target={waUrl ? "_blank" : undefined}
            rel={waUrl ? "noopener noreferrer" : undefined}
            className="px-5 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-bold inline-flex items-center gap-2"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Message on WhatsApp</span>
          </a>
        </div>
      </section>

      {/* 10. Compact Commerce Footer */}
      <footer className="bg-[#28282E] text-white border-t border-[#3D3D47]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
          <div className="space-y-2">
            <p className="text-base font-bold text-[#F2C14E]">{storeName}</p>
            <p className="text-white/70 leading-relaxed">
              Your neighborhood store online — transparent pricing, fast delivery, and friendly direct support.
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="font-semibold text-white mb-2">Shop</p>
            <a href={anchorProducts} className="block text-white/70 hover:text-[#F2C14E]">All Products</a>
            <a href="#bazaar-deals" className="block text-white/70 hover:text-[#F2C14E]">Weekly Deals</a>
          </div>
          <div className="space-y-1.5">
            <p className="font-semibold text-white mb-2">Payments Accepted</p>
            <div className="flex flex-wrap gap-1.5">
              <span className="px-2 py-0.5 rounded-[2px] border border-white/20 text-[10px] font-mono">UPI</span>
              <span className="px-2 py-0.5 rounded-[2px] border border-white/20 text-[10px] font-mono">COD</span>
              <span className="px-2 py-0.5 rounded-[2px] border border-white/20 text-[10px] font-mono">BANK</span>
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="font-semibold text-white mb-2">Store Hours</p>
            <p className="text-white/70">Open Daily · 9:00 AM – 9:00 PM</p>
            <p className="text-white/50">Powered by Gluuu</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
