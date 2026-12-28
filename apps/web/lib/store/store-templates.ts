export type StoreTemplateId = "editorial" | "fresh" | "minimal" | "festive";

export interface StoreTemplateMeta {
  id: StoreTemplateId;
  name: string;
  tagline: string;
  badge: string;
  bestFor: string;
  pageBg: string;
  headerBg: string;
  headerText: string;
  heroBg: string;
  heroText: string;
  heroSubtext: string;
  accentBg: string;
  accentText: string;
  secondaryBtnBg: string;
  secondaryBtnText: string;
  cardBg: string;
  cardBorder: string;
  headingText: string;
  mutedText: string;
  trustBg: string;
  layoutVariant: "split" | "centered";
}

export const STORE_TEMPLATES: StoreTemplateMeta[] = [
  {
    id: "editorial",
    name: "Editorial Boutique",
    tagline: "Refined split hero with framed product spotlight & trust bar",
    badge: "Most Popular",
    bestFor: "Fashion, Jewellery, Gifts & Boutiques",
    pageBg: "bg-[#F8F7F9]",
    headerBg: "bg-white",
    headerText: "text-[#28282E]",
    heroBg: "bg-[#F4F0F7]",
    heroText: "text-[#28282E]",
    heroSubtext: "text-[#555562]",
    accentBg: "bg-[#6B5B7B] hover:bg-[#8E7D9F]",
    accentText: "text-white",
    secondaryBtnBg: "bg-white hover:bg-[#F4F0F7] border border-[#6B5B7B]/40",
    secondaryBtnText: "text-[#28282E]",
    cardBg: "bg-white",
    cardBorder: "border-[#E3E0E8]",
    headingText: "text-[#28282E]",
    mutedText: "text-[#6B5B7B]",
    trustBg: "bg-white",
    layoutVariant: "split",
  },
  {
    id: "fresh",
    name: "Fresh Market",
    tagline: "Crisp dark-header storefront with bold Gold call-to-action",
    badge: "High Converting",
    bestFor: "Grocery, Bakery, Food & Everyday Retail",
    pageBg: "bg-[#F8F7F9]",
    headerBg: "bg-[#28282E]",
    headerText: "text-white",
    heroBg: "bg-[#28282E]",
    heroText: "text-white",
    heroSubtext: "text-white/80",
    accentBg: "bg-[#F2C14E] hover:bg-[#DFAC37]",
    accentText: "text-[#28282E]",
    secondaryBtnBg: "bg-[#6B5B7B] hover:bg-[#8E7D9F]",
    secondaryBtnText: "text-white",
    cardBg: "bg-white",
    cardBorder: "border-[#E3E0E8]",
    headingText: "text-[#28282E]",
    mutedText: "text-[#6C6877]",
    trustBg: "bg-[#FEF9EC]",
    layoutVariant: "split",
  },
  {
    id: "minimal",
    name: "Studio Minimal",
    tagline: "Clean gallery canvas with generous whitespace & sharp borders",
    badge: "Clean & Modern",
    bestFor: "Electronics, Books, Home Decor & Studios",
    pageBg: "bg-white",
    headerBg: "bg-white",
    headerText: "text-[#28282E]",
    heroBg: "bg-[#19181D]",
    heroText: "text-white",
    heroSubtext: "text-white/75",
    accentBg: "bg-[#F2C14E] hover:bg-[#DFAC37]",
    accentText: "text-[#28282E]",
    secondaryBtnBg: "bg-white/10 hover:bg-white/20 border border-white/25",
    secondaryBtnText: "text-white",
    cardBg: "bg-[#F8F7F9]",
    cardBorder: "border-[#E3E0E8]",
    headingText: "text-[#28282E]",
    mutedText: "text-[#6C6877]",
    trustBg: "bg-[#F8F7F9]",
    layoutVariant: "centered",
  },
  {
    id: "festive",
    name: "Festive Showcase",
    tagline: "Warm spotlight banner & vibrant offer styling for campaigns",
    badge: "Promo Ready",
    bestFor: "Seasonal Sales, Wholesale & Special Offers",
    pageBg: "bg-[#FEF9EC]/45",
    headerBg: "bg-[#28282E]",
    headerText: "text-[#F2C14E]",
    heroBg: "bg-gradient-to-br from-[#28282E] via-[#2C2535] to-[#19181D]",
    heroText: "text-white",
    heroSubtext: "text-[#F4F0F7]/85",
    accentBg: "bg-[#F2C14E] hover:bg-[#DFAC37]",
    accentText: "text-[#28282E]",
    secondaryBtnBg: "bg-[#6B5B7B] hover:bg-[#8E7D9F]",
    secondaryBtnText: "text-white",
    cardBg: "bg-white",
    cardBorder: "border-[#E3E0E8]",
    headingText: "text-[#28282E]",
    mutedText: "text-[#6B5B7B]",
    trustBg: "bg-white",
    layoutVariant: "split",
  },
];

export function getStoreTemplateMeta(id?: string | null): StoreTemplateMeta {
  return STORE_TEMPLATES.find((t) => t.id === id) ?? STORE_TEMPLATES[0];
}
