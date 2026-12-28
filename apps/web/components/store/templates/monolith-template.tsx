"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  MessageCircle,
  Minus,
  Plus,
  X,
} from "lucide-react";
import type { PublicStoreProduct } from "@/lib/store/store-math";
import {
  HeroEditorialArt,
  HeroUploadTrigger,
  InlineEditText,
  SAMPLE_RICH_PRODUCTS,
  StudioProductArt,
  useProductVariantState,
  type SampleRichProduct,
  type TemplateRendererProps,
} from "@/components/store/templates/template-shared";

function MonolithHorizontalCard({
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
  const photo = (p.imageUrls && p.imageUrls[0]) || p.imageUrl || null;

  return (
    <article className="grid grid-cols-1 sm:grid-cols-12 border border-[#2E2D36] bg-[#18181D] hover:border-[#F2C14E]/60 rounded-[2px] overflow-hidden transition-colors">
      {/* Left Visual Column */}
      <div className="sm:col-span-5 relative aspect-[4/3] sm:aspect-auto sm:min-h-[210px] bg-[#111115] overflow-hidden">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt={p.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <StudioProductArt
            tone={sample.artTone || "stone"}
            variant="monolith"
            index={index}
          />
        )}
        <span className="absolute top-2.5 left-2.5 font-mono text-[10px] tracking-widest px-1.5 py-0.5 bg-[#141418]/90 border border-[#373440] text-[#F2C14E] rounded-[2px]">
          [{String(index + 1).padStart(2, "0")}]
        </span>
      </div>

      {/* Right Spec Column */}
      <div className="sm:col-span-7 p-5 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono uppercase tracking-[0.18em] text-[#9F8FB1]">
            <span>{sample.category || p.unit || "UNIT"}</span>
            <span className={displayInStock ? "text-emerald-400" : "text-[#F2C14E]"}>
              {displayInStock ? "● READY" : "● WAITLIST"}
            </span>
          </div>
          <h3 className="text-base font-semibold tracking-tight text-white uppercase">
            {p.name}
          </h3>
          {p.description && (
            <p className="text-xs text-[#A39FB0] leading-relaxed line-clamp-2">
              {p.description}
            </p>
          )}

          {variants && optionNames.length > 0 && (
            <div className="pt-1 flex flex-wrap gap-1.5">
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
                      className={`px-2 py-0.5 text-[10px] font-mono uppercase rounded-[2px] border cursor-pointer ${
                        selected
                          ? "border-[#F2C14E] bg-[#F2C14E] text-[#141418] font-bold"
                          : "border-[#373440] text-[#B2ADC0] hover:border-[#F2C14E]/60"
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

        <div className="pt-3 border-t border-[#2E2D36] flex items-center justify-between gap-3">
          <span className="font-mono text-lg font-semibold text-[#F2C14E]">
            {displayPrice}
          </span>
          {interactiveOrders && cartHelpers ? (
            !displayInStock ? (
              <span className="font-mono text-[10px] text-[#7A7587]">UNAVAILABLE</span>
            ) : cartHelpers.getQty(cartProduct.id) > 0 ? (
              <div className="inline-flex items-center border border-[#F2C14E] rounded-[2px]">
                <button
                  type="button"
                  onClick={() =>
                    cartHelpers.updateQty(
                      cartProduct.id,
                      cartHelpers.getQty(cartProduct.id) - 1
                    )
                  }
                  className="px-2 py-1 text-white hover:bg-white/10 cursor-pointer"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="px-2.5 text-xs font-mono text-[#F2C14E]">
                  {cartHelpers.getQty(cartProduct.id)}
                </span>
                <button
                  type="button"
                  onClick={() => cartHelpers.addItem(cartProduct)}
                  className="px-2 py-1 text-white hover:bg-white/10 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => cartHelpers.addItem(cartProduct)}
                className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#141418] text-[11px] font-mono font-bold uppercase cursor-pointer"
              >
                ADD +
              </button>
            )
          ) : (
            <a
              href={waUrl || "#"}
              target={waUrl ? "_blank" : undefined}
              rel={waUrl ? "noopener noreferrer" : undefined}
              className="px-3 py-1.5 rounded-[2px] border border-[#373440] hover:border-[#F2C14E] text-white text-[10px] font-mono uppercase tracking-wider inline-flex items-center gap-1 transition-colors"
            >
              <span>Acquire</span>
              <ArrowUpRight className="w-3 h-3 text-[#F2C14E]" />
            </a>
          )}
        </div>
      </div>
    </article>
  );
}

const MONOLITH_FAQS = [
  {
    q: "How is direct store pricing different from marketplaces?",
    a: "We ship directly from our own stock without middleman commissions — giving you authentic products, fresher batches, and faster human support.",
  },
  {
    q: "What payment and dispatch options are available?",
    a: "Instant UPI, bank transfer, and Cash on Delivery are supported. Confirmed orders leave our facility within 24 business hours.",
  },
  {
    q: "Do you provide invoices and warranty documentation?",
    a: "Yes — every confirmed order generates a clean GST-ready tax invoice shared digitally via WhatsApp or email.",
  },
];

/**
 * Template 3: Monolith Showcase
 * Dark-first architectural flagship with cinematic full-bleed centered hero,
 * Swiss numbered spec grid, horizontal split catalog cards, comparison matrix & oversized footer.
 */
export function MonolithTemplate(props: TemplateRendererProps) {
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

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const displayProducts =
    products.length > 0 ? products : isPreview ? SAMPLE_RICH_PRODUCTS : [];
  const showingSamples = products.length === 0 && isPreview;
  const anchorProducts = isPreview ? "#preview-products" : "#products";

  return (
    <div className="min-h-screen flex flex-col bg-[#141418] text-[#F4F3F7]">
      {/* 1. Minimal Technical Top Status Header */}
      <header className="sticky top-0 z-20 bg-[#141418]/95 backdrop-blur border-b border-[#2E2D36]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-emerald-400">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span className="hidden sm:inline">Live</span>
            </span>
            <span className="text-[#2E2D36]">|</span>
            <span className="font-semibold uppercase tracking-[0.14em] text-xs sm:text-sm text-white">
              <InlineEditText
                value={storeName}
                placeholder="MONOLITH"
                editable={editable}
                onChange={(v) => onFieldChange?.("store_name", v)}
              />
            </span>
          </div>

          <nav className="flex items-center gap-1 text-[10px] font-mono uppercase tracking-[0.18em]">
            <a
              href={anchorProducts}
              className="hidden sm:inline-block px-3 py-1.5 border border-transparent hover:border-[#2E2D36] text-[#B2ADC0] hover:text-white rounded-[2px]"
            >
              Index
            </a>
            <a
              href="#mono-compare"
              className="hidden sm:inline-block px-3 py-1.5 border border-transparent hover:border-[#2E2D36] text-[#B2ADC0] hover:text-white rounded-[2px]"
            >
              Specs
            </a>
            <a
              href="#mono-faq"
              className="hidden md:inline-block px-3 py-1.5 border border-transparent hover:border-[#2E2D36] text-[#B2ADC0] hover:text-white rounded-[2px]"
            >
              Docs
            </a>
            {(waUrl || editable) && (
              <a
                href={waUrl || "#"}
                target={waUrl ? "_blank" : undefined}
                rel={waUrl ? "noopener noreferrer" : undefined}
                onClick={(e) => {
                  if (editable || !waUrl) e.preventDefault();
                }}
                className="ml-2 px-3 py-1.5 rounded-[2px] border border-[#F2C14E] text-[#F2C14E] hover:bg-[#F2C14E] hover:text-[#141418] font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-3 h-3" />
                <span>Concierge</span>
              </a>
            )}
          </nav>
        </div>
      </header>

      {/* Optional Announcement Ribbon */}
      {(announcementEnabled || (editable && announcementText)) ? (
        <div className="border-b border-[#2E2D36] bg-[#1C1C22] py-1.5 px-4 text-center text-[10px] font-mono uppercase tracking-[0.2em] text-[#9F8FB1]">
          <InlineEditText
            value={announcementText || ""}
            placeholder="Direct store pricing — authentic warranty & express dispatch"
            editable={editable}
            onChange={(v) => onFieldChange?.("announcement_text", v)}
            className="text-center text-[#9F8FB1]"
          />
        </div>
      ) : null}

      {/* 2. Cinematic Full-Viewport Centered Monolith Hero */}
      <section className="relative w-full border-b border-[#2E2D36] overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 pt-14 pb-10 lg:pt-20 lg:pb-12 text-center space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-[2px] border border-[#2E2D36] bg-[#1C1C22] text-[10px] font-mono uppercase tracking-[0.22em] text-[#F2C14E]">
            <span>EDITION 2026</span>
            <span className="text-[#4B4756]">/</span>
            <span className="text-[#B2ADC0]">DIRECT FLAGSHIP</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-7xl font-semibold uppercase tracking-[-0.03em] leading-[0.98] max-w-5xl mx-auto text-white">
            <InlineEditText
              value={heroTitle}
              placeholder="Crafted for those who notice every detail"
              editable={editable}
              onChange={(v) => onFieldChange?.("hero_title", v)}
              className="text-center uppercase"
            />
          </h1>

          <p className="text-sm sm:text-base text-[#A39FB0] max-w-2xl mx-auto leading-relaxed">
            <InlineEditText
              value={heroSubtitle || ""}
              placeholder="Explore our flagship lineup — transparent specs, verified quality checks, and direct concierge support."
              editable={editable}
              multiline
              onChange={(v) => onFieldChange?.("hero_subtitle", v)}
              className="text-center"
            />
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <a
              href={anchorProducts}
              onClick={(e) => {
                if (editable) e.preventDefault();
              }}
              className="px-6 py-3 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#141418] text-xs font-mono font-bold uppercase tracking-[0.16em] transition-colors"
            >
              <InlineEditText
                value={primaryButtonLabel}
                placeholder="View Lineup"
                editable={editable}
                onChange={(v) => onFieldChange?.("primary_button_label", v)}
              />
            </a>
            {(waUrl || editable) && (
              <a
                href={waUrl || "#"}
                target={waUrl ? "_blank" : undefined}
                rel={waUrl ? "noopener noreferrer" : undefined}
                onClick={(e) => {
                  if (editable || !waUrl) e.preventDefault();
                }}
                className="px-6 py-3 rounded-[2px] border border-[#373440] hover:border-white text-white text-xs font-mono uppercase tracking-[0.16em] inline-flex items-center gap-2 transition-colors"
              >
                <InlineEditText
                  value={secondaryButtonLabel}
                  placeholder="Talk to Concierge"
                  editable={editable}
                  onChange={(v) => onFieldChange?.("secondary_button_label", v)}
                />
                <ArrowUpRight className="w-3.5 h-3.5 text-[#F2C14E]" />
              </a>
            )}
          </div>

          {/* Centered Architectural Showcase Frame */}
          <div className="relative max-w-5xl mx-auto mt-10 aspect-[16/9] max-h-[460px] w-full rounded-[2px] border border-[#2E2D36] bg-[#111115] overflow-hidden">
            {heroImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={heroImageUrl}
                alt={storeName}
                className="w-full h-full object-cover"
              />
            ) : (
              <HeroEditorialArt variant="monolith" />
            )}
            <HeroUploadTrigger
              hasImage={Boolean(heroImageUrl)}
              editable={editable}
              uploading={uploadingHero}
              onUpload={onHeroUpload}
              className="absolute top-3 right-3 z-20"
            />
          </div>

          {/* Bottom Metadata Bar */}
          <div className="pt-6 border-t border-[#2E2D36] flex flex-wrap items-center justify-between gap-4 text-[10px] font-mono uppercase tracking-[0.2em] text-[#7A7587]">
            <span className="inline-flex items-center gap-1.5">
              <ArrowDown className="w-3 h-3 text-[#F2C14E]" /> Scroll to Explore
            </span>
            <span>GST-Ready Direct Invoicing</span>
            <span>Verified Quality Protocol</span>
          </div>
        </div>
      </section>

      {/* 3. High-Contrast Gold Feature Marquee */}
      <div className="bg-[#F2C14E] text-[#141418] py-2.5 overflow-hidden">
        <div className="store-marquee-track text-[11px] font-mono font-bold uppercase tracking-[0.24em]">
          {Array.from({ length: 2 }).map((_, dup) => (
            <div key={dup} className="flex items-center gap-10 pr-10">
              <span>Direct Flagship Store</span>
              <span>{"//"}</span>
              <span>24H Dispatch Protocol</span>
              <span>{"//"}</span>
              <span>Transparent Specs</span>
              <span>{"//"}</span>
              <span>Authentic Warranty</span>
              <span>{"//"}</span>
              <span>1:1 WhatsApp Concierge</span>
              <span>{"//"}</span>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Numbered Swiss-Grid Spec Pillars */}
      <section className="border-b border-[#2E2D36]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#2E2D36]">
          {[
            { num: "01", title: "Precision Quality", desc: "Every item passes a strict hands-on check prior to dispatch — zero drop-shipping, zero guesswork." },
            { num: "02", title: "Rapid Fulfillment", desc: "Packed in reinforced protective boxing with live tracking updates sent straight to your WhatsApp." },
            { num: "03", title: "Direct Concierge", desc: "No automated ticket queues. Talk directly with our product specialists before or after ordering." },
          ].map((col) => (
            <div key={col.num} className="p-8 sm:p-10 space-y-3">
              <span className="font-mono text-xs text-[#F2C14E] tracking-widest">
                [{col.num}]
              </span>
              <h2 className="text-lg font-semibold uppercase tracking-wide text-white">
                {col.title}
              </h2>
              <p className="text-xs text-[#A39FB0] leading-relaxed">{col.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. Signature Split Spotlight */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 border border-[#2E2D36] bg-[#18181D] rounded-[2px] overflow-hidden">
          <div className="lg:col-span-7 relative min-h-[300px] bg-[#111115] border-b lg:border-b-0 lg:border-r border-[#2E2D36]">
            <StudioProductArt tone="ceramic" variant="monolith" index={1} />
            <span className="absolute bottom-3 left-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#B2ADC0] bg-[#141418]/90 px-2 py-1 border border-[#2E2D36] rounded-[2px]">
              REF // FLAGSHIP-01
            </span>
          </div>
          <div className="lg:col-span-5 p-8 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#F2C14E]">
                Featured Release
              </span>
              <h2 className="text-2xl sm:text-3xl font-semibold uppercase tracking-tight text-white">
                Monolith Signature Series
              </h2>
              <p className="text-xs text-[#A39FB0] leading-relaxed">
                Designed for longevity and everyday precision. Direct-from-store pricing with reinforced packaging and full after-sales support.
              </p>
              <dl className="divide-y divide-[#2E2D36] border-y border-[#2E2D36] text-xs font-mono">
                <div className="py-2 flex justify-between">
                  <dt className="text-[#7A7587]">AVAILABILITY</dt>
                  <dd className="text-emerald-400">IN STOCK</dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-[#7A7587]">DISPATCH</dt>
                  <dd className="text-white">24 HRS</dd>
                </div>
                <div className="py-2 flex justify-between">
                  <dt className="text-[#7A7587]">CHECKOUT</dt>
                  <dd className="text-white">UPI / COD</dd>
                </div>
              </dl>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="font-mono text-2xl font-semibold text-[#F2C14E]">₹1,999</span>
              <a
                href={anchorProducts}
                className="px-4 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#141418] text-xs font-mono font-bold uppercase tracking-wider"
              >
                Explore Index →
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 6. 2-Column Horizontal Split Catalog Grid */}
      <section
        id={isPreview ? "preview-products" : "products"}
        className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-8 space-y-6 scroll-mt-20"
      >
        <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[#2E2D36] pb-4">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#9F8FB1]">
              Product Index
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold uppercase tracking-tight text-white mt-1">
              <InlineEditText
                value={productsHeading}
                placeholder="Flagship Catalog"
                editable={editable}
                onChange={(v) => onFieldChange?.("products_heading", v)}
              />
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {showingSamples && (
              <span className="font-mono text-[10px] px-2.5 py-1 rounded-[2px] border border-[#F2C14E]/50 text-[#F2C14E] bg-[#F2C14E]/10">
                SAMPLE INDEX — SYNC REAL ITEMS ANYTIME
              </span>
            )}
            <span className="font-mono text-xs text-[#7A7587]">
              {String(displayProducts.length).padStart(2, "0")} ITEMS
            </span>
          </div>
        </div>

        {displayProducts.length === 0 ? (
          <div className="p-12 border border-dashed border-[#2E2D36] rounded-[2px] text-center font-mono text-xs text-[#7A7587]">
            [EMPTY_CATALOG] Add products in Manage Products to populate the index.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {displayProducts.map((p, idx) => (
              <MonolithHorizontalCard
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

      {/* 7. Comparison Matrix (Direct Store vs Typical Marketplace) */}
      <section id="mono-compare" className="max-w-5xl w-full mx-auto px-4 sm:px-8 py-14 space-y-6">
        <div className="text-center space-y-1">
          <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#F2C14E]">
            Specification Matrix
          </p>
          <h2 className="text-2xl sm:text-3xl font-semibold uppercase tracking-tight text-white">
            Direct vs. Marketplaces
          </h2>
        </div>

        <div className="border border-[#2E2D36] rounded-[2px] overflow-hidden bg-[#18181D]">
          <div className="grid grid-cols-3 border-b border-[#2E2D36] bg-[#1C1C22] text-[10px] font-mono uppercase tracking-widest">
            <div className="p-4 text-[#7A7587]">Criterion</div>
            <div className="p-4 text-[#F2C14E] border-l border-[#2E2D36]">{storeName}</div>
            <div className="p-4 text-[#7A7587] border-l border-[#2E2D36]">Typical Listing</div>
          </div>
          {[
            ["Pricing Transparency", "Direct — no markup", "Hidden platform fees"],
            ["Quality Inspection", "Checked in-house", "Unverified warehouse"],
            ["Support Channel", "1:1 WhatsApp team", "Automated bot tickets"],
            ["Tax Invoicing", "Instant GST-ready", "Delayed downloads"],
          ].map(([label, ours, theirs]) => (
            <div key={label} className="grid grid-cols-3 border-b last:border-b-0 border-[#2E2D36] text-xs">
              <div className="p-4 text-[#B2ADC0] font-medium">{label}</div>
              <div className="p-4 border-l border-[#2E2D36] text-white flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#F2C14E] shrink-0" />
                <span>{ours}</span>
              </div>
              <div className="p-4 border-l border-[#2E2D36] text-[#7A7587] flex items-center gap-2">
                <X className="w-3.5 h-3.5 text-[#555261] shrink-0" />
                <span>{theirs}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 8. Dark Hairline FAQ Accordion */}
      <section id="mono-faq" className="max-w-4xl w-full mx-auto px-4 sm:px-8 pb-16 space-y-5">
        <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#9F8FB1]">
          Documentation / FAQ
        </p>
        <div className="border border-[#2E2D36] divide-y divide-[#2E2D36] rounded-[2px] bg-[#18181D]">
          {MONOLITH_FAQS.map((item, i) => {
            const open = openFaq === i;
            return (
              <div key={item.q} className="px-5 py-4">
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : i)}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <span className="text-sm font-medium text-white">
                    <span className="font-mono text-xs text-[#F2C14E] mr-2.5">
                      [{String(i + 1).padStart(2, "0")}]
                    </span>
                    {item.q}
                  </span>
                  {open ? (
                    <Minus className="w-4 h-4 text-[#F2C14E] shrink-0" />
                  ) : (
                    <Plus className="w-4 h-4 text-[#7A7587] shrink-0" />
                  )}
                </button>
                {open && (
                  <p className="text-xs text-[#A39FB0] leading-relaxed pt-3 pl-9">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 9. Oversized Wordmark Architectural Footer */}
      <footer className="border-t border-[#2E2D36] bg-[#101014] overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 grid grid-cols-1 sm:grid-cols-3 gap-8 text-xs font-mono">
          <div className="space-y-2">
            <p className="text-[#F2C14E] uppercase tracking-widest text-[10px]">Location</p>
            <p className="text-[#B2ADC0]">Direct Dispatch Facility</p>
            <p className="text-[#7A7587]">Mon–Sat · 09:30–20:00 IST</p>
          </div>
          <div className="space-y-2">
            <p className="text-[#F2C14E] uppercase tracking-widest text-[10px]">Navigation</p>
            <a href={anchorProducts} className="block text-[#B2ADC0] hover:text-white">Product Index</a>
            <a href="#mono-compare" className="block text-[#B2ADC0] hover:text-white">Spec Matrix</a>
            <a href="#mono-faq" className="block text-[#B2ADC0] hover:text-white">Documentation</a>
          </div>
          <div className="space-y-2">
            <p className="text-[#F2C14E] uppercase tracking-widest text-[10px]">Direct Desk</p>
            {waUrl ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-white hover:text-[#F2C14E]"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#F2C14E]" />
                <span>Open WhatsApp Concierge</span>
              </a>
            ) : (
              <p className="text-[#7A7587]">Add WhatsApp number in Settings</p>
            )}
          </div>
        </div>
        <div className="border-t border-[#2E2D36] pt-6 pb-4 px-4 text-center">
          <p className="text-[12vw] sm:text-[96px] font-bold uppercase tracking-[-0.04em] leading-none text-white/[0.06] select-none truncate">
            {storeName}
          </p>
          <p className="text-[10px] font-mono text-[#5B5866] mt-2">
            © 2026 {storeName} · POWERED BY GLUUU
          </p>
        </div>
      </footer>
    </div>
  );
}
