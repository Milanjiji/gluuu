"use client";

import React, { useState } from "react";
import { MessageCircle, Minus, Plus } from "lucide-react";
import {
  buildStoreWhatsAppUrl,
  type PublicStoreProduct,
  type PublicStoreVariant,
} from "@/lib/store/store-math";
import { PublicStoreInteractive } from "@/components/store/public-store-cart";
import { ProductImageGallery } from "@/components/store/product-image-gallery";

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
}: ClassicStoreTemplateProps) {
  const waUrl = buildStoreWhatsAppUrl(whatsappNumber, storeName);
  const interactiveOrders = Boolean(ordersEnabled && !isPreview && slug);

  const renderPage = (cartHelpers?: {
    getQty: (itemId: string) => number;
    addItem: (p: PublicStoreProduct) => void;
    updateQty: (itemId: string, nextQty: number) => void;
  }) => (
    <div className="min-h-screen flex flex-col bg-[#F8F7F9] text-[#28282E]">
      {/* Hero */}
      <section className="relative w-full min-h-[340px] sm:min-h-[420px] flex items-center justify-center overflow-hidden bg-[#28282E] text-white">
        {heroImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={heroImageUrl}
            alt={storeName}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : null}
        <div className="absolute inset-0 bg-[#19181D]/65" />
        <div className="relative z-10 max-w-2xl mx-auto px-4 py-14 text-center space-y-5">
          <p className="text-xs font-mono uppercase tracking-widest text-[#F2C14E]">
            {storeName}
          </p>
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
            {heroTitle || "Welcome"}
          </h1>
          {heroSubtitle ? (
            <p className="text-sm sm:text-base text-white/85 max-w-xl mx-auto leading-relaxed">
              {heroSubtitle}
            </p>
          ) : null}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <a
              href={isPreview ? "#preview-products" : "#products"}
              className="px-5 py-2.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs sm:text-sm font-medium transition-colors"
            >
              {primaryButtonLabel || "See products"}
            </a>
            {waUrl ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-[2px] bg-[#6B5B7B] hover:bg-[#8E7D9F] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-2 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{secondaryButtonLabel || "Chat on WhatsApp"}</span>
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {/* Products */}
      <section
        id={isPreview ? "preview-products" : "products"}
        className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 space-y-6 scroll-mt-6"
      >
        <div className="flex items-center justify-between border-b border-[#E3E0E8] pb-3">
          <h2 className="text-lg sm:text-xl font-semibold text-[#28282E]">
            {productsHeading || "Our products"}
          </h2>
          <span className="text-xs font-mono text-[#6B5B7B]">
            {products.length} {products.length === 1 ? "item" : "items"}
          </span>
        </div>

        {products.length === 0 ? (
          <div className="p-8 border border-[#E3E0E8] bg-white rounded-[2px] text-center text-xs text-[#6B5B7B]">
            No products are listed yet.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {products.map((p) => (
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
        {storeName}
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
