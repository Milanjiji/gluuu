export interface FeaturePermission {
  read: boolean;
  write: boolean;
  delete: boolean;
}

export type PermissionMap = Record<string, FeaturePermission>;

export const PERMISSION_FEATURES = [
  { key: "dashboard", label: "Dashboard & Overview" },
  { key: "invoices", label: "Invoices & Sales Orders" },
  { key: "estimates", label: "Estimates & Quotes" },
  { key: "credit_notes", label: "Credit Notes" },
  { key: "bills", label: "Bills & Purchase Orders" },
  { key: "vendor_credits", label: "Vendor Credits" },
  { key: "expenses", label: "Expenses" },
  { key: "payments", label: "Payments & Receipts" },
  { key: "banking", label: "Banking & Reconciliation" },
  { key: "accounts", label: "Chart of Accounts & Balances" },
  { key: "journal", label: "Journal, Day Book & Registers" },
  { key: "items", label: "Items, Stock & Labels" },
  { key: "customers", label: "Customers, Vendors & Statements" },
  { key: "reports", label: "Financial Reports" },
  { key: "gst", label: "GST & Tax Reports" },
  { key: "pos", label: "Point of Sale (POS)" },
  { key: "store", label: "Online Store & Orders" },
  { key: "whatsapp", label: "WhatsApp Manager" },
  { key: "team", label: "Team & Roles" },
  { key: "settings", label: "Accounting Settings" },
  { key: "audit", label: "Audit Log" },
] as const;

export type FeatureKey = (typeof PERMISSION_FEATURES)[number]["key"];

export interface CustomRoleRecord {
  id: string;
  business_id: string;
  name: string;
  permissions: PermissionMap;
  created_at: string;
  updated_at: string;
}

export function buildEmptyPermissions(): PermissionMap {
  const map: PermissionMap = {};
  for (const f of PERMISSION_FEATURES) {
    map[f.key] = { read: false, write: false, delete: false };
  }
  return map;
}

export function normalizePermissions(input: unknown): PermissionMap {
  const result = buildEmptyPermissions();
  if (!input || typeof input !== "object") return result;
  const raw = input as Record<string, unknown>;
  for (const f of PERMISSION_FEATURES) {
    const entry = raw[f.key];
    if (entry && typeof entry === "object") {
      const e = entry as Record<string, unknown>;
      result[f.key] = {
        read: Boolean(e.read),
        write: Boolean(e.write),
        delete: Boolean(e.delete),
      };
    }
  }
  return result;
}
