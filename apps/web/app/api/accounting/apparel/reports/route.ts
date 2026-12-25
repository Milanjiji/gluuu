import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";

export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const userId = authResult.businessId;

  const [brokenRes, seasonBrandRes, salespersonRes] = await Promise.all([
    query<{
      parent_id: string;
      parent_name: string;
      total_variants: string | number;
      in_stock_variants: string | number;
      out_of_stock_variants: string | number;
      total_stock: string | number;
      missing_names: string[] | null;
    }>(
      `SELECT p.id AS parent_id,
              p.name AS parent_name,
              COUNT(c.id)::int AS total_variants,
              COUNT(c.id) FILTER (WHERE c.stock_qty > 0)::int AS in_stock_variants,
              COUNT(c.id) FILTER (WHERE c.stock_qty <= 0)::int AS out_of_stock_variants,
              COALESCE(SUM(c.stock_qty), 0)::numeric AS total_stock,
              ARRAY_AGG(c.name ORDER BY c.name) FILTER (WHERE c.stock_qty <= 0) AS missing_names
       FROM accounting_items p
       JOIN accounting_items c ON c.parent_item_id = p.id AND c.deleted_at IS NULL
       WHERE p.user_id = $1 AND p.is_variant_parent = true AND p.deleted_at IS NULL
       GROUP BY p.id, p.name
       HAVING COUNT(c.id) FILTER (WHERE c.stock_qty <= 0) > 0
          AND COUNT(c.id) FILTER (WHERE c.stock_qty > 0) > 0
       ORDER BY out_of_stock_variants DESC, p.name ASC`,
      [userId]
    ),
    query<{
      season: string;
      brand: string;
      sku_count: string | number;
      stock_units: string | number;
      stock_value: string | number;
    }>(
      `SELECT COALESCE(NULLIF(TRIM(apparel_season), ''), 'Unassigned') AS season,
              COALESCE(NULLIF(TRIM(apparel_brand), ''), 'Unbranded') AS brand,
              COUNT(*)::int AS sku_count,
              COALESCE(SUM(stock_qty), 0)::numeric AS stock_units,
              COALESCE(SUM(stock_qty * COALESCE(purchase_price, sale_price, 0)), 0)::numeric AS stock_value
       FROM accounting_items
       WHERE user_id = $1 AND deleted_at IS NULL AND is_variant_parent = false AND type = 'product'
       GROUP BY 1, 2
       ORDER BY stock_value DESC, stock_units DESC
       LIMIT 50`,
      [userId]
    ),
    query<{
      salesperson: string;
      bill_count: string | number;
      total_sales: string | number;
    }>(
      `SELECT COALESCE(NULLIF(TRIM(salesperson_name), ''), 'Unassigned') AS salesperson,
              COUNT(*)::int AS bill_count,
              COALESCE(SUM(total), 0)::numeric AS total_sales
       FROM accounting_invoices
       WHERE user_id = $1 AND deleted_at IS NULL AND status <> 'cancelled' AND source = 'pos'
       GROUP BY 1
       ORDER BY total_sales DESC`,
      [userId]
    ),
  ]);

  return NextResponse.json({
    success: true,
    brokenSizes: brokenRes.rows.map((r) => ({
      parentId: r.parent_id,
      parentName: r.parent_name,
      totalVariants: Number(r.total_variants),
      inStockVariants: Number(r.in_stock_variants),
      outOfStockVariants: Number(r.out_of_stock_variants),
      totalStock: Number(r.total_stock),
      missingVariants: r.missing_names || [],
    })),
    seasonBrandSummary: seasonBrandRes.rows.map((r) => ({
      season: r.season,
      brand: r.brand,
      skuCount: Number(r.sku_count),
      stockUnits: Number(r.stock_units),
      stockValue: Number(r.stock_value),
    })),
    salespersonSummary: salespersonRes.rows.map((r) => ({
      salesperson: r.salesperson,
      billCount: Number(r.bill_count),
      totalSales: Number(r.total_sales),
    })),
  });
}
