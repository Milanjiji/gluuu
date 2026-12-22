import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const q = url.searchParams.get("q")?.trim() || "";

  const params: unknown[] = [authResult.businessId];
  let searchFilter = "";
  if (q) {
    params.push(`%${q}%`);
    searchFilter = `AND (
      COALESCE(s.business_name, '') ILIKE $2
      OR COALESCE(st.store_name, '') ILIKE $2
      OR COALESCE(st.slug, '') ILIKE $2
      OR COALESCE(s.business_phone, '') ILIKE $2
      OR COALESCE(s.business_address, '') ILIKE $2
    )`;
  }

  const res = await query<{
    business_id: string;
    business_name: string | null;
    store_name: string | null;
    slug: string | null;
    business_logo_url: string | null;
    business_phone: string | null;
    business_email: string | null;
    business_address: string | null;
    business_gstin: string | null;
    existing_contact_id: string | null;
  }>(
    `SELECT u.id AS business_id,
            s.business_name,
            st.store_name,
            st.slug,
            s.business_logo_url,
            s.business_phone,
            s.business_email,
            s.business_address,
            s.business_gstin,
            existing.id AS existing_contact_id
     FROM auth_users u
     LEFT JOIN accounting_settings s ON s.user_id = u.id AND s.deleted_at IS NULL
     LEFT JOIN store_settings st ON st.user_id = u.id
     LEFT JOIN LATERAL (
       SELECT c.id
       FROM accounting_contacts c
       WHERE c.user_id = $1
         AND c.deleted_at IS NULL
         AND c.is_active = true
         AND c.type IN ('vendor', 'both')
         AND (
           lower(c.name) = lower(COALESCE(NULLIF(trim(s.business_name), ''), st.store_name, ''))
           OR (
             s.business_gstin IS NOT NULL
             AND c.gstin IS NOT NULL
             AND upper(c.gstin) = upper(s.business_gstin)
           )
         )
       LIMIT 1
     ) existing ON true
     WHERE u.id <> $1
       AND u.deleted_at IS NULL
       AND (
         NULLIF(trim(COALESCE(s.business_name, '')), '') IS NOT NULL
         OR (st.is_published = true AND NULLIF(trim(COALESCE(st.store_name, '')), '') IS NOT NULL)
       )
       ${searchFilter}
     ORDER BY st.is_published DESC NULLS LAST, COALESCE(s.business_name, st.store_name) ASC
     LIMIT 15`,
    params
  );

  return NextResponse.json({
    success: true,
    businesses: res.rows.map((r) => ({
      businessId: r.business_id,
      name: r.business_name?.trim() || r.store_name?.trim() || "Gluuu Business",
      slug: r.slug,
      logoUrl: r.business_logo_url,
      phone: r.business_phone,
      email: r.business_email,
      address: r.business_address,
      gstin: r.business_gstin,
      existingContactId: r.existing_contact_id,
    })),
  });
}
