"use client";

import React, { useRef, useState } from "react";
import { Camera, Loader2, Pencil } from "lucide-react";
import type { PublicStoreProduct, PublicStoreVariant } from "@/lib/store/store-math";

export type EditableStoreField =
  | "store_name"
  | "announcement_text"
  | "hero_title"
  | "hero_subtitle"
  | "primary_button_label"
  | "secondary_button_label"
  | "products_heading";

export interface CartHelpers {
  getQty: (itemId: string) => number;
  addItem: (p: PublicStoreProduct) => void;
  updateQty: (itemId: string, nextQty: number) => void;
}

export interface TemplateRendererProps {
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
  interactiveOrders: boolean;
  cartHelpers?: CartHelpers;
  waUrl: string | null;
  announcementText?: string | null;
  announcementEnabled?: boolean;
  editable?: boolean;
  onFieldChange?: (field: EditableStoreField, value: string) => void;
  onHeroUpload?: (file: File) => void;
  uploadingHero?: boolean;
}

export interface SampleRichProduct extends PublicStoreProduct {
  category: string;
  tag?: string;
  rating: string;
  reviews: number;
  artTone: "botanical" | "ceramic" | "amber" | "linen" | "stone" | "gold";
}

export const SAMPLE_RICH_PRODUCTS: SampleRichProduct[] = [
  {
    id: "sample-1",
    name: "Signature Botanical Set",
    unit: "set",
    pricePaise: 129900,
    priceFormatted: "₹1,299",
    imageUrl: "/store-templates/sample-plant.jpg",
    imageUrls: ["/store-templates/sample-plant.jpg"],
    description:
      "Hand-selected bestselling centerpiece set prepared fresh and wrapped for effortless gifting.",
    inStock: true,
    category: "Bestsellers",
    tag: "Bestseller",
    rating: "4.9",
    reviews: 128,
    artTone: "botanical",
  },
  {
    id: "sample-2",
    name: "Artisan Ribbed Vessel",
    unit: "pcs",
    pricePaise: 89900,
    priceFormatted: "₹899",
    imageUrl: "/store-templates/sample-apothecary.jpg",
    imageUrls: ["/store-templates/sample-apothecary.jpg"],
    description:
      "Matte textured finish crafted in small batches with timeless silhouette and sturdy base.",
    inStock: true,
    category: "New Arrivals",
    tag: "New",
    rating: "4.8",
    reviews: 64,
    artTone: "ceramic",
  },
  {
    id: "sample-3",
    name: "Warm Amber Duo Pack",
    unit: "pack",
    pricePaise: 159900,
    priceFormatted: "₹1,599",
    imageUrl: null,
    imageUrls: [],
    description:
      "Two complementary everyday essentials bundled together to save 20% over single pricing.",
    inStock: true,
    category: "Combos",
    tag: "Save 20%",
    rating: "5.0",
    reviews: 92,
    artTone: "amber",
  },
  {
    id: "sample-4",
    name: "Everyday Linen Bundle",
    unit: "bundle",
    pricePaise: 74900,
    priceFormatted: "₹749",
    imageUrl: null,
    imageUrls: [],
    description:
      "Soft natural weave designed for daily comfort, easy maintenance, and lasting quality.",
    inStock: true,
    category: "Essentials",
    rating: "4.7",
    reviews: 41,
    artTone: "linen",
  },
  {
    id: "sample-5",
    name: "Heritage Stone Edition",
    unit: "pcs",
    pricePaise: 199900,
    priceFormatted: "₹1,999",
    imageUrl: null,
    imageUrls: [],
    description:
      "Limited seasonal edition with reinforced packaging and priority doorstep delivery.",
    inStock: true,
    category: "Limited",
    tag: "Limited",
    rating: "4.9",
    reviews: 37,
    artTone: "stone",
  },
  {
    id: "sample-6",
    name: "Festive Reserve Box",
    unit: "box",
    pricePaise: 249900,
    priceFormatted: "₹2,499",
    imageUrl: null,
    imageUrls: [],
    description:
      "Complete celebration box featuring four curated favorites plus a handwritten gift card.",
    inStock: true,
    category: "Combos",
    tag: "Gift Pick",
    rating: "4.9",
    reviews: 156,
    artTone: "gold",
  },
];

export function useProductVariantState(p: PublicStoreProduct) {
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
      ) ??
      variants[0] ??
      null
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

  return {
    variants,
    optionNames,
    selectedOpts,
    setSelectedOpts,
    displayPrice,
    displayInStock,
    cartProduct,
  };
}

export function InlineEditText({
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
          className={`w-full bg-transparent resize-none border border-dashed border-transparent hover:border-[#F2C14E] focus:border-[#F2C14E] focus:bg-black/10 rounded-[2px] px-1 py-0.5 outline-none transition-colors ${className}`}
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
        style={{
          width: `${Math.max((value || placeholder).length + 1, 8)}ch`,
          maxWidth: "100%",
        }}
        className={`bg-transparent border border-dashed border-transparent hover:border-[#F2C14E] focus:border-[#F2C14E] focus:bg-black/10 rounded-[2px] px-1 py-0.5 outline-none transition-colors ${className}`}
      />
      <Pencil className="w-3 h-3 opacity-0 group-hover:opacity-80 text-[#F2C14E] shrink-0 ml-1 pointer-events-none" />
    </span>
  );
}

export function HeroUploadTrigger({
  hasImage,
  editable,
  uploading,
  onUpload,
  label,
  className = "",
}: {
  hasImage: boolean;
  editable?: boolean;
  uploading?: boolean;
  onUpload?: (file: File) => void;
  label?: string;
  className?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  if (!editable || !onUpload) return null;
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onUpload(file);
        }}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => inputRef.current?.click()}
        className={`px-3 py-1.5 rounded-[2px] bg-[#28282E]/90 hover:bg-[#28282E] text-white text-[11px] font-medium inline-flex items-center gap-1.5 border border-white/20 shadow cursor-pointer transition-colors ${className}`}
      >
        {uploading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
        ) : (
          <Camera className="w-3.5 h-3.5 text-[#F2C14E]" />
        )}
        <span>{label || (hasImage ? "Change photo" : "Upload photo")}</span>
      </button>
    </>
  );
}

/**
 * Editorial/Studio vector artwork shown in template previews and when a product
 * has no uploaded photo yet — gives each template a genuine art-directed look.
 */
export function StudioProductArt({
  tone,
  variant = "atelier",
  index = 0,
}: {
  tone: SampleRichProduct["artTone"];
  variant?: "atelier" | "bazaar" | "monolith";
  index?: number;
}) {
  const palettes: Record<
    SampleRichProduct["artTone"],
    { bg: string; shape1: string; shape2: string; accent: string; line: string }
  > = {
    botanical: {
      bg: variant === "monolith" ? "#1E2220" : "#EAE6DF",
      shape1: variant === "monolith" ? "#3D4F43" : "#7C8C76",
      shape2: variant === "monolith" ? "#2B352F" : "#C8BDAE",
      accent: "#F2C14E",
      line: variant === "monolith" ? "#8BA391" : "#4A5246",
    },
    ceramic: {
      bg: variant === "monolith" ? "#222026" : "#EEEAEF",
      shape1: variant === "monolith" ? "#544761" : "#6B5B7B",
      shape2: variant === "monolith" ? "#332E3B" : "#D6CEE0",
      accent: "#F2C14E",
      line: variant === "monolith" ? "#B9ABC7" : "#4D3F5C",
    },
    amber: {
      bg: variant === "monolith" ? "#26201A" : "#F3EADF",
      shape1: variant === "monolith" ? "#8A6533" : "#C48A3B",
      shape2: variant === "monolith" ? "#3C3126" : "#DEC7AC",
      accent: "#F2C14E",
      line: variant === "monolith" ? "#F2C14E" : "#7D5420",
    },
    linen: {
      bg: variant === "monolith" ? "#1F2024" : "#ECEAE6",
      shape1: variant === "monolith" ? "#5B5D66" : "#9E978B",
      shape2: variant === "monolith" ? "#2E3036" : "#D4CFC7",
      accent: "#F2C14E",
      line: variant === "monolith" ? "#C5C7D0" : "#645F55",
    },
    stone: {
      bg: variant === "monolith" ? "#1B1B20" : "#E5E3E8",
      shape1: variant === "monolith" ? "#4B4957" : "#5B5866",
      shape2: variant === "monolith" ? "#2A2933" : "#CFCBD6",
      accent: "#F2C14E",
      line: variant === "monolith" ? "#B2ADC0" : "#373440",
    },
    gold: {
      bg: variant === "monolith" ? "#242119" : "#F6EFE0",
      shape1: variant === "monolith" ? "#B8891B" : "#DFAC37",
      shape2: variant === "monolith" ? "#383121" : "#E6D5A9",
      accent: "#28282E",
      line: variant === "monolith" ? "#F2C14E" : "#7A5D12",
    },
  };

  const p = palettes[tone] ?? palettes.botanical;
  const motif = index % 3;

  return (
    <div
      className="w-full h-full relative overflow-hidden flex items-center justify-center"
      style={{ backgroundColor: p.bg }}
    >
      <svg
        viewBox="0 0 320 260"
        className="w-full h-full"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`g-${variant}-${tone}-${index}`} cx="50%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity={variant === "monolith" ? 0.14 : 0.45} />
            <stop offset="100%" stopColor="#000000" stopOpacity={variant === "monolith" ? 0.25 : 0.04} />
          </radialGradient>
        </defs>
        <rect width="320" height="260" fill={`url(#g-${variant}-${tone}-${index})`} />

        {/* Architectural subtle backdrop arch/grid */}
        {variant === "atelier" && (
          <path
            d="M72 260 L72 110 A88 88 0 0 1 248 110 L248 260 Z"
            fill={p.shape2}
            opacity="0.65"
          />
        )}
        {variant === "bazaar" && (
          <>
            <circle cx="255" cy="52" r="76" fill={p.shape2} opacity="0.55" />
            <rect x="28" y="198" width="264" height="36" fill={p.shape2} opacity="0.7" />
          </>
        )}
        {variant === "monolith" && (
          <>
            <line x1="0" y1="65" x2="320" y2="65" stroke={p.line} strokeOpacity="0.16" />
            <line x1="0" y1="195" x2="320" y2="195" stroke={p.line} strokeOpacity="0.16" />
            <line x1="80" y1="0" x2="80" y2="260" stroke={p.line} strokeOpacity="0.16" />
            <line x1="240" y1="0" x2="240" y2="260" stroke={p.line} strokeOpacity="0.16" />
            <rect x="96" y="186" width="128" height="20" fill={p.shape2} />
          </>
        )}

        {/* Distinct object silhouettes */}
        {motif === 0 && (
          <g>
            {/* Ceramic vessel + botanical stem */}
            <path d="M158 148 Q144 102 122 86" stroke={p.line} strokeWidth="2" fill="none" />
            <path d="M162 148 Q174 96 198 76" stroke={p.line} strokeWidth="2" fill="none" />
            <ellipse cx="122" cy="86" rx="18" ry="8" transform="rotate(-32 122 86)" fill={p.shape1} opacity="0.9" />
            <ellipse cx="198" cy="76" rx="16" ry="7" transform="rotate(28 198 76)" fill={p.shape1} opacity="0.85" />
            <ellipse cx="148" cy="108" rx="14" ry="6" transform="rotate(-22 148 108)" fill={p.shape1} />
            <ellipse cx="176" cy="100" rx="12" ry="6" transform="rotate(20 176 100)" fill={p.shape1} />
            <path
              d="M126 146 L194 146 L186 206 C185 212 135 212 134 206 Z"
              fill={p.shape1}
            />
            <rect x="122" y="138" width="76" height="10" rx="2" fill={p.line} opacity="0.85" />
            <rect x="132" y="168" width="56" height="2" fill={p.accent} opacity="0.8" />
          </g>
        )}

        {motif === 1 && (
          <g>
            {/* Minimalist apothecary bottle duo */}
            <rect x="108" y="106" width="54" height="100" rx="2" fill={p.shape1} />
            <rect x="123" y="88" width="24" height="18" fill={p.line} />
            <rect x="116" y="138" width="38" height="34" fill={p.bg} opacity="0.88" />
            <line x1="122" y1="150" x2="148" y2="150" stroke={p.line} strokeWidth="2" />
            <line x1="122" y1="158" x2="140" y2="158" stroke={p.line} strokeWidth="1.5" opacity="0.6" />
            <rect x="172" y="132" width="44" height="74" rx="2" fill={p.line} opacity="0.9" />
            <rect x="184" y="118" width="20" height="14" fill={p.accent} />
            <circle cx="194" cy="170" r="10" fill={p.bg} opacity="0.22" />
          </g>
        )}

        {motif === 2 && (
          <g>
            {/* Curated gift box + ribbon + accent disc */}
            <circle cx="204" cy="108" r="24" fill={p.accent} opacity="0.85" />
            <rect x="98" y="128" width="124" height="78" fill={p.shape1} />
            <rect x="92" y="116" width="136" height="18" fill={p.line} />
            <rect x="152" y="116" width="16" height="90" fill={p.accent} />
            <rect x="98" y="158" width="124" height="4" fill={p.accent} opacity="0.7" />
          </g>
        )}
      </svg>
    </div>
  );
}

export function HeroEditorialArt({
  variant,
}: {
  variant: "atelier" | "bazaar" | "monolith";
}) {
  if (variant === "atelier") {
    return (
      <div className="w-full h-full bg-[#E9E2D7] relative overflow-hidden">
        <svg viewBox="0 0 600 720" className="w-full h-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="at-sun" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FAF5EC" />
              <stop offset="100%" stopColor="#DDD2C2" />
            </linearGradient>
          </defs>
          <rect width="600" height="720" fill="url(#at-sun)" />
          {/* Warm sunlight diagonal beam */}
          <polygon points="0,0 380,0 600,480 600,720 140,720" fill="#FFFFFF" opacity="0.28" />
          {/* Architectural alcove arch */}
          <path d="M110 660 L110 220 A190 190 0 0 1 490 220 L490 660 Z" fill="#C9BEB0" opacity="0.45" />
          <path d="M150 660 L150 250 A150 150 0 0 1 450 250 L450 660 Z" fill="#FAF8F5" opacity="0.7" />
          {/* Table surface */}
          <rect x="0" y="545" width="600" height="175" fill="#B5A492" opacity="0.45" />
          <line x1="0" y1="545" x2="600" y2="545" stroke="#8C7B6A" strokeWidth="1.5" opacity="0.5" />
          {/* Botanical branch */}
          <path d="M310 410 Q285 260 210 155" stroke="#4D5447" strokeWidth="3.5" fill="none" />
          <path d="M315 410 Q360 280 425 200" stroke="#4D5447" strokeWidth="3" fill="none" />
          <path d="M312 365 Q300 225 328 118" stroke="#4D5447" strokeWidth="2.5" fill="none" />
          <ellipse cx="212" cy="160" rx="38" ry="14" transform="rotate(-38 212 160)" fill="#6C7A62" />
          <ellipse cx="255" cy="212" rx="34" ry="13" transform="rotate(-18 255 212)" fill="#7E8E73" />
          <ellipse cx="282" cy="272" rx="30" ry="12" transform="rotate(-48 282 272)" fill="#5E6D55" />
          <ellipse cx="422" cy="202" rx="34" ry="13" transform="rotate(32 422 202)" fill="#6C7A62" />
          <ellipse cx="382" cy="252" rx="30" ry="12" transform="rotate(14 382 252)" fill="#88987C" />
          <ellipse cx="328" cy="122" rx="28" ry="12" transform="rotate(-70 328 122)" fill="#7E8E73" />
          <ellipse cx="348" cy="176" rx="26" ry="11" transform="rotate(42 348 176)" fill="#5E6D55" />
          {/* Tall terracotta planter */}
          <path d="M235 405 L385 405 L365 572 C363 582 257 582 255 572 Z" fill="#6B5B7B" opacity="0.88" />
          <rect x="228" y="392" width="164" height="16" fill="#4D3F5C" />
          <line x1="244" y1="455" x2="376" y2="455" stroke="#F2C14E" strokeWidth="2" opacity="0.7" />
          {/* Companion ceramic bowl */}
          <path d="M126 520 L226 520 L214 585 C212 592 140 592 138 585 Z" fill="#D5C8B8" />
          <ellipse cx="176" cy="520" rx="50" ry="9" fill="#BFAEA0" />
          {/* Stacked books & candle */}
          <rect x="405" y="542" width="110" height="22" fill="#28282E" />
          <rect x="415" y="522" width="94" height="20" fill="#F4F0F7" stroke="#6B5B7B" strokeWidth="1" />
          <rect x="442" y="476" width="38" height="46" fill="#F2C14E" opacity="0.92" />
          <line x1="461" y1="464" x2="461" y2="476" stroke="#28282E" strokeWidth="2" />
          <circle cx="461" cy="458" r="5" fill="#DFAC37" />
        </svg>
      </div>
    );
  }

  if (variant === "monolith") {
    return (
      <div className="w-full h-full bg-[#111115] relative overflow-hidden">
        <svg viewBox="0 0 1200 620" className="w-full h-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <radialGradient id="mono-glow" cx="50%" cy="46%" r="52%">
              <stop offset="0%" stopColor="#F2C14E" stopOpacity="0.24" />
              <stop offset="48%" stopColor="#6B5B7B" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#0E0E12" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width="1200" height="620" fill="#111115" />
          <rect width="1200" height="620" fill="url(#mono-glow)" />
          {/* Precision grid */}
          {[150, 300, 450, 600, 750, 900, 1050].map((x) => (
            <line key={x} x1={x} y1="0" x2={x} y2="620" stroke="#FFFFFF" strokeOpacity="0.05" />
          ))}
          {[155, 310, 465].map((y) => (
            <line key={y} x1="0" y1={y} x2="1200" y2={y} stroke="#FFFFFF" strokeOpacity="0.05" />
          ))}
          {/* Concentric studio halo */}
          <circle cx="600" cy="300" r="220" fill="none" stroke="#F2C14E" strokeOpacity="0.22" strokeWidth="1" />
          <circle cx="600" cy="300" r="165" fill="none" stroke="#FFFFFF" strokeOpacity="0.08" strokeDasharray="4 6" />
          {/* Pedestal + monolith sculpture */}
          <rect x="380" y="455" width="440" height="44" fill="#1D1C22" stroke="#373440" />
          <rect x="435" y="425" width="330" height="30" fill="#25242C" stroke="#4B4756" />
          {/* Center matte black monolith block */}
          <rect x="520" y="138" width="160" height="288" fill="#1B1A20" stroke="#524F5E" strokeWidth="1.5" />
          <rect x="536" y="154" width="128" height="256" fill="#141418" />
          {/* Brushed gold architectural bar */}
          <rect x="588" y="196" width="24" height="172" fill="#F2C14E" opacity="0.95" />
          {/* Flanking floating cylinders */}
          <rect x="355" y="295" width="90" height="130" fill="#222127" stroke="#6B5B7B" strokeOpacity="0.6" />
          <rect x="355" y="295" width="90" height="6" fill="#6B5B7B" />
          <rect x="755" y="255" width="90" height="170" fill="#222127" stroke="#373440" />
          <circle cx="800" cy="310" r="24" fill="none" stroke="#F2C14E" strokeWidth="2" opacity="0.85" />
          {/* Reticle corner marks */}
          <path d="M60 80 L60 50 L90 50" stroke="#F2C14E" strokeWidth="1.5" fill="none" opacity="0.7" />
          <path d="M1140 80 L1140 50 L1110 50" stroke="#F2C14E" strokeWidth="1.5" fill="none" opacity="0.7" />
          <path d="M60 540 L60 570 L90 570" stroke="#F2C14E" strokeWidth="1.5" fill="none" opacity="0.7" />
          <path d="M1140 540 L1140 570 L1110 570" stroke="#F2C14E" strokeWidth="1.5" fill="none" opacity="0.7" />
        </svg>
      </div>
    );
  }

  // Bazaar vibrant backdrop
  return (
    <div className="w-full h-full bg-[#24232A] relative overflow-hidden">
      <svg viewBox="0 0 800 500" className="w-full h-full" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id="bz-glow" cx="72%" cy="38%" r="55%">
            <stop offset="0%" stopColor="#F2C14E" stopOpacity="0.32" />
            <stop offset="55%" stopColor="#6B5B7B" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#1B1A20" stopOpacity="0" />
          </radialGradient>
        </defs>
        <rect width="800" height="500" fill="#212027" />
        <rect width="800" height="500" fill="url(#bz-glow)" />
        <circle cx="630" cy="180" r="190" fill="#6B5B7B" opacity="0.18" />
        <circle cx="660" cy="240" r="115" fill="#F2C14E" opacity="0.15" />
        {/* Stylized counter & curated crates */}
        <rect x="440" y="340" width="320" height="120" fill="#2D2C35" stroke="#454350" />
        <rect x="470" y="232" width="110" height="108" fill="#6B5B7B" opacity="0.85" />
        <rect x="488" y="250" width="74" height="22" fill="#F4F0F7" opacity="0.2" />
        <rect x="595" y="185" width="130" height="155" fill="#F2C14E" opacity="0.92" />
        <rect x="615" y="212" width="90" height="10" fill="#28282E" opacity="0.25" />
        <rect x="615" y="232" width="60" height="8" fill="#28282E" opacity="0.2" />
        <circle cx="525" cy="192" r="36" fill="#D5C9E2" opacity="0.85" />
        <rect x="515" y="142" width="20" height="18" fill="#F2C14E" />
      </svg>
    </div>
  );
}
