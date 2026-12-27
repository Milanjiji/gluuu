export type StoreSector =
  | "retail"
  | "food"
  | "healthcare"
  | "services"
  | "wholesale"
  | "exim"
  | "manufacturing"
  | "education";

export type StoreType =
  | "general"
  | "apparel"
  | "grocery"
  | "electronics"
  | "hardware"
  | "jewellery"
  | "bookstore"
  | "restaurant"
  | "bakery"
  | "catering"
  | "hotel"
  | "pharmacy"
  | "clinic"
  | "services"
  | "garage"
  | "realestate"
  | "wholesale"
  | "exim"
  | "logistics"
  | "manufacturing"
  | "education";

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
  { id: "wholesale", label: "Wholesale & Distribution" },
  { id: "manufacturing", label: "Manufacturing & Assembly" },
  { id: "education", label: "Education & Non-Profit" },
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
    id: "bakery",
    sector: "food",
    label: "Bakeries & Sweet Shops",
    shortLabel: "Bakery",
    description: "Cake pre-orders, sweet boxes & fresh batches",
    badge: "Active",
  },
  {
    id: "catering",
    sector: "food",
    label: "Cloud Kitchens & Catering",
    shortLabel: "Catering",
    description: "Event catering quotes & ingredient recipe BOM",
    badge: "Active",
  },
  {
    id: "hotel",
    sector: "food",
    label: "Hotels, Resorts & Homestays",
    shortLabel: "Hotels",
    description: "Rooms, check-in/out, housekeeping & guest folios",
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
    id: "clinic",
    sector: "healthcare",
    label: "Clinics & Diagnostic Labs",
    shortLabel: "Clinic / Lab",
    description: "OPD queue, prescriptions, lab orders & test reports",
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
  {
    id: "garage",
    sector: "services",
    label: "Auto Garages & Workshops",
    shortLabel: "Auto Garage",
    description: "Vehicle reg, odometer, job cards & spares + labour",
    badge: "Active",
  },
  {
    id: "realestate",
    sector: "services",
    label: "Real Estate & Property Rentals",
    shortLabel: "Real Estate",
    description: "Units, tenant leases, deposits & monthly rent billing",
    badge: "Active",
  },
  {
    id: "wholesale",
    sector: "wholesale",
    label: "Wholesale & Distribution",
    shortLabel: "Wholesale",
    description: "Wholesale pricing, route beats & dealer credit",
    badge: "Active",
  },
  {
    id: "exim",
    sector: "wholesale",
    label: "Import / Export (EXIM)",
    shortLabel: "Import/Export",
    description: "Multi-currency, IEC/LUT, shipping bills & customs",
    badge: "Active",
  },
  {
    id: "logistics",
    sector: "wholesale",
    label: "Logistics & Transport",
    shortLabel: "Logistics",
    description: "LR/Bilty waybills, fleet trips, E-Way bill & freight",
    badge: "Active",
  },
  {
    id: "manufacturing",
    sector: "manufacturing",
    label: "Small Manufacturing & Assembly",
    shortLabel: "Manufacturing",
    description: "Raw-to-finished BOM, production batches & unit costing",
    badge: "Active",
  },
  {
    id: "education",
    sector: "education",
    label: "Schools, Coaching & Charities",
    shortLabel: "Education / NGO",
    description: "Student fee receipts, installment dues & 80G donor receipts",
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
  if (sector === "bakery") return "bakery";
  if (sector === "catering") return "catering";
  if (sector === "hotel") return "hotel";
  if (sector === "pharmacy" || sector === "healthcare") return "pharmacy";
  if (sector === "clinic") return "clinic";
  if (sector === "services") return "services";
  if (sector === "garage") return "garage";
  if (sector === "realestate") return "realestate";
  if (sector === "wholesale") return "wholesale";
  if (sector === "exim") return "exim";
  if (sector === "logistics") return "logistics";
  if (sector === "manufacturing") return "manufacturing";
  if (sector === "education") return "education";
  return "general";
}

export function getStoreTypeMeta(storeType: StoreType): StoreTypeDefinition {
  return STORE_TYPES.find((s) => s.id === storeType) ?? STORE_TYPES[0];
}
