export type StoreType =
  | "general"
  | "apparel"
  | "grocery"
  | "electronics"
  | "hardware"
  | "jewellery"
  | "bookstore";

export interface StoreTypeDefinition {
  id: StoreType;
  label: string;
  shortLabel: string;
  description: string;
  badge: string;
}

export const STORE_TYPES: readonly StoreTypeDefinition[] = [
  {
    id: "general",
    label: "General Store",
    shortLabel: "General",
    description: "Standard retail billing, stock & accounting",
    badge: "Active",
  },
  {
    id: "apparel",
    label: "Apparel & Footwear",
    shortLabel: "Apparel",
    description: "Size/color matrix, exchanges & fashion tags",
    badge: "Active",
  },
  {
    id: "grocery",
    label: "Grocery & Kirana",
    shortLabel: "Grocery",
    description: "Loose weights, MRP cap, batch/expiry & khata",
    badge: "Active",
  },
  {
    id: "electronics",
    label: "Electronics & Mobile",
    shortLabel: "Electronics",
    description: "IMEI/Serial tracking, warranty, repairs & trade-in",
    badge: "Active",
  },
  {
    id: "hardware",
    label: "Hardware & Building",
    shortLabel: "Hardware",
    description: "Box/sq.ft calculator, contractors & site dispatch",
    badge: "Active",
  },
  {
    id: "jewellery",
    label: "Jewellery & Gold",
    shortLabel: "Jewellery",
    description: "Gold rates, purity/HUID, making & old gold exchange",
    badge: "Active",
  },
  {
    id: "bookstore",
    label: "Bookstore & Gifts",
    shortLabel: "Bookstore",
    description: "ISBN/Author, gift wrap & gift vouchers",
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
  return "general";
}

export function getStoreTypeMeta(storeType: StoreType): StoreTypeDefinition {
  return STORE_TYPES.find((s) => s.id === storeType) ?? STORE_TYPES[0];
}
