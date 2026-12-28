"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  ChevronDown,
  MessageCircle,
  Minus,
  Plus,
  Quote,
  Sparkles,
  Star,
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

function AtelierProductCard({
  p,
  index,
  interactiveOrders,
  cartHelpers,
}: {
  p: PublicStoreProduct | SampleRichProduct;
  index: number;
  interactiveOrders: boolean;
  cartHelpers?: TemplateRendererProps["cartHelpers"];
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
  const photo =
    (p.imageUrls && p.imageUrls[0]) || p.imageUrl || null;

  return (
    <article className="group flex flex-col">
      {/* Frameless tall editorial portrait image */}
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-[2px] bg-[#ECE6DC]">
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photo}
            alt={p.name}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        ) : (
          <StudioProductArt
            tone={sample.artTone || "botanical"}
            variant="atelier"
            index={index}
          />
        )}

        {sample.tag && (
          <span className="absolute top-3 left-3 px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.16em] bg-[#FAF8F5]/95 text-[#28282E] rounded-[2px] border border-[#DED6CA]">
            {sample.tag}
          </span>
        )}
        {!displayInStock && (
          <span className="absolute top-3 right-3 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider bg-[#28282E] text-[#F2C14E] rounded-[2px]">
            Sold Out
          </span>
        )}
      </div>

      {/* Editorial caption block */}
      <div className="pt-4 pb-3 border-b border-[#DED6CA] flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-serif text-lg leading-snug text-[#1F1E22] group-hover:text-[#6B5B7B] transition-colors">
              {p.name}
            </h3>
            <span className="font-mono text-xs font-medium text-[#28282E] shrink-0 pt-1">
              {displayPrice}
            </span>
          </div>
          {p.description ? (
            <p className="text-xs text-[#645E58] leading-relaxed line-clamp-2">
              {p.description}
            </p>
          ) : null}

          {variants && optionNames.length > 0 && (
            <div className="pt-1.5 flex flex-wrap gap-1.5">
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
                      className={`px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded-[2px] border cursor-pointer transition-colors ${
                        selected
                          ? "border-[#28282E] bg-[#28282E] text-[#FAF8F5]"
                          : "border-[#D6CFC4] text-[#57524C] hover:border-[#28282E]"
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

        {interactiveOrders && cartHelpers ? (
          <div className="pt-1">
            {!displayInStock ? (
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#8C847B]">
                Unavailable
              </span>
            ) : cartHelpers.getQty(cartProduct.id) > 0 ? (
              <div className="inline-flex items-center border border-[#28282E] rounded-[2px]">
                <button
                  type="button"
                  onClick={() =>
                    cartHelpers.updateQty(
                      cartProduct.id,
                      cartHelpers.getQty(cartProduct.id) - 1
                    )
                  }
                  className="px-2.5 py-1 hover:bg-[#ECE6DC] cursor-pointer"
                  aria-label={`Remove one ${cartProduct.name}`}
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="px-2.5 text-xs font-mono">
                  {cartHelpers.getQty(cartProduct.id)}
                </span>
                <button
                  type="button"
                  onClick={() => cartHelpers.addItem(cartProduct)}
                  className="px-2.5 py-1 hover:bg-[#ECE6DC] cursor-pointer"
                  aria-label={`Add one ${cartProduct.name}`}
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => cartHelpers.addItem(cartProduct)}
                className="text-[11px] font-mono uppercase tracking-[0.16em] text-[#1F1E22] hover:text-[#6B5B7B] inline-flex items-center gap-1.5 border-b border-[#1F1E22] hover:border-[#6B5B7B] pb-0.5 cursor-pointer transition-colors"
              >
                <span>Add to Bag</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        ) : (
          <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#7A7168]">
            {sample.category || p.unit || "Curated Piece"}
          </span>
        )}
      </div>
    </article>
  );
}

const ATELIER_FAQS = [
  {
    q: "How quickly do you dispatch orders?",
    a: "Every order is carefully inspected, gift-wrapped, and dispatched within 24–48 business hours with tracking updates sent directly on WhatsApp.",
  },
  {
    q: "Do you offer gift notes and custom packaging?",
    a: "Yes — complimentary minimalist gift wrapping and a handwritten note are included whenever you mention it during checkout or on WhatsApp.",
  },
  {
    q: "Can I request bulk or event orders?",
    a: "Absolutely. Message our team directly via WhatsApp for curated hampers, wedding favors, or studio quantities with custom pricing.",
  },
  {
    q: "What if an item arrives damaged?",
    a: "Simply send a photo on WhatsApp within 48 hours of delivery and we will arrange an immediate replacement or full refund.",
  },
];

const ATELIER_REVIEWS = [
  {
    quote:
      "The unboxing alone felt like opening a boutique magazine. Every single piece looked even warmer in person than the photos.",
    author: "Ananya Menon",
    role: "Verified Collector · Kochi",
    initials: "AM",
  },
  {
    quote:
      "Ordered a festive gift set directly through WhatsApp in two minutes. Thoughtful packaging and delivered right on schedule.",
    author: "Rohan Deshmukh",
    role: "Repeat Buyer · Pune",
    initials: "RD",
  },
  {
    quote:
      "Minimal, honest quality, and zero clutter. My favorite local store to pick timeless pieces for the home.",
    author: "Meera Nair",
    role: "Interior Stylist · Bengaluru",
    initials: "MN",
  },
];

/**
 * Template 1: Atelier Magazine
 * Warm ivory editorial lookbook with serif display typography, centered wordmark header,
 * asymmetric collage hero, story chapter, curated collections, lookbook mosaic & FAQ.
 */
export function AtelierTemplate(props: TemplateRendererProps) {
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
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#1F1E22] selection:bg-[#6B5B7B] selection:text-white">
      {/* 1. Hairline Announcement Bar */}
      {(announcementEnabled || (editable && announcementText)) ? (
        <div className="bg-[#1F1E22] text-[#F2C14E] px-4 py-2 text-center text-[11px] font-mono uppercase tracking-[0.18em]">
          <InlineEditText
            value={announcementText || ""}
            placeholder="Complimentary gift wrapping on every order"
            editable={editable}
            onChange={(v) => onFieldChange?.("announcement_text", v)}
            className="text-center text-[#F2C14E]"
          />
        </div>
      ) : null}

      {/* 2. Centered Editorial Wordmark Header */}
      <header className="sticky top-0 z-20 bg-[#FAF8F5]/95 backdrop-blur border-b border-[#DED6CA]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 grid grid-cols-3 items-center gap-4">
          <nav className="hidden sm:flex items-center gap-6 text-[11px] font-mono uppercase tracking-[0.18em] text-[#57524C]">
            <a href={anchorProducts} className="hover:text-[#1F1E22] transition-colors">
              Collections
            </a>
            <a href="#atelier-story" className="hover:text-[#1F1E22] transition-colors">
              Our Story
            </a>
          </nav>
          <div className="sm:hidden text-[10px] font-mono uppercase tracking-widest text-[#6B5B7B]">
            Est. 2026
          </div>

          <div className="text-center">
            <span className="font-serif text-xl sm:text-2xl tracking-tight text-[#1F1E22]">
              <InlineEditText
                value={storeName}
                placeholder="Your Atelier"
                editable={editable}
                onChange={(v) => onFieldChange?.("store_name", v)}
                className="text-center"
              />
            </span>
          </div>

          <div className="flex items-center justify-end gap-5 text-[11px] font-mono uppercase tracking-[0.18em]">
            <a
              href="#atelier-faq"
              className="hidden sm:inline text-[#57524C] hover:text-[#1F1E22] transition-colors"
            >
              FAQ
            </a>
            {(waUrl || editable) && (
              <a
                href={waUrl || "#"}
                target={waUrl ? "_blank" : undefined}
                rel={waUrl ? "noopener noreferrer" : undefined}
                onClick={(e) => {
                  if (editable || !waUrl) e.preventDefault();
                }}
                className="px-3 py-1.5 rounded-[2px] border border-[#28282E] text-[#1F1E22] hover:bg-[#28282E] hover:text-[#FAF8F5] inline-flex items-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Concierge</span>
              </a>
            )}
          </div>
        </div>
      </header>

      {/* 3. Asymmetric Magazine Collage Hero */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-8 pt-10 pb-14 lg:pt-14 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Editorial Column */}
          <div className="lg:col-span-6 space-y-6">
            <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.22em] text-[#6B5B7B]">
              <span className="w-8 h-px bg-[#6B5B7B]" />
              <span>Issue 01 · Seasonal Collection</span>
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl leading-[1.06] tracking-tight text-[#1F1E22]">
              <InlineEditText
                value={heroTitle}
                placeholder="Thoughtfully curated goods for everyday living"
                editable={editable}
                onChange={(v) => onFieldChange?.("hero_title", v)}
              />
            </h1>

            <p className="text-sm sm:text-base text-[#5E5851] max-w-lg leading-relaxed">
              <InlineEditText
                value={heroSubtitle || ""}
                placeholder="Small-batch favorites crafted with care and delivered straight to your door."
                editable={editable}
                multiline
                onChange={(v) => onFieldChange?.("hero_subtitle", v)}
              />
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <a
                href={anchorProducts}
                onClick={(e) => {
                  if (editable) e.preventDefault();
                }}
                className="px-6 py-3 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-[#FAF8F5] text-xs font-mono uppercase tracking-[0.16em] inline-flex items-center gap-2 transition-colors"
              >
                <InlineEditText
                  value={primaryButtonLabel}
                  placeholder="Explore Collection"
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
                  className="py-2 text-xs font-mono uppercase tracking-[0.16em] text-[#1F1E22] hover:text-[#6B5B7B] border-b border-[#6B5B7B] inline-flex items-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#6B5B7B]" />
                  <InlineEditText
                    value={secondaryButtonLabel}
                    placeholder="Chat on WhatsApp"
                    editable={editable}
                    onChange={(v) => onFieldChange?.("secondary_button_label", v)}
                  />
                </a>
              )}
            </div>

            <div className="pt-6 border-t border-[#DED6CA] grid grid-cols-3 gap-4 max-w-md">
              <div>
                <p className="font-serif text-2xl text-[#1F1E22]">4.9★</p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#6E675F]">
                  Avg. Rating
                </p>
              </div>
              <div>
                <p className="font-serif text-2xl text-[#1F1E22]">1,200+</p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#6E675F]">
                  Orders Shipped
                </p>
              </div>
              <div>
                <p className="font-serif text-2xl text-[#1F1E22]">24h</p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-[#6E675F]">
                  Dispatch Time
                </p>
              </div>
            </div>
          </div>

          {/* Right Collage Frame */}
          <div className="lg:col-span-6 relative">
            <div className="relative aspect-[4/5] max-h-[560px] w-full rounded-[2px] overflow-hidden border border-[#D8D0C4] bg-[#ECE6DC]">
              {heroImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={heroImageUrl}
                  alt={storeName}
                  className="w-full h-full object-cover"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src="/store-templates/sample-plant.jpg"
                  alt="Curated collection centerpiece"
                  className="w-full h-full object-cover"
                />
              )}
              <HeroUploadTrigger
                hasImage={Boolean(heroImageUrl)}
                editable={editable}
                uploading={uploadingHero}
                onUpload={onHeroUpload}
                className="absolute top-3 right-3"
              />
            </div>

            {/* Overlapping Magazine Caption Card */}
            <div className="hidden sm:flex items-center gap-3 absolute -bottom-5 -left-6 bg-[#FAF8F5] border border-[#DED6CA] p-3 rounded-[2px] shadow-sm max-w-[260px]">
              <div className="w-12 h-12 rounded-[2px] overflow-hidden shrink-0 border border-[#DED6CA]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/store-templates/sample-apothecary.jpg"
                  alt="Small-batch highlight"
                  className="w-full h-full object-cover"
                />
              </div>
              <div>
                <p className="text-[10px] font-mono uppercase tracking-widest text-[#6B5B7B]">
                  Editor&apos;s Note
                </p>
                <p className="font-serif text-sm text-[#1F1E22] leading-snug">
                  Hand-wrapped &amp; ready to gift
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Editorial Value Marquee Strip */}
      <div className="border-y border-[#DED6CA] bg-[#F2EDE6] overflow-hidden py-3">
        <div className="store-marquee-track text-[11px] font-mono uppercase tracking-[0.26em] text-[#4E4842]">
          {Array.from({ length: 2 }).map((_, dup) => (
            <div key={dup} className="flex items-center gap-10 pr-10">
              <span>Hand-Curated</span>
              <span className="text-[#6B5B7B]">✦</span>
              <span>Small-Batch Craft</span>
              <span className="text-[#6B5B7B]">✦</span>
              <span>Complimentary Gift Notes</span>
              <span className="text-[#6B5B7B]">✦</span>
              <span>Direct WhatsApp Ordering</span>
              <span className="text-[#6B5B7B]">✦</span>
              <span>Pan-India Shipping</span>
              <span className="text-[#6B5B7B]">✦</span>
            </div>
          ))}
        </div>
      </div>

      {/* 5. Curated Collections Row (3 Tall Editorial Chapters) */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-16 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#6B5B7B]">
              Chapters
            </p>
            <h2 className="font-serif text-3xl text-[#1F1E22] mt-1">
              Shop by Collection
            </h2>
          </div>
          <a
            href={anchorProducts}
            className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#1F1E22] border-b border-[#1F1E22] pb-0.5 hover:text-[#6B5B7B] hover:border-[#6B5B7B]"
          >
            View All Pieces →
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              idx: "01",
              title: "Signature Living",
              desc: "Timeless everyday favorites loved by returning customers.",
              tone: "botanical" as const,
            },
            {
              idx: "02",
              title: "Small-Batch Apothecary",
              desc: "Warm scents, natural textures, and calm studio essentials.",
              tone: "amber" as const,
            },
            {
              idx: "03",
              title: "Gifting & Hampers",
              desc: "Celebration boxes thoughtfully packed with handwritten cards.",
              tone: "gold" as const,
            },
          ].map((col, i) => (
            <a
              key={col.idx}
              href={anchorProducts}
              className="group border border-[#DED6CA] bg-white rounded-[2px] overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/10] w-full overflow-hidden">
                {i === 0 ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src="/store-templates/sample-plant.jpg"
                    alt={col.title}
                    className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                  />
                ) : i === 1 ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src="/store-templates/sample-apothecary.jpg"
                    alt={col.title}
                    className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500"
                  />
                ) : (
                  <StudioProductArt tone={col.tone} variant="atelier" index={2} />
                )}
              </div>
              <div className="p-5 flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-mono tracking-[0.2em] text-[#6B5B7B]">
                    CHAPTER {col.idx}
                  </span>
                  <h3 className="font-serif text-xl text-[#1F1E22] mt-0.5">
                    {col.title}
                  </h3>
                  <p className="text-xs text-[#645E58] mt-1 leading-relaxed">
                    {col.desc}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#6B5B7B] shrink-0 mt-1 group-hover:translate-x-1 transition-transform" />
              </div>
            </a>
          ))}
        </div>
      </section>

      {/* 6. Featured Catalog Grid (Frameless Gallery Cards) */}
      <section
        id={isPreview ? "preview-products" : "products"}
        className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-12 lg:py-16 space-y-8 scroll-mt-20"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DED6CA] pb-4">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#6B5B7B]">
              Catalog
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl text-[#1F1E22] mt-1">
              <InlineEditText
                value={productsHeading}
                placeholder="The Curated Edit"
                editable={editable}
                onChange={(v) => onFieldChange?.("products_heading", v)}
              />
            </h2>
          </div>
          <div className="flex items-center gap-3">
            {showingSamples && (
              <span className="text-[10px] font-mono uppercase tracking-wider px-2.5 py-1 rounded-[2px] bg-[#FEF9EC] border border-[#F2C14E] text-[#28282E]">
                Sample lookbook — add your products later
              </span>
            )}
            <span className="text-xs font-mono text-[#6E675F]">
              {displayProducts.length} pieces
            </span>
          </div>
        </div>

        {displayProducts.length === 0 ? (
          <div className="p-12 border border-dashed border-[#DED6CA] rounded-[2px] text-center text-xs font-mono text-[#6E675F]">
            No products listed yet. Add items from Manage Products to populate this gallery.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-12">
            {displayProducts.map((p, idx) => (
              <AtelierProductCard
                key={p.id}
                p={p}
                index={idx}
                interactiveOrders={interactiveOrders}
                cartHelpers={cartHelpers}
              />
            ))}
          </div>
        )}
      </section>

      {/* 7. Full-Bleed Split Story Band ("Our Craft") */}
      <section id="atelier-story" className="w-full bg-[#222127] text-[#FAF8F5] my-10">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-5 min-h-[340px] relative overflow-hidden">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/store-templates/sample-apothecary.jpg"
              alt="Our studio craft"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="lg:col-span-7 p-8 sm:p-12 lg:p-16 flex flex-col justify-center space-y-6">
            <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#F2C14E]">
              Our Philosophy
            </p>
            <h2 className="font-serif text-3xl sm:text-4xl leading-tight">
              “We believe everyday objects should feel calm, honest, and made to last.”
            </h2>
            <p className="text-sm text-white/75 leading-relaxed max-w-xl">
              At {storeName}, every product is sourced with intention and checked by hand before it leaves our shelves. No warehouse rush, no impersonal boxes — just real people sharing goods we love.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 pt-4 border-t border-white/15">
              <div>
                <p className="font-mono text-xs text-[#F2C14E]">01</p>
                <p className="font-serif text-lg mt-1">Ethically Sourced</p>
                <p className="text-xs text-white/65 mt-1">
                  Partnering directly with trusted makers and growers.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs text-[#F2C14E]">02</p>
                <p className="font-serif text-lg mt-1">Packed by Hand</p>
                <p className="text-xs text-white/65 mt-1">
                  Eco-conscious paper cushioning and neat gift presentation.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs text-[#F2C14E]">03</p>
                <p className="font-serif text-lg mt-1">Personal Support</p>
                <p className="text-xs text-white/65 mt-1">
                  Direct WhatsApp answers from our team before &amp; after purchase.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8. Customer Quotes Editorial Grid */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-14 space-y-8">
        <div className="text-center max-w-lg mx-auto space-y-2">
          <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#6B5B7B]">
            Kind Words
          </p>
          <h2 className="font-serif text-3xl text-[#1F1E22]">
            Loved by Our Community
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {ATELIER_REVIEWS.map((r) => (
            <div
              key={r.author}
              className="p-6 bg-white border border-[#DED6CA] rounded-[2px] flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Quote className="w-5 h-5 text-[#6B5B7B]/60" />
                  <div className="flex gap-0.5 text-[#DFAC37]">
                    {Array.from({ length: 5 }).map((_, s) => (
                      <Star key={s} className="w-3.5 h-3.5 fill-current" />
                    ))}
                  </div>
                </div>
                <p className="font-serif text-lg leading-relaxed text-[#1F1E22]">
                  “{r.quote}”
                </p>
              </div>
              <div className="flex items-center gap-3 pt-4 border-t border-[#ECE6DC]">
                <span className="w-8 h-8 rounded-full bg-[#F4F0F7] border border-[#6B5B7B]/30 text-[#6B5B7B] text-xs font-medium flex items-center justify-center">
                  {r.initials}
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#1F1E22]">{r.author}</p>
                  <p className="text-[10px] font-mono text-[#6E675F]">{r.role}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 9. 4-Tile Lookbook Mosaic */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-8 pb-14 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[#6B5B7B]">
            <Sparkles className="w-3.5 h-3.5" />
            <span>From the Studio Lookbook</span>
          </div>
          <span className="text-xs text-[#6E675F]">@{storeName.toLowerCase().replace(/[^a-z0-9]/g, "") || "ourstore"}</span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="aspect-square rounded-[2px] overflow-hidden border border-[#DED6CA]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/store-templates/sample-plant.jpg" alt="Studio look 1" className="w-full h-full object-cover" />
          </div>
          <div className="aspect-square rounded-[2px] overflow-hidden border border-[#DED6CA]">
            <StudioProductArt tone="ceramic" variant="atelier" index={1} />
          </div>
          <div className="aspect-square rounded-[2px] overflow-hidden border border-[#DED6CA]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/store-templates/sample-apothecary.jpg" alt="Studio look 3" className="w-full h-full object-cover" />
          </div>
          <div className="aspect-square rounded-[2px] overflow-hidden border border-[#DED6CA]">
            <StudioProductArt tone="gold" variant="atelier" index={2} />
          </div>
        </div>
      </section>

      {/* 10. Editorial FAQ Accordion */}
      <section id="atelier-faq" className="max-w-4xl w-full mx-auto px-4 sm:px-8 py-12 space-y-6">
        <div className="text-center space-y-1">
          <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-[#6B5B7B]">
            Questions
          </p>
          <h2 className="font-serif text-3xl text-[#1F1E22]">Good to Know</h2>
        </div>
        <div className="border-t border-[#DED6CA] divide-y divide-[#DED6CA]">
          {ATELIER_FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-4">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                >
                  <span className="font-serif text-lg text-[#1F1E22]">{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#6B5B7B] shrink-0 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="text-sm text-[#645E58] leading-relaxed pt-2.5 pr-8">
                    {item.a}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 11. Multi-Column Editorial Footer */}
      <footer className="mt-10 border-t border-[#DED6CA] bg-[#F2EDE6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-xs">
          <div className="space-y-3">
            <p className="font-serif text-2xl text-[#1F1E22]">{storeName}</p>
            <p className="text-[#645E58] leading-relaxed">
              Curated pieces, personal service, and thoughtful delivery from our shop straight to yours.
            </p>
          </div>
          <div className="space-y-2">
            <p className="font-mono uppercase tracking-[0.2em] text-[#6B5B7B] text-[10px]">
              Explore
            </p>
            <a href={anchorProducts} className="block text-[#4E4842] hover:text-[#1F1E22]">
              All Collections
            </a>
            <a href="#atelier-story" className="block text-[#4E4842] hover:text-[#1F1E22]">
              Our Story
            </a>
            <a href="#atelier-faq" className="block text-[#4E4842] hover:text-[#1F1E22]">
              Shipping &amp; FAQ
            </a>
          </div>
          <div className="space-y-2">
            <p className="font-mono uppercase tracking-[0.2em] text-[#6B5B7B] text-[10px]">
              Ordering
            </p>
            <p className="text-[#4E4842]">Cash on Delivery &amp; UPI Accepted</p>
            <p className="text-[#4E4842]">Mon – Sat, 9:30 AM – 8:00 PM</p>
            <p className="text-[#4E4842]">Complimentary gift notes available</p>
          </div>
          <div className="space-y-3">
            <p className="font-mono uppercase tracking-[0.2em] text-[#6B5B7B] text-[10px]">
              Need Help?
            </p>
            <p className="text-[#645E58]">
              Questions about sizing, delivery, or custom orders? Speak directly with us.
            </p>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-[2px] bg-[#28282E] hover:bg-[#3D3D47] text-[#FAF8F5] text-xs font-medium"
              >
                <MessageCircle className="w-3.5 h-3.5 text-[#F2C14E]" />
                <span>Chat on WhatsApp</span>
              </a>
            )}
          </div>
        </div>
        <div className="border-t border-[#DED6CA] py-4 px-4 text-center text-[11px] font-mono text-[#7A7168]">
          © 2026 {storeName} · Powered by Gluuu
        </div>
      </footer>
    </div>
  );
}
