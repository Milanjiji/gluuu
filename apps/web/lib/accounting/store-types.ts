export type StoreType = "general" | "apparel";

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
    badge: "Building",
  },
];

export function normalizeStoreType(sector?: string | null): StoreType {
  if (sector === "apparel") return "apparel";
  return "general";
}

export function getStoreTypeMeta(storeType: StoreType): StoreTypeDefinition {
  return STORE_TYPES.find((s) => s.id === storeType) ?? STORE_TYPES[0];
}
