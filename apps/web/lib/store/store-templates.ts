export type StoreTemplateId = "atelier" | "bazaar" | "monolith";

export interface StoreTemplateMeta {
  id: StoreTemplateId;
  name: string;
  tagline: string;
  badge: string;
  bestFor: string;
  styleTag: string;
  defaultHeroTitle: string;
  defaultHeroSubtitle: string;
  defaultPrimaryBtn: string;
  defaultSecondaryBtn: string;
  defaultProductsHeading: string;
  defaultAnnouncement: string;
  layoutPreviewColor: string;
}

export const STORE_TEMPLATES: StoreTemplateMeta[] = [
  {
    id: "atelier",
    name: "Atelier Magazine",
    tagline:
      "Warm editorial lookbook with serif typography, asymmetric collage hero, story chapters, curated collections & lookbook mosaic.",
    badge: "Editorial Lookbook",
    bestFor: "Boutiques, Gardens, Gifts, Home Decor & Artisan Brands",
    styleTag: "Airy · Serif · Storytelling",
    defaultHeroTitle: "Thoughtfully curated goods for everyday living",
    defaultHeroSubtitle:
      "Small-batch favorites crafted with care, wrapped beautifully, and delivered straight from our shop to your door.",
    defaultPrimaryBtn: "Explore Collection",
    defaultSecondaryBtn: "Chat on WhatsApp",
    defaultProductsHeading: "The Curated Edit",
    defaultAnnouncement: "Complimentary gift wrapping on every order this week",
    layoutPreviewColor: "#FAF8F5",
  },
  {
    id: "bazaar",
    name: "Market Bazaar",
    tagline:
      "High-converting modern commerce with live search bar, category chips, bento promo hero, 4-column catalog, weekly deal spotlight & step flow.",
    badge: "Conversion Engine",
    bestFor: "Grocery, Retail, Bakery, Daily Essentials & D2C Stores",
    styleTag: "Energetic · Searchable · Bento Grid",
    defaultHeroTitle: "Fresh picks, combo deals & same-day dispatch",
    defaultHeroSubtitle:
      "Browse our full catalog, pick your favorites, and check out online or directly over WhatsApp in under a minute.",
    defaultPrimaryBtn: "Shop All Deals",
    defaultSecondaryBtn: "Order on WhatsApp",
    defaultProductsHeading: "Trending Right Now",
    defaultAnnouncement: "Free local delivery on orders above ₹999 • Cash on Delivery available",
    layoutPreviewColor: "#F8F7F9",
  },
  {
    id: "monolith",
    name: "Monolith Showcase",
    tagline:
      "Bold dark-first architectural gallery with full-bleed showcase hero, oversized typography, split horizontal product cards & comparison table.",
    badge: "Dark Flagship",
    bestFor: "Electronics, Premium Studios, Hardware, Watches & Flagship Launches",
    styleTag: "Dark · Architectural · Swiss Grid",
    defaultHeroTitle: "Crafted for those who notice every detail",
    defaultHeroSubtitle:
      "Explore our flagship lineup — transparent specs, verified quality checks, and direct concierge support.",
    defaultPrimaryBtn: "View Lineup",
    defaultSecondaryBtn: "Talk to Concierge",
    defaultProductsHeading: "Flagship Catalog",
    defaultAnnouncement: "Direct store pricing — authentic warranty & express dispatch",
    layoutPreviewColor: "#141418",
  },
];

const LEGACY_MAP: Record<string, StoreTemplateId> = {
  editorial: "atelier",
  fresh: "bazaar",
  minimal: "monolith",
  festive: "bazaar",
};

export function normalizeStoreTemplateId(id?: string | null): StoreTemplateId {
  if (!id) return "atelier";
  if (id === "atelier" || id === "bazaar" || id === "monolith") return id;
  return LEGACY_MAP[id] ?? "atelier";
}

export function getStoreTemplateMeta(id?: string | null): StoreTemplateMeta {
  const normalized = normalizeStoreTemplateId(id);
  return STORE_TEMPLATES.find((t) => t.id === normalized) ?? STORE_TEMPLATES[0];
}
