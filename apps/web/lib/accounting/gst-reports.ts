import { SYSTEM_KEYS } from "@/lib/accounting/chart";
import { B2C_LARGE_THRESHOLD_PAISE } from "@/lib/accounting/gst-config";
import {
  computeIndicativeUtilisation,
  formatReturnPeriodMMYYYY,
  getDefaultLastCompletedMonth,
  isSupportedGstRate,
  resolvePosState,
  serializeHeads,
  validateGstin,
  validateGstPeriod,
  type TaxHeadsPaise,
} from "@/lib/accounting/gst-math";
import { normalizeStateCode } from "@/lib/accounting/indian-states";
import { fromPaise } from "@/lib/accounting/money";
import { fromMilliQty } from "@/lib/accounting/stock";
import { query } from "@/lib/db";

export interface GstBusinessMeta {
  businessName: string | null;
  businessGstin: string | null;
  businessState: string | null;
  businessStateCode: string | null;
  gstRegistrationType: "regular" | "composition" | "unregistered";
  financialYearStartMonth: number;
  lockDate: string | null;
}

export async function loadGstBusinessMeta(
  userId: string
): Promise<GstBusinessMeta> {
  const res = await query<{
    business_name: string | null;
    business_gstin: string | null;
    business_state: string | null;
    gst_registration_type: string | null;
    financial_year_start_month: number;
    lock_date: string | null;
  }>(
    `SELECT business_name, business_gstin, business_state,
            gst_registration_type, financial_year_start_month,
            lock_date::text AS lock_date
     FROM accounting_settings
     WHERE user_id = $1
     LIMIT 1`,
    [userId]
  );
  const row = res.rows[0];
  const regType =
    row?.gst_registration_type === "composition" ||
    row?.gst_registration_type === "unregistered"
      ? row.gst_registration_type
      : "regular";
  return {
    businessName: row?.business_name?.trim() || null,
    businessGstin: row?.business_gstin?.trim() || null,
    businessState: row?.business_state?.trim() || null,
    businessStateCode: normalizeStateCode(row?.business_state ?? null),
    gstRegistrationType: regType,
    financialYearStartMonth: Number(row?.financial_year_start_month ?? 4),
    lockDate: row?.lock_date ?? null,
  };
}

export async function resolveGstPeriod(
  userId: string,
  from?: string | null,
  to?: string | null
): Promise<{
  from: string;
  to: string;
  meta: GstBusinessMeta;
}> {
  const meta = await loadGstBusinessMeta(userId);
  const def = getDefaultLastCompletedMonth();
  const rawFrom = from?.trim() || def.from;
  const rawTo = to?.trim() || def.to;
  const range = validateGstPeriod(rawFrom, rawTo, meta.financialYearStartMonth);
  return { ...range, meta };
}

async function getValidCustomerGstinsInPeriod(
  userId: string,
  from: string,
  to: string
): Promise<string[]> {
  const res = await query<{ gstin: string }>(
    `SELECT DISTINCT TRIM(customer_gstin_snapshot) AS gstin
     FROM accounting_invoices
     WHERE user_id = $1
       AND deleted_at IS NULL
       AND status IN ('sent', 'partially_paid', 'paid')
       AND issue_date >= $2::date
       AND issue_date <= $3::date
       AND NULLIF(TRIM(customer_gstin_snapshot), '') IS NOT NULL
     UNION
     SELECT DISTINCT TRIM(customer_gstin_snapshot) AS gstin
     FROM accounting_credit_notes
     WHERE user_id = $1
       AND deleted_at IS NULL
       AND status IN ('open', 'closed')
       AND credit_note_date >= $2::date
       AND credit_note_date <= $3::date
       AND NULLIF(TRIM(customer_gstin_snapshot), '') IS NOT NULL`,
    [userId, from, to]
  );
  const valid: string[] = [];
  for (const r of res.rows) {
    if (validateGstin(r.gstin).valid) {
      valid.push(r.gstin);
    }
  }
  return valid;
}

function formatSectionTotals(row: {
  doc_count?: string | number;
  taxable_paise: string | number;
  igst_paise: string | number;
  cgst_paise: string | number;
  sgst_paise: string | number;
  total_paise?: string | number;
}) {
  const taxablePaise = Number(row.taxable_paise ?? 0);
  const igstPaise = Number(row.igst_paise ?? 0);
  const cgstPaise = Number(row.cgst_paise ?? 0);
  const sgstPaise = Number(row.sgst_paise ?? 0);
  const totalTaxPaise = igstPaise + cgstPaise + sgstPaise;
  const totalPaise =
    row.total_paise !== undefined
      ? Number(row.total_paise)
      : taxablePaise + totalTaxPaise;
  return {
    count: Number(row.doc_count ?? 0),
    taxablePaise,
    igstPaise,
    cgstPaise,
    sgstPaise,
    totalTaxPaise,
    totalPaise,
    taxable: fromPaise(taxablePaise),
    igst: fromPaise(igstPaise),
    cgst: fromPaise(cgstPaise),
    sgst: fromPaise(sgstPaise),
    totalTax: fromPaise(totalTaxPaise),
    total: fromPaise(totalPaise),
  };
}

export async function getGstr1(
  userId: string,
  options?: { from?: string; to?: string }
) {
  const { from, to, meta } = await resolveGstPeriod(
    userId,
    options?.from,
    options?.to
  );
  const validGstins = await getValidCustomerGstinsInPeriod(userId, from, to);

  const [
    b2bSumRes,
    b2clSumRes,
    b2csRes,
    cdnrSumRes,
    cdnurSumRes,
    nilRes,
    hsnRes,
    docSumRes,
  ] = await Promise.all([
    // B2B summary
    query<{
      doc_count: string;
      taxable_paise: string;
      igst_paise: string;
      cgst_paise: string;
      sgst_paise: string;
      total_paise: string;
    }>(
      `SELECT
         COUNT(DISTINCT i.id)::int AS doc_count,
         COALESCE(SUM(ROUND(l.taxable_value * 100)::bigint), 0)::bigint::text AS taxable_paise,
         COALESCE(SUM(ROUND(l.igst_amount * 100)::bigint), 0)::bigint::text AS igst_paise,
         COALESCE(SUM(ROUND(l.cgst_amount * 100)::bigint), 0)::bigint::text AS cgst_paise,
         COALESCE(SUM(ROUND(l.sgst_amount * 100)::bigint), 0)::bigint::text AS sgst_paise,
         COALESCE(SUM(ROUND(l.line_total * 100)::bigint), 0)::bigint::text AS total_paise
       FROM accounting_invoices i
       INNER JOIN accounting_invoice_items l ON l.invoice_id = i.id AND l.deleted_at IS NULL
       WHERE i.user_id = $1
         AND i.deleted_at IS NULL
         AND i.status IN ('sent', 'partially_paid', 'paid')
         AND i.issue_date >= $2::date
         AND i.issue_date <= $3::date
         AND TRIM(COALESCE(i.customer_gstin_snapshot, '')) = ANY($4::text[])`,
      [userId, from, to, validGstins]
    ),
    // B2CL summary
    query<{
      doc_count: string;
      taxable_paise: string;
      igst_paise: string;
      cgst_paise: string;
      sgst_paise: string;
      total_paise: string;
    }>(
      `SELECT
         COUNT(DISTINCT i.id)::int AS doc_count,
         COALESCE(SUM(ROUND(l.taxable_value * 100)::bigint), 0)::bigint::text AS taxable_paise,
         COALESCE(SUM(ROUND(l.igst_amount * 100)::bigint), 0)::bigint::text AS igst_paise,
         COALESCE(SUM(ROUND(l.cgst_amount * 100)::bigint), 0)::bigint::text AS cgst_paise,
         COALESCE(SUM(ROUND(l.sgst_amount * 100)::bigint), 0)::bigint::text AS sgst_paise,
         COALESCE(SUM(ROUND(l.line_total * 100)::bigint), 0)::bigint::text AS total_paise
       FROM accounting_invoices i
       INNER JOIN accounting_invoice_items l ON l.invoice_id = i.id AND l.deleted_at IS NULL
       WHERE i.user_id = $1
         AND i.deleted_at IS NULL
         AND i.status IN ('sent', 'partially_paid', 'paid')
         AND i.issue_date >= $2::date
         AND i.issue_date <= $3::date
         AND NOT (TRIM(COALESCE(i.customer_gstin_snapshot, '')) = ANY($4::text[]))
         AND i.is_inter_state = TRUE
         AND ROUND(i.total * 100)::bigint > $5::bigint`,
      [userId, from, to, validGstins, B2C_LARGE_THRESHOLD_PAISE]
    ),
    // B2CS grouped by POS, supply type, gst_rate (gst_rate > 0, net of non-B2CL unregistered CNs)
    query<{
      place_of_supply: string | null;
      is_inter_state: boolean;
      gst_rate: string;
      taxable_paise: string;
      igst_paise: string;
      cgst_paise: string;
      sgst_paise: string;
    }>(
      `SELECT
         place_of_supply,
         is_inter_state,
         gst_rate::numeric(5,2)::text AS gst_rate,
         SUM(taxable_paise)::bigint::text AS taxable_paise,
         SUM(igst_paise)::bigint::text AS igst_paise,
         SUM(cgst_paise)::bigint::text AS cgst_paise,
         SUM(sgst_paise)::bigint::text AS sgst_paise
       FROM (
         SELECT
           i.place_of_supply,
           i.is_inter_state,
           l.gst_rate,
           ROUND(l.taxable_value * 100)::bigint AS taxable_paise,
           ROUND(l.igst_amount * 100)::bigint AS igst_paise,
           ROUND(l.cgst_amount * 100)::bigint AS cgst_paise,
           ROUND(l.sgst_amount * 100)::bigint AS sgst_paise
         FROM accounting_invoices i
         INNER JOIN accounting_invoice_items l ON l.invoice_id = i.id AND l.deleted_at IS NULL
         WHERE i.user_id = $1
           AND i.deleted_at IS NULL
           AND i.status IN ('sent', 'partially_paid', 'paid')
           AND i.issue_date >= $2::date
           AND i.issue_date <= $3::date
           AND l.gst_rate > 0
           AND NOT (TRIM(COALESCE(i.customer_gstin_snapshot, '')) = ANY($4::text[]))
           AND NOT (i.is_inter_state = TRUE AND ROUND(i.total * 100)::bigint > $5::bigint)
         UNION ALL
         SELECT
           cn.place_of_supply,
           cn.is_inter_state,
           l.gst_rate,
           -ROUND(l.taxable_value * 100)::bigint AS taxable_paise,
           -ROUND(l.igst_amount * 100)::bigint AS igst_paise,
           -ROUND(l.cgst_amount * 100)::bigint AS cgst_paise,
           -ROUND(l.sgst_amount * 100)::bigint AS sgst_paise
         FROM accounting_credit_notes cn
         INNER JOIN accounting_credit_note_items l ON l.credit_note_id = cn.id AND l.deleted_at IS NULL
         LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id AND inv.deleted_at IS NULL
         WHERE cn.user_id = $1
           AND cn.deleted_at IS NULL
           AND cn.status IN ('open', 'closed')
           AND cn.credit_note_date >= $2::date
           AND cn.credit_note_date <= $3::date
           AND l.gst_rate > 0
           AND NOT (TRIM(COALESCE(cn.customer_gstin_snapshot, '')) = ANY($4::text[]))
           AND NOT (
             inv.id IS NOT NULL
             AND inv.is_inter_state = TRUE
             AND ROUND(inv.total * 100)::bigint > $5::bigint
           )
       ) t
       GROUP BY place_of_supply, is_inter_state, gst_rate
       HAVING SUM(taxable_paise) <> 0 OR SUM(igst_paise) <> 0 OR SUM(cgst_paise) <> 0 OR SUM(sgst_paise) <> 0
       ORDER BY place_of_supply NULLS LAST, is_inter_state, gst_rate`,
      [userId, from, to, validGstins, B2C_LARGE_THRESHOLD_PAISE]
    ),
    // CDNR summary
    query<{
      doc_count: string;
      taxable_paise: string;
      igst_paise: string;
      cgst_paise: string;
      sgst_paise: string;
      total_paise: string;
    }>(
      `SELECT
         COUNT(DISTINCT cn.id)::int AS doc_count,
         COALESCE(SUM(ROUND(l.taxable_value * 100)::bigint), 0)::bigint::text AS taxable_paise,
         COALESCE(SUM(ROUND(l.igst_amount * 100)::bigint), 0)::bigint::text AS igst_paise,
         COALESCE(SUM(ROUND(l.cgst_amount * 100)::bigint), 0)::bigint::text AS cgst_paise,
         COALESCE(SUM(ROUND(l.sgst_amount * 100)::bigint), 0)::bigint::text AS sgst_paise,
         COALESCE(SUM(ROUND(l.line_total * 100)::bigint), 0)::bigint::text AS total_paise
       FROM accounting_credit_notes cn
       INNER JOIN accounting_credit_note_items l ON l.credit_note_id = cn.id AND l.deleted_at IS NULL
       WHERE cn.user_id = $1
         AND cn.deleted_at IS NULL
         AND cn.status IN ('open', 'closed')
         AND cn.credit_note_date >= $2::date
         AND cn.credit_note_date <= $3::date
         AND TRIM(COALESCE(cn.customer_gstin_snapshot, '')) = ANY($4::text[])`,
      [userId, from, to, validGstins]
    ),
    // CDNUR summary (unregistered linked to B2CL invoice)
    query<{
      doc_count: string;
      taxable_paise: string;
      igst_paise: string;
      cgst_paise: string;
      sgst_paise: string;
      total_paise: string;
    }>(
      `SELECT
         COUNT(DISTINCT cn.id)::int AS doc_count,
         COALESCE(SUM(ROUND(l.taxable_value * 100)::bigint), 0)::bigint::text AS taxable_paise,
         COALESCE(SUM(ROUND(l.igst_amount * 100)::bigint), 0)::bigint::text AS igst_paise,
         COALESCE(SUM(ROUND(l.cgst_amount * 100)::bigint), 0)::bigint::text AS cgst_paise,
         COALESCE(SUM(ROUND(l.sgst_amount * 100)::bigint), 0)::bigint::text AS sgst_paise,
         COALESCE(SUM(ROUND(l.line_total * 100)::bigint), 0)::bigint::text AS total_paise
       FROM accounting_credit_notes cn
       INNER JOIN accounting_credit_note_items l ON l.credit_note_id = cn.id AND l.deleted_at IS NULL
       INNER JOIN accounting_invoices inv ON inv.id = cn.invoice_id AND inv.deleted_at IS NULL
       WHERE cn.user_id = $1
         AND cn.deleted_at IS NULL
         AND cn.status IN ('open', 'closed')
         AND cn.credit_note_date >= $2::date
         AND cn.credit_note_date <= $3::date
         AND NOT (TRIM(COALESCE(cn.customer_gstin_snapshot, '')) = ANY($4::text[]))
         AND inv.is_inter_state = TRUE
         AND ROUND(inv.total * 100)::bigint > $5::bigint`,
      [userId, from, to, validGstins, B2C_LARGE_THRESHOLD_PAISE]
    ),
    // Nil-rated (gst_rate = 0, net of credit notes)
    query<{
      is_registered: boolean;
      is_inter_state: boolean;
      taxable_paise: string;
    }>(
      `SELECT
         is_registered,
         is_inter_state,
         SUM(taxable_paise)::bigint::text AS taxable_paise
       FROM (
         SELECT
           (TRIM(COALESCE(i.customer_gstin_snapshot, '')) = ANY($4::text[])) AS is_registered,
           i.is_inter_state,
           ROUND(l.taxable_value * 100)::bigint AS taxable_paise
         FROM accounting_invoices i
         INNER JOIN accounting_invoice_items l ON l.invoice_id = i.id AND l.deleted_at IS NULL
         WHERE i.user_id = $1
           AND i.deleted_at IS NULL
           AND i.status IN ('sent', 'partially_paid', 'paid')
           AND i.issue_date >= $2::date
           AND i.issue_date <= $3::date
           AND l.gst_rate = 0
         UNION ALL
         SELECT
           (TRIM(COALESCE(cn.customer_gstin_snapshot, '')) = ANY($4::text[])) AS is_registered,
           cn.is_inter_state,
           -ROUND(l.taxable_value * 100)::bigint AS taxable_paise
         FROM accounting_credit_notes cn
         INNER JOIN accounting_credit_note_items l ON l.credit_note_id = cn.id AND l.deleted_at IS NULL
         WHERE cn.user_id = $1
           AND cn.deleted_at IS NULL
           AND cn.status IN ('open', 'closed')
           AND cn.credit_note_date >= $2::date
           AND cn.credit_note_date <= $3::date
           AND l.gst_rate = 0
       ) t
       GROUP BY is_registered, is_inter_state`,
      [userId, from, to, validGstins]
    ),
    // HSN Summary (invoices minus credit notes)
    query<{
      hsn_code: string;
      unit: string;
      gst_rate: string;
      qty_milli: string;
      total_paise: string;
      taxable_paise: string;
      igst_paise: string;
      cgst_paise: string;
      sgst_paise: string;
    }>(
      `SELECT
         hsn_code,
         unit,
         gst_rate::numeric(5,2)::text AS gst_rate,
         SUM(qty_milli)::bigint::text AS qty_milli,
         SUM(total_paise)::bigint::text AS total_paise,
         SUM(taxable_paise)::bigint::text AS taxable_paise,
         SUM(igst_paise)::bigint::text AS igst_paise,
         SUM(cgst_paise)::bigint::text AS cgst_paise,
         SUM(sgst_paise)::bigint::text AS sgst_paise
       FROM (
         SELECT
           COALESCE(NULLIF(TRIM(l.hsn_code), ''), '__MISSING__') AS hsn_code,
           COALESCE(NULLIF(TRIM(it.unit), ''), 'NOS') AS unit,
           l.gst_rate,
           ROUND(l.quantity * 1000)::bigint AS qty_milli,
           ROUND(l.line_total * 100)::bigint AS total_paise,
           ROUND(l.taxable_value * 100)::bigint AS taxable_paise,
           ROUND(l.igst_amount * 100)::bigint AS igst_paise,
           ROUND(l.cgst_amount * 100)::bigint AS cgst_paise,
           ROUND(l.sgst_amount * 100)::bigint AS sgst_paise
         FROM accounting_invoices i
         INNER JOIN accounting_invoice_items l ON l.invoice_id = i.id AND l.deleted_at IS NULL
         LEFT JOIN accounting_items it ON it.id = l.item_id
         WHERE i.user_id = $1
           AND i.deleted_at IS NULL
           AND i.status IN ('sent', 'partially_paid', 'paid')
           AND i.issue_date >= $2::date
           AND i.issue_date <= $3::date
         UNION ALL
         SELECT
           COALESCE(NULLIF(TRIM(l.hsn_code), ''), '__MISSING__') AS hsn_code,
           COALESCE(NULLIF(TRIM(it.unit), ''), 'NOS') AS unit,
           l.gst_rate,
           -ROUND(l.quantity * 1000)::bigint AS qty_milli,
           -ROUND(l.line_total * 100)::bigint AS total_paise,
           -ROUND(l.taxable_value * 100)::bigint AS taxable_paise,
           -ROUND(l.igst_amount * 100)::bigint AS igst_paise,
           -ROUND(l.cgst_amount * 100)::bigint AS cgst_paise,
           -ROUND(l.sgst_amount * 100)::bigint AS sgst_paise
         FROM accounting_credit_notes cn
         INNER JOIN accounting_credit_note_items l ON l.credit_note_id = cn.id AND l.deleted_at IS NULL
         LEFT JOIN accounting_items it ON it.id = l.item_id
         WHERE cn.user_id = $1
           AND cn.deleted_at IS NULL
           AND cn.status IN ('open', 'closed')
           AND cn.credit_note_date >= $2::date
           AND cn.credit_note_date <= $3::date
       ) h
       GROUP BY hsn_code, unit, gst_rate
       HAVING SUM(qty_milli) <> 0 OR SUM(taxable_paise) <> 0
       ORDER BY (hsn_code = '__MISSING__') ASC, hsn_code ASC, gst_rate ASC`,
      [userId, from, to]
    ),
    // Document summary
    query<{
      doc_type: "invoice" | "credit_note";
      from_num: string | null;
      to_num: string | null;
      total_issued: string;
      cancelled_count: string;
    }>(
      `SELECT
         'invoice'::text AS doc_type,
         MIN(invoice_number) AS from_num,
         MAX(invoice_number) AS to_num,
         COUNT(*)::int AS total_issued,
         COUNT(*) FILTER (WHERE status = 'cancelled' OR deleted_at IS NOT NULL)::int AS cancelled_count
       FROM accounting_invoices
       WHERE user_id = $1
         AND status <> 'draft'
         AND issue_date >= $2::date
         AND issue_date <= $3::date
       UNION ALL
       SELECT
         'credit_note'::text AS doc_type,
         MIN(credit_note_number) AS from_num,
         MAX(credit_note_number) AS to_num,
         COUNT(*)::int AS total_issued,
         COUNT(*) FILTER (WHERE status = 'cancelled' OR deleted_at IS NOT NULL)::int AS cancelled_count
       FROM accounting_credit_notes
       WHERE user_id = $1
         AND status <> 'draft'
         AND credit_note_date >= $2::date
         AND credit_note_date <= $3::date`,
      [userId, from, to]
    ),
  ]);

  const b2bSummary = formatSectionTotals(b2bSumRes.rows[0] ?? { taxable_paise: 0, igst_paise: 0, cgst_paise: 0, sgst_paise: 0 });
  const b2clSummary = formatSectionTotals(b2clSumRes.rows[0] ?? { taxable_paise: 0, igst_paise: 0, cgst_paise: 0, sgst_paise: 0 });
  const cdnrSummary = formatSectionTotals(cdnrSumRes.rows[0] ?? { taxable_paise: 0, igst_paise: 0, cgst_paise: 0, sgst_paise: 0 });
  const cdnurSummary = formatSectionTotals(cdnurSumRes.rows[0] ?? { taxable_paise: 0, igst_paise: 0, cgst_paise: 0, sgst_paise: 0 });

  const b2csRows = b2csRes.rows.map((r) => {
    const pos = resolvePosState(r.place_of_supply, meta.businessState);
    const taxablePaise = Number(r.taxable_paise);
    const igstPaise = Number(r.igst_paise);
    const cgstPaise = Number(r.cgst_paise);
    const sgstPaise = Number(r.sgst_paise);
    return {
      placeOfSupply: pos.code,
      placeOfSupplyName: pos.name,
      supplyType: r.is_inter_state ? ("inter" as const) : ("intra" as const),
      gstRate: Number(r.gst_rate),
      taxablePaise,
      igstPaise,
      cgstPaise,
      sgstPaise,
      taxable: fromPaise(taxablePaise),
      igst: fromPaise(igstPaise),
      cgst: fromPaise(cgstPaise),
      sgst: fromPaise(sgstPaise),
    };
  });
  const b2csSummary = formatSectionTotals({
    doc_count: b2csRows.length,
    taxable_paise: b2csRows.reduce((s, r) => s + r.taxablePaise, 0),
    igst_paise: b2csRows.reduce((s, r) => s + r.igstPaise, 0),
    cgst_paise: b2csRows.reduce((s, r) => s + r.cgstPaise, 0),
    sgst_paise: b2csRows.reduce((s, r) => s + r.sgstPaise, 0),
  });

  let intraRegNil = 0;
  let interRegNil = 0;
  let intraUnregNil = 0;
  let interUnregNil = 0;
  for (const r of nilRes.rows) {
    const val = Number(r.taxable_paise);
    if (r.is_registered && !r.is_inter_state) intraRegNil += val;
    else if (r.is_registered && r.is_inter_state) interRegNil += val;
    else if (!r.is_registered && !r.is_inter_state) intraUnregNil += val;
    else interUnregNil += val;
  }
  const nilTotalPaise = intraRegNil + interRegNil + intraUnregNil + interUnregNil;

  const hsnRows = hsnRes.rows.map((r) => {
    const qtyMilli = Number(r.qty_milli);
    const totalPaise = Number(r.total_paise);
    const taxablePaise = Number(r.taxable_paise);
    const igstPaise = Number(r.igst_paise);
    const cgstPaise = Number(r.cgst_paise);
    const sgstPaise = Number(r.sgst_paise);
    return {
      hsnCode: r.hsn_code === "__MISSING__" ? null : r.hsn_code,
      isMissing: r.hsn_code === "__MISSING__",
      unit: r.unit,
      gstRate: Number(r.gst_rate),
      qtyMilli,
      quantity: fromMilliQty(qtyMilli),
      totalPaise,
      taxablePaise,
      igstPaise,
      cgstPaise,
      sgstPaise,
      total: fromPaise(totalPaise),
      taxable: fromPaise(taxablePaise),
      igst: fromPaise(igstPaise),
      cgst: fromPaise(cgstPaise),
      sgst: fromPaise(sgstPaise),
    };
  });

  const docSummary = docSumRes.rows.map((r) => ({
    docType: r.doc_type,
    label: r.doc_type === "invoice" ? "Invoices for outward supply" : "Credit Notes",
    fromNumber: r.from_num,
    toNumber: r.to_num,
    totalIssued: Number(r.total_issued),
    cancelledCount: Number(r.cancelled_count),
    netIssued: Math.max(0, Number(r.total_issued) - Number(r.cancelled_count)),
  }));

  // Net totals across all supplies (invoices minus credit notes)
  const netTaxablePaise =
    b2bSummary.taxablePaise +
    b2clSummary.taxablePaise +
    b2csSummary.taxablePaise +
    nilTotalPaise -
    cdnrSummary.taxablePaise -
    cdnurSummary.taxablePaise;
  // Note: nilRes already subtracted credit notes' nil lines, and b2cs already subtracted non-b2cl unregistered CNs' taxable lines (>0).
  // Wait: cdnr and cdnur may also contain gst_rate = 0 lines! Subtracting only gst_rate > 0 for cdnr/cdnur?
  // Let's compute exact totals directly from hsn_summary (which covers ALL invoice lines minus ALL credit note lines)!
  const exactTaxablePaise = hsnRows.reduce((s, r) => s + r.taxablePaise, 0);
  const exactIgstPaise = hsnRows.reduce((s, r) => s + r.igstPaise, 0);
  const exactCgstPaise = hsnRows.reduce((s, r) => s + r.cgstPaise, 0);
  const exactSgstPaise = hsnRows.reduce((s, r) => s + r.sgstPaise, 0);
  const exactTotalTaxPaise = exactIgstPaise + exactCgstPaise + exactSgstPaise;
  void netTaxablePaise;

  return {
    from,
    to,
    returnPeriod: formatReturnPeriodMMYYYY(from),
    business: meta,
    b2b: { summary: b2bSummary },
    b2cl: { summary: b2clSummary },
    b2cs: { summary: b2csSummary, rows: b2csRows },
    cdnr: { summary: cdnrSummary },
    cdnur: { summary: cdnurSummary },
    nil_rated: {
      intraRegisteredPaise: intraRegNil,
      interRegisteredPaise: interRegNil,
      intraUnregisteredPaise: intraUnregNil,
      interUnregisteredPaise: interUnregNil,
      totalPaise: nilTotalPaise,
      intraRegistered: fromPaise(intraRegNil),
      interRegistered: fromPaise(interRegNil),
      intraUnregistered: fromPaise(intraUnregNil),
      interUnregistered: fromPaise(interUnregNil),
      total: fromPaise(nilTotalPaise),
      note: "Exempt and non-GST outward supplies are not tracked separately (shown as 0.00).",
    },
    hsn_summary: hsnRows,
    doc_summary: docSummary,
    exports: {
      ...formatSectionTotals({ taxable_paise: 0, igst_paise: 0, cgst_paise: 0, sgst_paise: 0 }),
      note: "Exports are not supported yet.",
    },
    advances: {
      ...formatSectionTotals({ taxable_paise: 0, igst_paise: 0, cgst_paise: 0, sgst_paise: 0 }),
      note: "Advance receipts and adjustments are not supported yet.",
    },
    reverse_charge: {
      ...formatSectionTotals({ taxable_paise: 0, igst_paise: 0, cgst_paise: 0, sgst_paise: 0 }),
      note: "Outward reverse charge supplies are not supported yet.",
    },
    totals: {
      taxablePaise: exactTaxablePaise,
      igstPaise: exactIgstPaise,
      cgstPaise: exactCgstPaise,
      sgstPaise: exactSgstPaise,
      totalTaxPaise: exactTotalTaxPaise,
      invoiceCount:
        b2bSummary.count +
        b2clSummary.count +
        (docSummary.find((d) => d.docType === "invoice")?.netIssued ?? 0) -
        b2bSummary.count -
        b2clSummary.count,
      creditNoteCount:
        docSummary.find((d) => d.docType === "credit_note")?.netIssued ?? 0,
      taxable: fromPaise(exactTaxablePaise),
      igst: fromPaise(exactIgstPaise),
      cgst: fromPaise(exactCgstPaise),
      sgst: fromPaise(exactSgstPaise),
      totalTax: fromPaise(exactTotalTaxPaise),
    },
  };
}

export type Gstr1DocumentSection = "b2b" | "b2cl" | "b2cs" | "cdnr" | "cdnur";

export async function getGstr1Documents(
  userId: string,
  options: {
    from?: string;
    to?: string;
    section: Gstr1DocumentSection;
    page?: number;
    pageSize?: number;
  }
) {
  const { from, to, meta } = await resolveGstPeriod(
    userId,
    options.from,
    options.to
  );
  const validGstins = await getValidCustomerGstinsInPeriod(userId, from, to);
  const page = Math.max(1, options.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  if (options.section === "b2b" || options.section === "b2cl" || options.section === "b2cs") {
    const filterSql =
      options.section === "b2b"
        ? `TRIM(COALESCE(i.customer_gstin_snapshot, '')) = ANY($4::text[])`
        : options.section === "b2cl"
          ? `NOT (TRIM(COALESCE(i.customer_gstin_snapshot, '')) = ANY($4::text[]))
             AND i.is_inter_state = TRUE
             AND ROUND(i.total * 100)::bigint > $5::bigint`
          : `NOT (TRIM(COALESCE(i.customer_gstin_snapshot, '')) = ANY($4::text[]))
             AND NOT (i.is_inter_state = TRUE AND ROUND(i.total * 100)::bigint > $5::bigint)`;

    const params =
      options.section === "b2b"
        ? [userId, from, to, validGstins]
        : [userId, from, to, validGstins, B2C_LARGE_THRESHOLD_PAISE];

    const [countRes, invRes] = await Promise.all([
      query<{ total: string }>(
        `SELECT COUNT(*)::int::text AS total
         FROM accounting_invoices i
         WHERE i.user_id = $1
           AND i.deleted_at IS NULL
           AND i.status IN ('sent', 'partially_paid', 'paid')
           AND i.issue_date >= $2::date
           AND i.issue_date <= $3::date
           AND ${filterSql}`,
        params
      ),
      query<{
        id: string;
        invoice_number: string;
        issue_date: string;
        customer_name: string | null;
        customer_gstin_snapshot: string | null;
        place_of_supply: string | null;
        is_inter_state: boolean;
        total: string;
      }>(
        `SELECT i.id, i.invoice_number, i.issue_date::text AS issue_date,
                c.name AS customer_name, i.customer_gstin_snapshot,
                i.place_of_supply, i.is_inter_state, i.total::text AS total
         FROM accounting_invoices i
         LEFT JOIN accounting_contacts c ON c.id = i.contact_id
         WHERE i.user_id = $1
           AND i.deleted_at IS NULL
           AND i.status IN ('sent', 'partially_paid', 'paid')
           AND i.issue_date >= $2::date
           AND i.issue_date <= $3::date
           AND ${filterSql}
         ORDER BY i.customer_gstin_snapshot ASC NULLS LAST, i.issue_date ASC, i.invoice_number ASC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, offset]
      ),
    ]);

    const invIds = invRes.rows.map((r) => r.id);
    const rateRows =
      invIds.length > 0
        ? (
            await query<{
              invoice_id: string;
              gst_rate: string;
              taxable_paise: string;
              igst_paise: string;
              cgst_paise: string;
              sgst_paise: string;
            }>(
              `SELECT invoice_id,
                      gst_rate::numeric(5,2)::text AS gst_rate,
                      SUM(ROUND(taxable_value * 100)::bigint)::bigint::text AS taxable_paise,
                      SUM(ROUND(igst_amount * 100)::bigint)::bigint::text AS igst_paise,
                      SUM(ROUND(cgst_amount * 100)::bigint)::bigint::text AS cgst_paise,
                      SUM(ROUND(sgst_amount * 100)::bigint)::bigint::text AS sgst_paise
               FROM accounting_invoice_items
               WHERE invoice_id = ANY($1::uuid[]) AND deleted_at IS NULL
               GROUP BY invoice_id, gst_rate
               ORDER BY gst_rate ASC`,
              [invIds]
            )
          ).rows
        : [];

    const rateMap = new Map<string, typeof rateRows>();
    for (const rr of rateRows) {
      const arr = rateMap.get(rr.invoice_id) ?? [];
      arr.push(rr);
      rateMap.set(rr.invoice_id, arr);
    }

    const totalCount = Number(countRes.rows[0]?.total ?? 0);
    return {
      section: options.section,
      from,
      to,
      rows: invRes.rows.map((inv) => {
        const pos = resolvePosState(inv.place_of_supply, meta.businessState);
        const rates = (rateMap.get(inv.id) ?? []).map((r) => ({
          gstRate: Number(r.gst_rate),
          taxablePaise: Number(r.taxable_paise),
          igstPaise: Number(r.igst_paise),
          cgstPaise: Number(r.cgst_paise),
          sgstPaise: Number(r.sgst_paise),
          taxable: fromPaise(Number(r.taxable_paise)),
          igst: fromPaise(Number(r.igst_paise)),
          cgst: fromPaise(Number(r.cgst_paise)),
          sgst: fromPaise(Number(r.sgst_paise)),
        }));
        const taxablePaise = rates.reduce((s, r) => s + r.taxablePaise, 0);
        const igstPaise = rates.reduce((s, r) => s + r.igstPaise, 0);
        const cgstPaise = rates.reduce((s, r) => s + r.cgstPaise, 0);
        const sgstPaise = rates.reduce((s, r) => s + r.sgstPaise, 0);
        const valuePaise = Math.round(Number(inv.total) * 100);
        return {
          docType: "invoice" as const,
          id: inv.id,
          number: inv.invoice_number,
          date: inv.issue_date,
          customerName: inv.customer_name,
          customerGstin: inv.customer_gstin_snapshot,
          placeOfSupply: pos.code,
          placeOfSupplyName: pos.name,
          reverseCharge: "N" as const,
          isInterState: inv.is_inter_state,
          valuePaise,
          taxablePaise,
          igstPaise,
          cgstPaise,
          sgstPaise,
          value: fromPaise(valuePaise),
          taxable: fromPaise(taxablePaise),
          igst: fromPaise(igstPaise),
          cgst: fromPaise(cgstPaise),
          sgst: fromPaise(sgstPaise),
          rates,
        };
      }),
      pagination: {
        page,
        pageSize,
        total: totalCount,
        totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
      },
    };
  }

  // CDNR or CDNUR
  const cnFilterSql =
    options.section === "cdnr"
      ? `TRIM(COALESCE(cn.customer_gstin_snapshot, '')) = ANY($4::text[])`
      : `NOT (TRIM(COALESCE(cn.customer_gstin_snapshot, '')) = ANY($4::text[]))
         AND inv.id IS NOT NULL
         AND inv.is_inter_state = TRUE
         AND ROUND(inv.total * 100)::bigint > $5::bigint`;
  const cnParams =
    options.section === "cdnr"
      ? [userId, from, to, validGstins]
      : [userId, from, to, validGstins, B2C_LARGE_THRESHOLD_PAISE];

  const [countRes, cnRes] = await Promise.all([
    query<{ total: string }>(
      `SELECT COUNT(*)::int::text AS total
       FROM accounting_credit_notes cn
       LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id AND inv.deleted_at IS NULL
       WHERE cn.user_id = $1
         AND cn.deleted_at IS NULL
         AND cn.status IN ('open', 'closed')
         AND cn.credit_note_date >= $2::date
         AND cn.credit_note_date <= $3::date
         AND ${cnFilterSql}`,
      cnParams
    ),
    query<{
      id: string;
      credit_note_number: string;
      credit_note_date: string;
      customer_name: string | null;
      customer_gstin_snapshot: string | null;
      place_of_supply: string | null;
      is_inter_state: boolean;
      total: string;
      invoice_id: string | null;
      invoice_number: string | null;
      invoice_date: string | null;
    }>(
      `SELECT cn.id, cn.credit_note_number, cn.credit_note_date::text AS credit_note_date,
              c.name AS customer_name, cn.customer_gstin_snapshot,
              cn.place_of_supply, cn.is_inter_state, cn.total::text AS total,
              inv.id AS invoice_id, inv.invoice_number, inv.issue_date::text AS invoice_date
       FROM accounting_credit_notes cn
       LEFT JOIN accounting_contacts c ON c.id = cn.contact_id
       LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id AND inv.deleted_at IS NULL
       WHERE cn.user_id = $1
         AND cn.deleted_at IS NULL
         AND cn.status IN ('open', 'closed')
         AND cn.credit_note_date >= $2::date
         AND cn.credit_note_date <= $3::date
         AND ${cnFilterSql}
       ORDER BY cn.credit_note_date ASC, cn.credit_note_number ASC
       LIMIT $${cnParams.length + 1} OFFSET $${cnParams.length + 2}`,
      [...cnParams, pageSize, offset]
    ),
  ]);

  const cnIds = cnRes.rows.map((r) => r.id);
  const cnRateRows =
    cnIds.length > 0
      ? (
          await query<{
            credit_note_id: string;
            gst_rate: string;
            taxable_paise: string;
            igst_paise: string;
            cgst_paise: string;
            sgst_paise: string;
          }>(
            `SELECT credit_note_id,
                    gst_rate::numeric(5,2)::text AS gst_rate,
                    SUM(ROUND(taxable_value * 100)::bigint)::bigint::text AS taxable_paise,
                    SUM(ROUND(igst_amount * 100)::bigint)::bigint::text AS igst_paise,
                    SUM(ROUND(cgst_amount * 100)::bigint)::bigint::text AS cgst_paise,
                    SUM(ROUND(sgst_amount * 100)::bigint)::bigint::text AS sgst_paise
             FROM accounting_credit_note_items
             WHERE credit_note_id = ANY($1::uuid[]) AND deleted_at IS NULL
             GROUP BY credit_note_id, gst_rate
             ORDER BY gst_rate ASC`,
            [cnIds]
          )
        ).rows
      : [];

  const cnRateMap = new Map<string, typeof cnRateRows>();
  for (const rr of cnRateRows) {
    const arr = cnRateMap.get(rr.credit_note_id) ?? [];
    arr.push(rr);
    cnRateMap.set(rr.credit_note_id, arr);
  }

  const totalCount = Number(countRes.rows[0]?.total ?? 0);
  return {
    section: options.section,
    from,
    to,
    rows: cnRes.rows.map((cn) => {
      const pos = resolvePosState(cn.place_of_supply, meta.businessState);
      const rates = (cnRateMap.get(cn.id) ?? []).map((r) => ({
        gstRate: Number(r.gst_rate),
        taxablePaise: Number(r.taxable_paise),
        igstPaise: Number(r.igst_paise),
        cgstPaise: Number(r.cgst_paise),
        sgstPaise: Number(r.sgst_paise),
        taxable: fromPaise(Number(r.taxable_paise)),
        igst: fromPaise(Number(r.igst_paise)),
        cgst: fromPaise(Number(r.cgst_paise)),
        sgst: fromPaise(Number(r.sgst_paise)),
      }));
      const taxablePaise = rates.reduce((s, r) => s + r.taxablePaise, 0);
      const igstPaise = rates.reduce((s, r) => s + r.igstPaise, 0);
      const cgstPaise = rates.reduce((s, r) => s + r.cgstPaise, 0);
      const sgstPaise = rates.reduce((s, r) => s + r.sgstPaise, 0);
      const valuePaise = Math.round(Number(cn.total) * 100);
      return {
        docType: "credit_note" as const,
        id: cn.id,
        number: cn.credit_note_number,
        date: cn.credit_note_date,
        customerName: cn.customer_name,
        customerGstin: cn.customer_gstin_snapshot,
        invoiceId: cn.invoice_id,
        originalInvoiceNumber: cn.invoice_number,
        originalInvoiceDate: cn.invoice_date,
        placeOfSupply: pos.code,
        placeOfSupplyName: pos.name,
        reverseCharge: "N" as const,
        isInterState: cn.is_inter_state,
        valuePaise,
        taxablePaise,
        igstPaise,
        cgstPaise,
        sgstPaise,
        value: fromPaise(valuePaise),
        taxable: fromPaise(taxablePaise),
        igst: fromPaise(igstPaise),
        cgst: fromPaise(cgstPaise),
        sgst: fromPaise(sgstPaise),
        rates,
      };
    }),
    pagination: {
      page,
      pageSize,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    },
  };
}

export async function getGstr3b(
  userId: string,
  options?: { from?: string; to?: string }
) {
  const { from, to, meta } = await resolveGstPeriod(
    userId,
    options?.from,
    options?.to
  );
  const validGstins = await getValidCustomerGstinsInPeriod(userId, from, to);

  const [outwardRes, unregInterRes, itcRes] = await Promise.all([
    // 3.1(a) taxable (gst_rate > 0) and 3.1(c) nil_rated (gst_rate = 0), net of credit notes
    query<{
      is_nil: boolean;
      taxable_paise: string;
      igst_paise: string;
      cgst_paise: string;
      sgst_paise: string;
    }>(
      `SELECT
         is_nil,
         SUM(taxable_paise)::bigint::text AS taxable_paise,
         SUM(igst_paise)::bigint::text AS igst_paise,
         SUM(cgst_paise)::bigint::text AS cgst_paise,
         SUM(sgst_paise)::bigint::text AS sgst_paise
       FROM (
         SELECT
           (l.gst_rate = 0) AS is_nil,
           ROUND(l.taxable_value * 100)::bigint AS taxable_paise,
           ROUND(l.igst_amount * 100)::bigint AS igst_paise,
           ROUND(l.cgst_amount * 100)::bigint AS cgst_paise,
           ROUND(l.sgst_amount * 100)::bigint AS sgst_paise
         FROM accounting_invoices i
         INNER JOIN accounting_invoice_items l ON l.invoice_id = i.id AND l.deleted_at IS NULL
         WHERE i.user_id = $1
           AND i.deleted_at IS NULL
           AND i.status IN ('sent', 'partially_paid', 'paid')
           AND i.issue_date >= $2::date
           AND i.issue_date <= $3::date
         UNION ALL
         SELECT
           (l.gst_rate = 0) AS is_nil,
           -ROUND(l.taxable_value * 100)::bigint AS taxable_paise,
           -ROUND(l.igst_amount * 100)::bigint AS igst_paise,
           -ROUND(l.cgst_amount * 100)::bigint AS cgst_paise,
           -ROUND(l.sgst_amount * 100)::bigint AS sgst_paise
         FROM accounting_credit_notes cn
         INNER JOIN accounting_credit_note_items l ON l.credit_note_id = cn.id AND l.deleted_at IS NULL
         WHERE cn.user_id = $1
           AND cn.deleted_at IS NULL
           AND cn.status IN ('open', 'closed')
           AND cn.credit_note_date >= $2::date
           AND cn.credit_note_date <= $3::date
       ) t
       GROUP BY is_nil`,
      [userId, from, to]
    ),
    // 3.2 Inter-state supplies to unregistered persons by POS (net of unregistered CNs)
    query<{
      place_of_supply: string | null;
      taxable_paise: string;
      igst_paise: string;
    }>(
      `SELECT
         place_of_supply,
         SUM(taxable_paise)::bigint::text AS taxable_paise,
         SUM(igst_paise)::bigint::text AS igst_paise
       FROM (
         SELECT
           i.place_of_supply,
           ROUND(l.taxable_value * 100)::bigint AS taxable_paise,
           ROUND(l.igst_amount * 100)::bigint AS igst_paise
         FROM accounting_invoices i
         INNER JOIN accounting_invoice_items l ON l.invoice_id = i.id AND l.deleted_at IS NULL
         WHERE i.user_id = $1
           AND i.deleted_at IS NULL
           AND i.status IN ('sent', 'partially_paid', 'paid')
           AND i.issue_date >= $2::date
           AND i.issue_date <= $3::date
           AND i.is_inter_state = TRUE
           AND NOT (TRIM(COALESCE(i.customer_gstin_snapshot, '')) = ANY($4::text[]))
         UNION ALL
         SELECT
           cn.place_of_supply,
           -ROUND(l.taxable_value * 100)::bigint AS taxable_paise,
           -ROUND(l.igst_amount * 100)::bigint AS igst_paise
         FROM accounting_credit_notes cn
         INNER JOIN accounting_credit_note_items l ON l.credit_note_id = cn.id AND l.deleted_at IS NULL
         WHERE cn.user_id = $1
           AND cn.deleted_at IS NULL
           AND cn.status IN ('open', 'closed')
           AND cn.credit_note_date >= $2::date
           AND cn.credit_note_date <= $3::date
           AND cn.is_inter_state = TRUE
           AND NOT (TRIM(COALESCE(cn.customer_gstin_snapshot, '')) = ANY($4::text[]))
       ) u
       GROUP BY place_of_supply
       HAVING SUM(taxable_paise) <> 0 OR SUM(igst_paise) <> 0
       ORDER BY place_of_supply NULLS LAST`,
      [userId, from, to, validGstins]
    ),
    // Table 4 ITC from bills minus vendor credits, split by itc_eligible
    query<{
      itc_eligible: boolean;
      igst_paise: string;
      cgst_paise: string;
      sgst_paise: string;
    }>(
      `SELECT
         itc_eligible,
         SUM(igst_paise)::bigint::text AS igst_paise,
         SUM(cgst_paise)::bigint::text AS cgst_paise,
         SUM(sgst_paise)::bigint::text AS sgst_paise
       FROM (
         SELECT
           l.itc_eligible,
           ROUND(l.igst_amount * 100)::bigint AS igst_paise,
           ROUND(l.cgst_amount * 100)::bigint AS cgst_paise,
           ROUND(l.sgst_amount * 100)::bigint AS sgst_paise
         FROM accounting_bills b
         INNER JOIN accounting_bill_items l ON l.bill_id = b.id AND l.deleted_at IS NULL
         WHERE b.user_id = $1
           AND b.deleted_at IS NULL
           AND b.status IN ('open', 'partially_paid', 'paid')
           AND b.bill_date >= $2::date
           AND b.bill_date <= $3::date
         UNION ALL
         SELECT
           l.itc_eligible,
           -ROUND(l.igst_amount * 100)::bigint AS igst_paise,
           -ROUND(l.cgst_amount * 100)::bigint AS cgst_paise,
           -ROUND(l.sgst_amount * 100)::bigint AS sgst_paise
         FROM accounting_vendor_credits vc
         INNER JOIN accounting_vendor_credit_items l ON l.vendor_credit_id = vc.id AND l.deleted_at IS NULL
         WHERE vc.user_id = $1
           AND vc.deleted_at IS NULL
           AND vc.status IN ('open', 'closed')
           AND vc.vendor_credit_date >= $2::date
           AND vc.vendor_credit_date <= $3::date
       ) p
       GROUP BY itc_eligible`,
      [userId, from, to]
    ),
  ]);

  let taxTaxable = 0;
  let taxIgst = 0;
  let taxCgst = 0;
  let taxSgst = 0;
  let nilTaxable = 0;
  for (const r of outwardRes.rows) {
    if (r.is_nil) {
      nilTaxable = Number(r.taxable_paise);
    } else {
      taxTaxable = Number(r.taxable_paise);
      taxIgst = Number(r.igst_paise);
      taxCgst = Number(r.cgst_paise);
      taxSgst = Number(r.sgst_paise);
    }
  }

  let eligIgst = 0;
  let eligCgst = 0;
  let eligSgst = 0;
  let ineligIgst = 0;
  let ineligCgst = 0;
  let ineligSgst = 0;
  for (const r of itcRes.rows) {
    if (r.itc_eligible) {
      eligIgst = Number(r.igst_paise);
      eligCgst = Number(r.cgst_paise);
      eligSgst = Number(r.sgst_paise);
    } else {
      ineligIgst = Number(r.igst_paise);
      ineligCgst = Number(r.cgst_paise);
      ineligSgst = Number(r.sgst_paise);
    }
  }

  const payableHeads: TaxHeadsPaise = {
    igst: taxIgst,
    cgst: taxCgst,
    sgst: taxSgst,
  };
  const itcHeads: TaxHeadsPaise = {
    igst: eligIgst,
    cgst: eligCgst,
    sgst: eligSgst,
  };

  const makePerHead = (pay: number, itc: number) => {
    const net = pay - itc;
    const cash = net > 0 ? net : 0;
    const cf = net < 0 ? -net : 0;
    return {
      taxPayablePaise: pay,
      itcAvailablePaise: itc,
      netPaise: net,
      cashPayablePaise: cash,
      carryForwardPaise: cf,
      taxPayable: fromPaise(pay),
      itcAvailable: fromPaise(itc),
      net: fromPaise(net),
      cashPayable: fromPaise(cash),
      carryForward: fromPaise(cf),
    };
  };

  const igstRow = makePerHead(taxIgst, eligIgst);
  const cgstRow = makePerHead(taxCgst, eligCgst);
  const sgstRow = makePerHead(taxSgst, eligSgst);
  const totalPayablePaise = taxIgst + taxCgst + taxSgst;
  const totalItcPaise = eligIgst + eligCgst + eligSgst;
  const totalCashNoCrossPaise =
    igstRow.cashPayablePaise + cgstRow.cashPayablePaise + sgstRow.cashPayablePaise;

  const util = computeIndicativeUtilisation({
    taxPayable: payableHeads,
    itcAvailable: itcHeads,
  });

  return {
    from,
    to,
    returnPeriod: formatReturnPeriodMMYYYY(from),
    business: meta,
    table_3_1: {
      outward_taxable: {
        label: "(a) Outward taxable supplies (other than zero rated, nil rated and exempted)",
        taxablePaise: taxTaxable,
        taxable: fromPaise(taxTaxable),
        ...serializeHeads(payableHeads),
      },
      zero_rated: {
        label: "(b) Outward taxable supplies (zero rated)",
        taxablePaise: 0,
        taxable: "0.00",
        ...serializeHeads({ igst: 0, cgst: 0, sgst: 0 }),
        note: "Zero-rated supplies are not supported yet.",
      },
      nil_exempt: {
        label: "(c) Other outward supplies (Nil rated, exempted)",
        taxablePaise: nilTaxable,
        taxable: fromPaise(nilTaxable),
        ...serializeHeads({ igst: 0, cgst: 0, sgst: 0 }),
      },
      inward_rcm: {
        label: "(d) Inward supplies (liable to reverse charge)",
        taxablePaise: 0,
        taxable: "0.00",
        ...serializeHeads({ igst: 0, cgst: 0, sgst: 0 }),
        note: "Reverse charge supplies are not supported yet.",
      },
      non_gst: {
        label: "(e) Non-GST outward supplies",
        taxablePaise: 0,
        taxable: "0.00",
        ...serializeHeads({ igst: 0, cgst: 0, sgst: 0 }),
      },
    },
    table_3_2: unregInterRes.rows.map((r) => {
      const pos = resolvePosState(r.place_of_supply, meta.businessState);
      const taxablePaise = Number(r.taxable_paise);
      const igstPaise = Number(r.igst_paise);
      return {
        placeOfSupply: pos.code,
        placeOfSupplyName: pos.name,
        taxablePaise,
        igstPaise,
        taxable: fromPaise(taxablePaise),
        igst: fromPaise(igstPaise),
      };
    }),
    table_4: {
      all_other_itc: {
        label: "(A)(5) All other ITC (eligible bills net of vendor credits)",
        ...serializeHeads(itcHeads),
      },
      itc_reversed: {
        label: "(B) ITC Reversed",
        ...serializeHeads({ igst: 0, cgst: 0, sgst: 0 }),
        note: "Manual ITC reversal rules are not supported yet.",
      },
      net_itc: {
        label: "(C) Net ITC Available",
        ...serializeHeads(itcHeads),
      },
      ineligible_itc: {
        label: "(D) Ineligible ITC (informational)",
        ...serializeHeads({
          igst: ineligIgst,
          cgst: ineligCgst,
          sgst: ineligSgst,
        }),
      },
    },
    table_6_payment: {
      note: "Same-head comparison only (cross-head utilisation is not applied here; see indicative block below).",
      igst: igstRow,
      cgst: cgstRow,
      sgst: sgstRow,
      totalPayablePaise,
      totalItcPaise,
      totalCashPayablePaise: totalCashNoCrossPaise,
      totalPayable: fromPaise(totalPayablePaise),
      totalItc: fromPaise(totalItcPaise),
      totalCashPayable: fromPaise(totalCashNoCrossPaise),
      indicative_utilisation: {
        label: "Indicative Tax Payment After Standard Cross-Head ITC Utilisation",
        disclaimer:
          "Indicative computation following standard GST utilisation order (IGST -> IGST/CGST/SGST; CGST -> CGST/IGST; SGST -> SGST/IGST). Verify on the GST portal before payment.",
        paidByItc: serializeHeads(util.paidByItc),
        cashPayable: serializeHeads(util.cashPayable),
        carryForwardItc: serializeHeads(util.carryForwardItc),
      },
    },
  };
}

export async function getPurchaseRegister(
  userId: string,
  options?: { from?: string; to?: string; page?: number; pageSize?: number }
) {
  const { from, to, meta } = await resolveGstPeriod(
    userId,
    options?.from,
    options?.to
  );
  const page = Math.max(1, options?.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, options?.pageSize ?? 25));
  const offset = (page - 1) * pageSize;

  const baseCte = `
    WITH purchase_docs AS (
      SELECT
        'bill'::text AS doc_type,
        b.id,
        b.bill_number AS doc_number,
        b.internal_number,
        b.bill_date::text AS doc_date,
        c.name AS vendor_name,
        b.vendor_gstin_snapshot,
        b.place_of_supply,
        b.is_inter_state,
        COALESCE(SUM(ROUND(l.taxable_value * 100)::bigint), 0)::bigint AS taxable_paise,
        COALESCE(SUM(ROUND(l.igst_amount * 100)::bigint), 0)::bigint AS igst_paise,
        COALESCE(SUM(ROUND(l.cgst_amount * 100)::bigint), 0)::bigint AS cgst_paise,
        COALESCE(SUM(ROUND(l.sgst_amount * 100)::bigint), 0)::bigint AS sgst_paise,
        COALESCE(SUM(CASE WHEN l.itc_eligible THEN ROUND((l.igst_amount + l.cgst_amount + l.sgst_amount) * 100)::bigint ELSE 0 END), 0)::bigint AS eligible_itc_paise,
        COALESCE(SUM(CASE WHEN NOT l.itc_eligible THEN ROUND((l.igst_amount + l.cgst_amount + l.sgst_amount) * 100)::bigint ELSE 0 END), 0)::bigint AS ineligible_gst_paise,
        ROUND(b.total * 100)::bigint AS total_paise
      FROM accounting_bills b
      LEFT JOIN accounting_contacts c ON c.id = b.contact_id
      LEFT JOIN accounting_bill_items l ON l.bill_id = b.id AND l.deleted_at IS NULL
      WHERE b.user_id = $1
        AND b.deleted_at IS NULL
        AND b.status IN ('open', 'partially_paid', 'paid')
        AND b.bill_date >= $2::date
        AND b.bill_date <= $3::date
      GROUP BY b.id, c.name
      UNION ALL
      SELECT
        'vendor_credit'::text AS doc_type,
        vc.id,
        vc.vendor_credit_number AS doc_number,
        vc.vendor_reference AS internal_number,
        vc.vendor_credit_date::text AS doc_date,
        c.name AS vendor_name,
        vc.vendor_gstin_snapshot,
        vc.place_of_supply,
        vc.is_inter_state,
        -COALESCE(SUM(ROUND(l.taxable_value * 100)::bigint), 0)::bigint AS taxable_paise,
        -COALESCE(SUM(ROUND(l.igst_amount * 100)::bigint), 0)::bigint AS igst_paise,
        -COALESCE(SUM(ROUND(l.cgst_amount * 100)::bigint), 0)::bigint AS cgst_paise,
        -COALESCE(SUM(ROUND(l.sgst_amount * 100)::bigint), 0)::bigint AS sgst_paise,
        -COALESCE(SUM(CASE WHEN l.itc_eligible THEN ROUND((l.igst_amount + l.cgst_amount + l.sgst_amount) * 100)::bigint ELSE 0 END), 0)::bigint AS eligible_itc_paise,
        -COALESCE(SUM(CASE WHEN NOT l.itc_eligible THEN ROUND((l.igst_amount + l.cgst_amount + l.sgst_amount) * 100)::bigint ELSE 0 END), 0)::bigint AS ineligible_gst_paise,
        -ROUND(vc.total * 100)::bigint AS total_paise
      FROM accounting_vendor_credits vc
      LEFT JOIN accounting_contacts c ON c.id = vc.contact_id
      LEFT JOIN accounting_vendor_credit_items l ON l.vendor_credit_id = vc.id AND l.deleted_at IS NULL
      WHERE vc.user_id = $1
        AND vc.deleted_at IS NULL
        AND vc.status IN ('open', 'closed')
        AND vc.vendor_credit_date >= $2::date
        AND vc.vendor_credit_date <= $3::date
      GROUP BY vc.id, c.name
    )
  `;

  const [sumRes, listRes] = await Promise.all([
    query<{
      doc_count: string;
      taxable_paise: string;
      igst_paise: string;
      cgst_paise: string;
      sgst_paise: string;
      eligible_itc_paise: string;
      ineligible_gst_paise: string;
      total_paise: string;
    }>(
      `${baseCte}
       SELECT
         COUNT(*)::int::text AS doc_count,
         COALESCE(SUM(taxable_paise), 0)::bigint::text AS taxable_paise,
         COALESCE(SUM(igst_paise), 0)::bigint::text AS igst_paise,
         COALESCE(SUM(cgst_paise), 0)::bigint::text AS cgst_paise,
         COALESCE(SUM(sgst_paise), 0)::bigint::text AS sgst_paise,
         COALESCE(SUM(eligible_itc_paise), 0)::bigint::text AS eligible_itc_paise,
         COALESCE(SUM(ineligible_gst_paise), 0)::bigint::text AS ineligible_gst_paise,
         COALESCE(SUM(total_paise), 0)::bigint::text AS total_paise
       FROM purchase_docs`,
      [userId, from, to]
    ),
    query<{
      doc_type: "bill" | "vendor_credit";
      id: string;
      doc_number: string;
      internal_number: string | null;
      doc_date: string;
      vendor_name: string | null;
      vendor_gstin_snapshot: string | null;
      place_of_supply: string | null;
      is_inter_state: boolean;
      taxable_paise: string;
      igst_paise: string;
      cgst_paise: string;
      sgst_paise: string;
      eligible_itc_paise: string;
      ineligible_gst_paise: string;
      total_paise: string;
    }>(
      `${baseCte}
       SELECT
         doc_type, id, doc_number, internal_number, doc_date,
         vendor_name, vendor_gstin_snapshot, place_of_supply, is_inter_state,
         taxable_paise::text, igst_paise::text, cgst_paise::text, sgst_paise::text,
         eligible_itc_paise::text, ineligible_gst_paise::text, total_paise::text
       FROM purchase_docs
       ORDER BY doc_date ASC, doc_number ASC
       LIMIT $4 OFFSET $5`,
      [userId, from, to, pageSize, offset]
    ),
  ]);

  const s = sumRes.rows[0];
  const totalCount = Number(s?.doc_count ?? 0);
  return {
    from,
    to,
    business: meta,
    rows: listRes.rows.map((r) => {
      const pos = resolvePosState(r.place_of_supply, meta.businessState);
      return {
        docType: r.doc_type,
        id: r.id,
        number: r.doc_number,
        internalNumber: r.internal_number,
        date: r.doc_date,
        vendorName: r.vendor_name,
        vendorGstin: r.vendor_gstin_snapshot,
        placeOfSupply: pos.code,
        placeOfSupplyName: pos.name,
        isInterState: r.is_inter_state,
        taxablePaise: Number(r.taxable_paise),
        igstPaise: Number(r.igst_paise),
        cgstPaise: Number(r.cgst_paise),
        sgstPaise: Number(r.sgst_paise),
        eligibleItcPaise: Number(r.eligible_itc_paise),
        ineligibleGstPaise: Number(r.ineligible_gst_paise),
        totalPaise: Number(r.total_paise),
        taxable: fromPaise(Number(r.taxable_paise)),
        igst: fromPaise(Number(r.igst_paise)),
        cgst: fromPaise(Number(r.cgst_paise)),
        sgst: fromPaise(Number(r.sgst_paise)),
        eligibleItc: fromPaise(Number(r.eligible_itc_paise)),
        ineligibleGst: fromPaise(Number(r.ineligible_gst_paise)),
        total: fromPaise(Number(r.total_paise)),
      };
    }),
    totals: {
      count: totalCount,
      taxablePaise: Number(s?.taxable_paise ?? 0),
      igstPaise: Number(s?.igst_paise ?? 0),
      cgstPaise: Number(s?.cgst_paise ?? 0),
      sgstPaise: Number(s?.sgst_paise ?? 0),
      eligibleItcPaise: Number(s?.eligible_itc_paise ?? 0),
      ineligibleGstPaise: Number(s?.ineligible_gst_paise ?? 0),
      totalPaise: Number(s?.total_paise ?? 0),
      taxable: fromPaise(Number(s?.taxable_paise ?? 0)),
      igst: fromPaise(Number(s?.igst_paise ?? 0)),
      cgst: fromPaise(Number(s?.cgst_paise ?? 0)),
      sgst: fromPaise(Number(s?.sgst_paise ?? 0)),
      eligibleItc: fromPaise(Number(s?.eligible_itc_paise ?? 0)),
      ineligibleGst: fromPaise(Number(s?.ineligible_gst_paise ?? 0)),
      total: fromPaise(Number(s?.total_paise ?? 0)),
    },
    pagination: {
      page,
      pageSize,
      total: totalCount,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    },
  };
}

export interface GstIssueItem {
  docType: "settings" | "invoice" | "credit_note" | "bill" | "vendor_credit";
  docId: string | null;
  docNumber: string | null;
  date: string | null;
  message: string;
  href: string;
}

export interface GstIssueGroup {
  code: string;
  title: string;
  severity: "error" | "warning" | "info";
  count: number;
  items: GstIssueItem[];
}

export async function getGstIssues(
  userId: string,
  options?: { from?: string; to?: string }
) {
  const { from, to, meta } = await resolveGstPeriod(
    userId,
    options?.from,
    options?.to
  );

  const groups: GstIssueGroup[] = [];
  const pushGroup = (
    code: string,
    title: string,
    severity: "error" | "warning" | "info",
    items: GstIssueItem[]
  ) => {
    if (items.length > 0) {
      groups.push({ code, title, severity, count: items.length, items });
    }
  };

  if (!meta.businessGstin) {
    pushGroup("business_gstin_missing", "Business GSTIN is missing", "warning", [
      {
        docType: "settings",
        docId: null,
        docNumber: "Settings",
        date: null,
        message: "Add your business GSTIN in Accounting Settings before filing.",
        href: "/accounting/settings",
      },
    ]);
  }
  if (!meta.businessStateCode) {
    pushGroup("business_state_missing", "Business state is missing", "warning", [
      {
        docType: "settings",
        docId: null,
        docNumber: "Settings",
        date: null,
        message: "Set your business state in Accounting Settings.",
        href: "/accounting/settings",
      },
    ]);
  }

  const [invRows, cnRows, billRows, vcRows, invHsnMissing, cnHsnMissing, rateCheckRows] =
    await Promise.all([
      query<{
        id: string;
        invoice_number: string;
        issue_date: string;
        customer_gstin_snapshot: string | null;
        place_of_supply: string | null;
        is_inter_state: boolean;
      }>(
        `SELECT id, invoice_number, issue_date::text AS issue_date,
                customer_gstin_snapshot, place_of_supply, is_inter_state
         FROM accounting_invoices
         WHERE user_id = $1 AND deleted_at IS NULL
           AND status IN ('sent', 'partially_paid', 'paid')
           AND issue_date >= $2::date AND issue_date <= $3::date`,
        [userId, from, to]
      ),
      query<{
        id: string;
        credit_note_number: string;
        credit_note_date: string;
        customer_gstin_snapshot: string | null;
        place_of_supply: string | null;
        is_inter_state: boolean;
        linked_invoice_date: string | null;
        linked_invoice_number: string | null;
      }>(
        `SELECT cn.id, cn.credit_note_number, cn.credit_note_date::text AS credit_note_date,
                cn.customer_gstin_snapshot, cn.place_of_supply, cn.is_inter_state,
                inv.issue_date::text AS linked_invoice_date,
                inv.invoice_number AS linked_invoice_number
         FROM accounting_credit_notes cn
         LEFT JOIN accounting_invoices inv ON inv.id = cn.invoice_id AND inv.deleted_at IS NULL
         WHERE cn.user_id = $1 AND cn.deleted_at IS NULL
           AND cn.status IN ('open', 'closed')
           AND cn.credit_note_date >= $2::date AND cn.credit_note_date <= $3::date`,
        [userId, from, to]
      ),
      query<{
        id: string;
        bill_number: string;
        bill_date: string;
        vendor_gstin_snapshot: string | null;
        place_of_supply: string | null;
        has_eligible_itc: boolean;
      }>(
        `SELECT b.id, b.bill_number, b.bill_date::text AS bill_date,
                b.vendor_gstin_snapshot, b.place_of_supply,
                EXISTS (
                  SELECT 1 FROM accounting_bill_items l
                  WHERE l.bill_id = b.id AND l.deleted_at IS NULL
                    AND l.itc_eligible = TRUE
                    AND (l.igst_amount + l.cgst_amount + l.sgst_amount) > 0
                ) AS has_eligible_itc
         FROM accounting_bills b
         WHERE b.user_id = $1 AND b.deleted_at IS NULL
           AND b.status IN ('open', 'partially_paid', 'paid')
           AND b.bill_date >= $2::date AND b.bill_date <= $3::date`,
        [userId, from, to]
      ),
      query<{
        id: string;
        vendor_credit_number: string;
        vendor_credit_date: string;
      }>(
        `SELECT id, vendor_credit_number, vendor_credit_date::text AS vendor_credit_date
         FROM accounting_vendor_credits
         WHERE user_id = $1 AND deleted_at IS NULL
           AND status IN ('open', 'closed')
           AND vendor_credit_date >= $2::date AND vendor_credit_date <= $3::date`,
        [userId, from, to]
      ),
      query<{ id: string; invoice_number: string; issue_date: string }>(
        `SELECT DISTINCT i.id, i.invoice_number, i.issue_date::text AS issue_date
         FROM accounting_invoices i
         INNER JOIN accounting_invoice_items l ON l.invoice_id = i.id AND l.deleted_at IS NULL
         WHERE i.user_id = $1 AND i.deleted_at IS NULL
           AND i.status IN ('sent', 'partially_paid', 'paid')
           AND i.issue_date >= $2::date AND i.issue_date <= $3::date
           AND NULLIF(TRIM(l.hsn_code), '') IS NULL`,
        [userId, from, to]
      ),
      query<{ id: string; credit_note_number: string; credit_note_date: string }>(
        `SELECT DISTINCT cn.id, cn.credit_note_number, cn.credit_note_date::text AS credit_note_date
         FROM accounting_credit_notes cn
         INNER JOIN accounting_credit_note_items l ON l.credit_note_id = cn.id AND l.deleted_at IS NULL
         WHERE cn.user_id = $1 AND cn.deleted_at IS NULL
           AND cn.status IN ('open', 'closed')
           AND cn.credit_note_date >= $2::date AND cn.credit_note_date <= $3::date
           AND NULLIF(TRIM(l.hsn_code), '') IS NULL`,
        [userId, from, to]
      ),
      query<{
        doc_type: "invoice" | "credit_note" | "bill" | "vendor_credit";
        id: string;
        doc_number: string;
        doc_date: string;
        gst_rate: string;
      }>(
        `SELECT DISTINCT 'invoice'::text AS doc_type, i.id, i.invoice_number AS doc_number,
                i.issue_date::text AS doc_date, l.gst_rate::numeric(5,2)::text AS gst_rate
         FROM accounting_invoices i
         INNER JOIN accounting_invoice_items l ON l.invoice_id = i.id AND l.deleted_at IS NULL
         WHERE i.user_id = $1 AND i.deleted_at IS NULL
           AND i.status IN ('sent', 'partially_paid', 'paid')
           AND i.issue_date >= $2::date AND i.issue_date <= $3::date
         UNION ALL
         SELECT DISTINCT 'credit_note'::text, cn.id, cn.credit_note_number,
                cn.credit_note_date::text, l.gst_rate::numeric(5,2)::text
         FROM accounting_credit_notes cn
         INNER JOIN accounting_credit_note_items l ON l.credit_note_id = cn.id AND l.deleted_at IS NULL
         WHERE cn.user_id = $1 AND cn.deleted_at IS NULL
           AND cn.status IN ('open', 'closed')
           AND cn.credit_note_date >= $2::date AND cn.credit_note_date <= $3::date
         UNION ALL
         SELECT DISTINCT 'bill'::text, b.id, b.bill_number,
                b.bill_date::text, l.gst_rate::numeric(5,2)::text
         FROM accounting_bills b
         INNER JOIN accounting_bill_items l ON l.bill_id = b.id AND l.deleted_at IS NULL
         WHERE b.user_id = $1 AND b.deleted_at IS NULL
           AND b.status IN ('open', 'partially_paid', 'paid')
           AND b.bill_date >= $2::date AND b.bill_date <= $3::date
         UNION ALL
         SELECT DISTINCT 'vendor_credit'::text, vc.id, vc.vendor_credit_number,
                vc.vendor_credit_date::text, l.gst_rate::numeric(5,2)::text
         FROM accounting_vendor_credits vc
         INNER JOIN accounting_vendor_credit_items l ON l.vendor_credit_id = vc.id AND l.deleted_at IS NULL
         WHERE vc.user_id = $1 AND vc.deleted_at IS NULL
           AND vc.status IN ('open', 'closed')
           AND vc.vendor_credit_date >= $2::date AND vc.vendor_credit_date <= $3::date`,
        [userId, from, to]
      ),
    ]);

  const invalidGstinItems: GstIssueItem[] = [];
  const missingPosItems: GstIssueItem[] = [];
  const posMismatchItems: GstIssueItem[] = [];
  const cnBeforeInvItems: GstIssueItem[] = [];
  const lockedPeriodItems: GstIssueItem[] = [];

  for (const inv of invRows.rows) {
    if (inv.customer_gstin_snapshot && inv.customer_gstin_snapshot.trim() !== "") {
      const check = validateGstin(inv.customer_gstin_snapshot);
      if (!check.valid) {
        invalidGstinItems.push({
          docType: "invoice",
          docId: inv.id,
          docNumber: inv.invoice_number,
          date: inv.issue_date,
          message: `Invalid customer GSTIN "${inv.customer_gstin_snapshot}" (${check.reason}); reported as B2C until fixed.`,
          href: `/accounting/invoices/${inv.id}`,
        });
      }
    }
    const posCode = normalizeStateCode(inv.place_of_supply);
    if (!posCode) {
      missingPosItems.push({
        docType: "invoice",
        docId: inv.id,
        docNumber: inv.invoice_number,
        date: inv.issue_date,
        message: "Place of supply is missing on invoice.",
        href: `/accounting/invoices/${inv.id}`,
      });
    } else if (meta.businessStateCode) {
      const expectedInter = posCode !== meta.businessStateCode;
      if (expectedInter !== inv.is_inter_state) {
        posMismatchItems.push({
          docType: "invoice",
          docId: inv.id,
          docNumber: inv.invoice_number,
          date: inv.issue_date,
          message: `Place of supply (${posCode}) vs business state (${meta.businessStateCode}) disagrees with is_inter_state=${inv.is_inter_state}.`,
          href: `/accounting/invoices/${inv.id}`,
        });
      }
    }
    if (meta.lockDate && inv.issue_date <= meta.lockDate) {
      lockedPeriodItems.push({
        docType: "invoice",
        docId: inv.id,
        docNumber: inv.invoice_number,
        date: inv.issue_date,
        message: `Dated on or before lock date (${meta.lockDate}).`,
        href: `/accounting/invoices/${inv.id}`,
      });
    }
  }

  for (const cn of cnRows.rows) {
    if (cn.customer_gstin_snapshot && cn.customer_gstin_snapshot.trim() !== "") {
      const check = validateGstin(cn.customer_gstin_snapshot);
      if (!check.valid) {
        invalidGstinItems.push({
          docType: "credit_note",
          docId: cn.id,
          docNumber: cn.credit_note_number,
          date: cn.credit_note_date,
          message: `Invalid customer GSTIN "${cn.customer_gstin_snapshot}" (${check.reason}).`,
          href: `/accounting/credit-notes/${cn.id}`,
        });
      }
    }
    const posCode = normalizeStateCode(cn.place_of_supply);
    if (!posCode) {
      missingPosItems.push({
        docType: "credit_note",
        docId: cn.id,
        docNumber: cn.credit_note_number,
        date: cn.credit_note_date,
        message: "Place of supply is missing on credit note.",
        href: `/accounting/credit-notes/${cn.id}`,
      });
    } else if (meta.businessStateCode) {
      const expectedInter = posCode !== meta.businessStateCode;
      if (expectedInter !== cn.is_inter_state) {
        posMismatchItems.push({
          docType: "credit_note",
          docId: cn.id,
          docNumber: cn.credit_note_number,
          date: cn.credit_note_date,
          message: `Place of supply (${posCode}) vs business state (${meta.businessStateCode}) disagrees with is_inter_state=${cn.is_inter_state}.`,
          href: `/accounting/credit-notes/${cn.id}`,
        });
      }
    }
    if (cn.linked_invoice_date && cn.credit_note_date < cn.linked_invoice_date) {
      cnBeforeInvItems.push({
        docType: "credit_note",
        docId: cn.id,
        docNumber: cn.credit_note_number,
        date: cn.credit_note_date,
        message: `Credit note dated (${cn.credit_note_date}) before linked invoice ${cn.linked_invoice_number} (${cn.linked_invoice_date}).`,
        href: `/accounting/credit-notes/${cn.id}`,
      });
    }
    if (meta.lockDate && cn.credit_note_date <= meta.lockDate) {
      lockedPeriodItems.push({
        docType: "credit_note",
        docId: cn.id,
        docNumber: cn.credit_note_number,
        date: cn.credit_note_date,
        message: `Dated on or before lock date (${meta.lockDate}).`,
        href: `/accounting/credit-notes/${cn.id}`,
      });
    }
  }

  const unregVendorItcItems: GstIssueItem[] = [];
  const billMissingPosItems: GstIssueItem[] = [];
  for (const b of billRows.rows) {
    if (b.has_eligible_itc && (!b.vendor_gstin_snapshot || !validateGstin(b.vendor_gstin_snapshot).valid)) {
      unregVendorItcItems.push({
        docType: "bill",
        docId: b.id,
        docNumber: b.bill_number,
        date: b.bill_date,
        message: "Bill claims ITC without a valid vendor GSTIN.",
        href: `/accounting/bills/${b.id}`,
      });
    }
    if (!normalizeStateCode(b.place_of_supply)) {
      billMissingPosItems.push({
        docType: "bill",
        docId: b.id,
        docNumber: b.bill_number,
        date: b.bill_date,
        message: "Place of supply is missing on bill.",
        href: `/accounting/bills/${b.id}`,
      });
    }
    if (meta.lockDate && b.bill_date <= meta.lockDate) {
      lockedPeriodItems.push({
        docType: "bill",
        docId: b.id,
        docNumber: b.bill_number,
        date: b.bill_date,
        message: `Dated on or before lock date (${meta.lockDate}).`,
        href: `/accounting/bills/${b.id}`,
      });
    }
  }
  for (const vc of vcRows.rows) {
    if (meta.lockDate && vc.vendor_credit_date <= meta.lockDate) {
      lockedPeriodItems.push({
        docType: "vendor_credit",
        docId: vc.id,
        docNumber: vc.vendor_credit_number,
        date: vc.vendor_credit_date,
        message: `Dated on or before lock date (${meta.lockDate}).`,
        href: `/accounting/vendor-credits/${vc.id}`,
      });
    }
  }

  const missingHsnItems: GstIssueItem[] = [
    ...invHsnMissing.rows.map((r) => ({
      docType: "invoice" as const,
      docId: r.id,
      docNumber: r.invoice_number,
      date: r.issue_date,
      message: "One or more lines are missing HSN/SAC code.",
      href: `/accounting/invoices/${r.id}`,
    })),
    ...cnHsnMissing.rows.map((r) => ({
      docType: "credit_note" as const,
      docId: r.id,
      docNumber: r.credit_note_number,
      date: r.credit_note_date,
      message: "One or more lines are missing HSN/SAC code.",
      href: `/accounting/credit-notes/${r.id}`,
    })),
  ];

  const unsupportedRateItems: GstIssueItem[] = [];
  for (const r of rateCheckRows.rows) {
    const rate = Number(r.gst_rate);
    if (!isSupportedGstRate(rate)) {
      const pathMap = {
        invoice: "invoices",
        credit_note: "credit-notes",
        bill: "bills",
        vendor_credit: "vendor-credits",
      } as const;
      unsupportedRateItems.push({
        docType: r.doc_type,
        docId: r.id,
        docNumber: r.doc_number,
        date: r.doc_date,
        message: `GST rate ${rate}% is not in the standard supported rate list.`,
        href: `/accounting/${pathMap[r.doc_type]}/${r.id}`,
      });
    }
  }

  pushGroup("invalid_customer_gstin", "Invalid customer GSTIN", "error", invalidGstinItems);
  pushGroup("missing_place_of_supply", "Missing place of supply (sales)", "error", missingPosItems);
  pushGroup("pos_interstate_mismatch", "Place of supply vs inter-state mismatch", "error", posMismatchItems);
  pushGroup("missing_hsn", "Missing HSN/SAC code", "warning", missingHsnItems);
  pushGroup("unsupported_gst_rate", "Unsupported GST rate", "warning", unsupportedRateItems);
  pushGroup("unregistered_vendor_itc", "Bills claiming ITC without valid vendor GSTIN", "warning", unregVendorItcItems);
  pushGroup("bill_missing_pos", "Bills missing place of supply", "warning", billMissingPosItems);
  pushGroup("credit_note_before_invoice", "Credit notes dated before linked invoice", "warning", cnBeforeInvItems);
  pushGroup("posted_in_locked_period", "Documents in locked period (informational)", "info", lockedPeriodItems);

  const totalIssues = groups.reduce((s, g) => s + g.count, 0);
  const errorCount = groups
    .filter((g) => g.severity === "error")
    .reduce((s, g) => s + g.count, 0);
  const warningCount = groups
    .filter((g) => g.severity === "warning")
    .reduce((s, g) => s + g.count, 0);

  return {
    from,
    to,
    totalIssues,
    errorCount,
    warningCount,
    groups,
  };
}

export async function getGstReconciliation(
  userId: string,
  options?: { from?: string; to?: string }
) {
  const { from, to } = await resolveGstPeriod(userId, options?.from, options?.to);
  const gstr3b = await getGstr3b(userId, { from, to });

  const gstKeys = [
    SYSTEM_KEYS.GST_OUTPUT_IGST,
    SYSTEM_KEYS.GST_OUTPUT_CGST,
    SYSTEM_KEYS.GST_OUTPUT_SGST,
    SYSTEM_KEYS.GST_INPUT_IGST,
    SYSTEM_KEYS.GST_INPUT_CGST,
    SYSTEM_KEYS.GST_INPUT_SGST,
  ];

  const [ledgerRes, manualRes] = await Promise.all([
    query<{
      system_key: string;
      debit_paise: string;
      credit_paise: string;
    }>(
      `SELECT a.system_key,
              COALESCE(SUM(l.debit_paise), 0)::bigint::text AS debit_paise,
              COALESCE(SUM(l.credit_paise), 0)::bigint::text AS credit_paise
       FROM accounting_accounts a
       LEFT JOIN accounting_ledger_lines l
         ON l.account_id = a.id AND l.user_id = a.user_id
       LEFT JOIN accounting_ledger_entries e
         ON e.id = l.entry_id
        AND e.entry_date >= $2::date
        AND e.entry_date <= $3::date
       WHERE a.user_id = $1
         AND a.deleted_at IS NULL
         AND a.system_key = ANY($4::text[])
       GROUP BY a.system_key`,
      [userId, from, to, gstKeys]
    ),
    query<{
      entry_id: string;
      entry_number: string;
      entry_date: string;
      source_type: string;
      narration: string;
      system_key: string;
      account_name: string;
      debit_paise: string;
      credit_paise: string;
    }>(
      `SELECT e.id AS entry_id, e.entry_number::text AS entry_number,
              e.entry_date::text AS entry_date, e.source_type, e.narration,
              a.system_key, a.name AS account_name,
              l.debit_paise::text AS debit_paise, l.credit_paise::text AS credit_paise
       FROM accounting_ledger_lines l
       INNER JOIN accounting_ledger_entries e ON e.id = l.entry_id
       INNER JOIN accounting_accounts a ON a.id = l.account_id
       WHERE l.user_id = $1
         AND e.entry_date >= $2::date
         AND e.entry_date <= $3::date
         AND e.source_type IN ('manual', 'adjustment')
         AND a.system_key = ANY($4::text[])
       ORDER BY e.entry_date ASC, e.entry_number ASC`,
      [userId, from, to, gstKeys]
    ),
  ]);

  const ledgerMap = new Map(
    ledgerRes.rows.map((r) => [
      r.system_key,
      { debit: Number(r.debit_paise), credit: Number(r.credit_paise) },
    ])
  );

  const outIgstLedger =
    (ledgerMap.get(SYSTEM_KEYS.GST_OUTPUT_IGST)?.credit ?? 0) -
    (ledgerMap.get(SYSTEM_KEYS.GST_OUTPUT_IGST)?.debit ?? 0);
  const outCgstLedger =
    (ledgerMap.get(SYSTEM_KEYS.GST_OUTPUT_CGST)?.credit ?? 0) -
    (ledgerMap.get(SYSTEM_KEYS.GST_OUTPUT_CGST)?.debit ?? 0);
  const outSgstLedger =
    (ledgerMap.get(SYSTEM_KEYS.GST_OUTPUT_SGST)?.credit ?? 0) -
    (ledgerMap.get(SYSTEM_KEYS.GST_OUTPUT_SGST)?.debit ?? 0);

  const inIgstLedger =
    (ledgerMap.get(SYSTEM_KEYS.GST_INPUT_IGST)?.debit ?? 0) -
    (ledgerMap.get(SYSTEM_KEYS.GST_INPUT_IGST)?.credit ?? 0);
  const inCgstLedger =
    (ledgerMap.get(SYSTEM_KEYS.GST_INPUT_CGST)?.debit ?? 0) -
    (ledgerMap.get(SYSTEM_KEYS.GST_INPUT_CGST)?.credit ?? 0);
  const inSgstLedger =
    (ledgerMap.get(SYSTEM_KEYS.GST_INPUT_SGST)?.debit ?? 0) -
    (ledgerMap.get(SYSTEM_KEYS.GST_INPUT_SGST)?.credit ?? 0);

  const makeHeadRow = (
    head: string,
    side: "output" | "input",
    reportPaise: number,
    ledgerPaise: number
  ) => {
    const differencePaise = reportPaise - ledgerPaise;
    return {
      head,
      side,
      reportPaise,
      ledgerPaise,
      differencePaise,
      report: fromPaise(reportPaise),
      ledger: fromPaise(ledgerPaise),
      difference: fromPaise(differencePaise),
      matches: differencePaise === 0,
    };
  };

  const rows = [
    makeHeadRow("Output IGST", "output", gstr3b.table_3_1.outward_taxable.igstPaise, outIgstLedger),
    makeHeadRow("Output CGST", "output", gstr3b.table_3_1.outward_taxable.cgstPaise, outCgstLedger),
    makeHeadRow("Output SGST", "output", gstr3b.table_3_1.outward_taxable.sgstPaise, outSgstLedger),
    makeHeadRow("Input IGST (ITC)", "input", gstr3b.table_4.net_itc.igstPaise, inIgstLedger),
    makeHeadRow("Input CGST (ITC)", "input", gstr3b.table_4.net_itc.cgstPaise, inCgstLedger),
    makeHeadRow("Input SGST (ITC)", "input", gstr3b.table_4.net_itc.sgstPaise, inSgstLedger),
  ];

  return {
    from,
    to,
    matches: rows.every((r) => r.matches),
    rows,
    manual_adjustments: manualRes.rows.map((m) => ({
      entryId: m.entry_id,
      entryNumber: m.entry_number,
      entryDate: m.entry_date,
      sourceType: m.source_type,
      narration: m.narration,
      accountName: m.account_name,
      debitPaise: Number(m.debit_paise),
      creditPaise: Number(m.credit_paise),
      debit: fromPaise(Number(m.debit_paise)),
      credit: fromPaise(Number(m.credit_paise)),
    })),
  };
}
