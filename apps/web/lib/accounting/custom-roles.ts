import { query } from "@/lib/db";
import {
  normalizePermissions,
  type CustomRoleRecord,
  type PermissionMap,
} from "@/lib/accounting/custom-roles-schema";

export * from "@/lib/accounting/custom-roles-schema";

export async function listCustomRoles(businessId: string): Promise<CustomRoleRecord[]> {
  const res = await query<CustomRoleRecord>(
    `SELECT id, business_id, name, permissions, created_at, updated_at
     FROM accounting_custom_roles
     WHERE business_id = $1
     ORDER BY name ASC`,
    [businessId]
  );
  return res.rows.map((r) => ({
    ...r,
    permissions: normalizePermissions(r.permissions),
  }));
}

export async function getCustomRoleById(
  businessId: string,
  roleId: string
): Promise<CustomRoleRecord | null> {
  const res = await query<CustomRoleRecord>(
    `SELECT id, business_id, name, permissions, created_at, updated_at
     FROM accounting_custom_roles
     WHERE business_id = $1 AND id = $2`,
    [businessId, roleId]
  );
  const row = res.rows[0];
  if (!row) return null;
  return { ...row, permissions: normalizePermissions(row.permissions) };
}

export async function createCustomRole(
  businessId: string,
  name: string,
  permissions: PermissionMap
): Promise<CustomRoleRecord> {
  const normalized = normalizePermissions(permissions);
  const res = await query<CustomRoleRecord>(
    `INSERT INTO accounting_custom_roles (business_id, name, permissions)
     VALUES ($1, $2, $3::jsonb)
     RETURNING id, business_id, name, permissions, created_at, updated_at`,
    [businessId, name.trim(), JSON.stringify(normalized)]
  );
  return { ...res.rows[0], permissions: normalizePermissions(res.rows[0].permissions) };
}

export async function updateCustomRole(
  businessId: string,
  roleId: string,
  name: string,
  permissions: PermissionMap
): Promise<CustomRoleRecord | null> {
  const normalized = normalizePermissions(permissions);
  const res = await query<CustomRoleRecord>(
    `UPDATE accounting_custom_roles
     SET name = $3, permissions = $4::jsonb, updated_at = NOW()
     WHERE business_id = $1 AND id = $2
     RETURNING id, business_id, name, permissions, created_at, updated_at`,
    [businessId, roleId, name.trim(), JSON.stringify(normalized)]
  );
  const row = res.rows[0];
  if (!row) return null;
  return { ...row, permissions: normalizePermissions(row.permissions) };
}

export async function deleteCustomRole(
  businessId: string,
  roleId: string
): Promise<boolean> {
  const res = await query(
    `DELETE FROM accounting_custom_roles WHERE business_id = $1 AND id = $2`,
    [businessId, roleId]
  );
  return (res.rowCount ?? 0) > 0;
}
