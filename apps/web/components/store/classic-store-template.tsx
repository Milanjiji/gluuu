import React from "react";
import { MessageCircle, Minus, Package, Plus } from "lucide-react";
import {
  buildStoreWhatsAppUrl,
  type PublicStoreProduct,
} from "@/lib/store/store-math";
import { PublicStoreInteractive } from "@/components/store/public-store-cart";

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
              <article
                key={p.id}
                className="border border-[#E3E0E8] bg-white rounded-[2px] overflow-hidden flex flex-col"
              >
                <div className="aspect-[4/3] w-full bg-[#F4F0F7] flex items-center justify-center overflow-hidden relative">
                  {p.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Package className="w-8 h-8 text-[#6B5B7B]/40" />
                  )}
                  {!p.inStock ? (
                    <span className="absolute top-2 right-2 px-2 py-0.5 text-[11px] font-medium rounded-[2px] bg-[#28282E] text-[#F2C14E]">
                      Out of stock
                    </span>
                  ) : null}
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-[#28282E]">{p.name}</h3>
                    {p.description ? (
                      <p className="text-xs text-[#555562] leading-relaxed line-clamp-3">
                        {p.description}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <p className="text-sm font-semibold text-[#6B5B7B] font-mono">
                      {p.priceFormatted}
                    </p>
                    {interactiveOrders && cartHelpers ? (
                      !p.inStock ? (
                        <span className="text-[11px] font-medium text-[#8E7D9F]">
                          Unavailable
                        </span>
                      ) : cartHelpers.getQty(p.id) > 0 ? (
                        <div className="inline-flex items-center border border-[#6B5B7B] rounded-[2px] bg-[#F4F0F7]">
                          <button
                            type="button"
                            onClick={() =>
                              cartHelpers.updateQty(p.id, cartHelpers.getQty(p.id) - 1)
                            }
                            className="px-2 py-1 text-[#28282E] hover:bg-[#6B5B7B]/10 cursor-pointer"
                            aria-label={`Remove one ${p.name}`}
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2 text-xs font-mono font-semibold text-[#28282E]">
                            {cartHelpers.getQty(p.id)}
                          </span>
                          <button
                            type="button"
                            onClick={() => cartHelpers.addItem(p)}
                            className="px-2 py-1 text-[#28282E] hover:bg-[#6B5B7B]/10 cursor-pointer"
                            aria-label={`Add one ${p.name}`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => cartHelpers.addItem(p)}
                          className="px-3 py-1.5 rounded-[2px] bg-[#F2C14E] hover:bg-[#DFAC37] text-[#28282E] text-xs font-medium cursor-pointer transition-colors"
                        >
                          Add to cart
                        </button>
                      )
                    ) : null}
                  </div>
                </div>
              </article>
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
