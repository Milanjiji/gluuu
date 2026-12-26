export type StoreSector = "retail" | "food" | "healthcare" | "services";

export type StoreType =
  | "general"
  | "apparel"
  | "grocery"
  | "electronics"
  | "hardware"
  | "jewellery"
  | "bookstore"
  | "restaurant"
  | "pharmacy"
  | "services";

export interface StoreSectorDefinition {
  id: StoreSector;
  label: string;
}

export interface StoreTypeDefinition {
  id: StoreType;
  sector: StoreSector;
  label: string;
  shortLabel: string;
  description: string;
  badge: string;
}

export const STORE_SECTORS: readonly StoreSectorDefinition[] = [
  { id: "retail", label: "Retail & Consumer" },
  { id: "food", label: "Food & Hospitality" },
  { id: "healthcare", label: "Healthcare & Pharmacy" },
  { id: "services", label: "Services & Salons" },
];

export const STORE_TYPES: readonly StoreTypeDefinition[] = [
  {
    id: "general",
    sector: "retail",
    label: "General Store",
    shortLabel: "General",
    description: "Standard retail billing, stock & accounting",
    badge: "Active",
  },
  {
    id: "apparel",
    sector: "retail",
    label: "Apparel & Footwear",
    shortLabel: "Apparel",
    description: "Size/color matrix, exchanges & fashion tags",
    badge: "Active",
  },
  {
    id: "grocery",
    sector: "retail",
    label: "Grocery & Kirana",
    shortLabel: "Grocery",
    description: "Loose weights, MRP cap, batch/expiry & khata",
    badge: "Active",
  },
  {
    id: "electronics",
    sector: "retail",
    label: "Electronics & Mobile",
    shortLabel: "Electronics",
    description: "IMEI/Serial tracking, warranty, repairs & trade-in",
    badge: "Active",
  },
  {
    id: "hardware",
    sector: "retail",
    label: "Hardware & Building",
    shortLabel: "Hardware",
    description: "Box/sq.ft calculator, contractors & site dispatch",
    badge: "Active",
  },
  {
    id: "jewellery",
    sector: "retail",
    label: "Jewellery & Gold",
    shortLabel: "Jewellery",
    description: "Gold rates, purity/HUID, making & old gold exchange",
    badge: "Active",
  },
  {
    id: "bookstore",
    sector: "retail",
    label: "Bookstore & Gifts",
    shortLabel: "Bookstore",
    description: "ISBN/Author, gift wrap & gift vouchers",
    badge: "Active",
  },
  {
    id: "restaurant",
    sector: "food",
    label: "Cafe & Restaurant",
    shortLabel: "Restaurant",
    description: "Tables, KOT kitchen slips & dine-in/takeaway",
    badge: "Active",
  },
  {
    id: "pharmacy",
    sector: "healthcare",
    label: "Pharmacy & Medical",
    shortLabel: "Pharmacy",
    description: "Schedule H Rx log, FEFO batch/expiry & doctor bills",
    badge: "Active",
  },
  {
    id: "services",
    sector: "services",
    label: "Salons, Agencies & Repair",
    shortLabel: "Services",
    description: "Appointments, job cards & staff revenue tracking",
    badge: "Active",
  },
];

export function normalizeStoreType(sector?: string | null): StoreType {
  if (sector === "apparel") return "apparel";
  if (sector === "grocery") return "grocery";
  if (sector === "electronics") return "electronics";
  if (sector === "hardware") return "hardware";
  if (sector === "jewellery") return "jewellery";
  if (sector === "bookstore") return "bookstore";
  if (sector === "restaurant" || sector === "food") return "restaurant";
  if (sector === "pharmacy" || sector === "healthcare") return "pharmacy";
  if (sector === "services") return "services";
  return "general";
}

export function getStoreTypeMeta(storeType: StoreType): StoreTypeDefinition {
  return STORE_TYPES.find((s) => s.id === storeType) ?? STORE_TYPES[0];
}
