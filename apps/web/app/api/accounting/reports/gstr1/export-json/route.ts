import { NextResponse } from "next/server";
import { buildAuditContext, recordAudit } from "@/lib/accounting/audit";
import { getGstr1, getGstr1Documents } from "@/lib/accounting/gst-reports";
import { requireAuthUser } from "@/lib/accounting/helpers";
import { fromPaiseNumber } from "@/lib/accounting/money";
import { forbiddenResponse, requireRole } from "@/lib/accounting/permissions";
import { ReportValidationError } from "@/lib/accounting/reports";

/**
 * Best-effort GSTR-1 JSON export for the GST Offline Tool.
 * Schema notes (followed from memory of GSTN offline JSON v3.x; verify before filing):
 * - Top-level: gstin, fp (MMYYYY), b2b, b2cl, b2cs, cdnr, cdnur, nil, hsn, doc_issue.
 * - Exact field names for certain optional sub-objects (e.g. inv_typ, chksum, hsn.data vs hsn_b2b)
 *   may vary by GSTN offline tool version — labelled as draft and must be verified before portal upload.
 */
export async function GET(request: Request) {
  const authResult = await requireAuthUser(request);
  if ("response" in authResult) return authResult.response;
  const { businessId: userId, actorId } = authResult;

  const roleCheck = await requireRole(["owner", "accountant", "staff"], authResult);
  if (!roleCheck.ok) return forbiddenResponse();

  const url = new URL(request.url);
  const from = url.searchParams.get("from")?.trim() || undefined;
  const to = url.searchParams.get("to")?.trim() || undefined;

  try {
    const gstr1 = await getGstr1(userId, { from, to });
    const [b2bDocs, b2clDocs, cdnrDocs, cdnurDocs] = await Promise.all([
      getGstr1Documents(userId, { from: gstr1.from, to: gstr1.to, section: "b2b", page: 1, pageSize: 100 }),
      getGstr1Documents(userId, { from: gstr1.from, to: gstr1.to, section: "b2cl", page: 1, pageSize: 100 }),
      getGstr1Documents(userId, { from: gstr1.from, to: gstr1.to, section: "cdnr", page: 1, pageSize: 100 }),
      getGstr1Documents(userId, { from: gstr1.from, to: gstr1.to, section: "cdnur", page: 1, pageSize: 100 }),
    ]);

    // Group B2B by customer GSTIN
    type DocRow = (typeof b2bDocs.rows)[number];
    const b2bByGstin = new Map<string, DocRow[]>();
    for (const row of b2bDocs.rows) {
      const gstin = row.customerGstin || "";
      const arr = b2bByGstin.get(gstin) ?? [];
      arr.push(row);
      b2bByGstin.set(gstin, arr);
    }

    // Group CDNR by customer GSTIN
    const cdnrByGstin = new Map<string, DocRow[]>();
    for (const row of cdnrDocs.rows) {
      const gstin = row.customerGstin || "";
      const arr = cdnrByGstin.get(gstin) ?? [];
      arr.push(row);
      cdnrByGstin.set(gstin, arr);
    }

    const payload = {
      gstin: gstr1.business.businessGstin || "",
      fp: gstr1.returnPeriod,
      _draft_notice: "Draft export — verify against current GSTN offline tool schema before filing.",
      b2b: Array.from(b2bByGstin.entries()).map(([ctin, invs]) => ({
        ctin,
        inv: invs.map((inv) => ({
          inum: inv.number,
          idt: inv.date.split("-").reverse().join("-"),
          val: fromPaiseNumber(inv.valuePaise),
          pos: inv.placeOfSupply || "",
          rchrg: "N",
          inv_typ: "R",
          itms: inv.rates.map((r, idx) => ({
            num: idx + 1,
            itm_det: {
              rt: r.gstRate,
              txval: fromPaiseNumber(r.taxablePaise),
              iamt: fromPaiseNumber(r.igstPaise),
              camt: fromPaiseNumber(r.cgstPaise),
              samt: fromPaiseNumber(r.sgstPaise),
              csamt: 0,
            },
          })),
        })),
      })),
      b2cl: b2clDocs.rows.map((inv) => ({
        pos: inv.placeOfSupply || "",
        inv: [
          {
            inum: inv.number,
            idt: inv.date.split("-").reverse().join("-"),
            val: fromPaiseNumber(inv.valuePaise),
            itms: inv.rates.map((r, idx) => ({
              num: idx + 1,
              itm_det: {
                rt: r.gstRate,
                txval: fromPaiseNumber(r.taxablePaise),
                iamt: fromPaiseNumber(r.igstPaise),
                csamt: 0,
              },
            })),
          },
        ],
      })),
      b2cs: gstr1.b2cs.rows.map((r) => ({
        sply_ty: r.supplyType === "inter" ? "INTER" : "INTRA",
        pos: r.placeOfSupply || "",
        typ: "OE",
        rt: r.gstRate,
        txval: fromPaiseNumber(r.taxablePaise),
        iamt: fromPaiseNumber(r.igstPaise),
        camt: fromPaiseNumber(r.cgstPaise),
        samt: fromPaiseNumber(r.sgstPaise),
        csamt: 0,
      })),
      cdnr: Array.from(cdnrByGstin.entries()).map(([ctin, notes]) => ({
        ctin,
        nt: notes.map((cn) => ({
          nt_num: cn.number,
          nt_dt: cn.date.split("-").reverse().join("-"),
          ntty: "C",
          val: fromPaiseNumber(cn.valuePaise),
          pos: cn.placeOfSupply || "",
          rchrg: "N",
          inv_typ: "R",
          itms: cn.rates.map((r, idx) => ({
            num: idx + 1,
            itm_det: {
              rt: r.gstRate,
              txval: fromPaiseNumber(r.taxablePaise),
              iamt: fromPaiseNumber(r.igstPaise),
              camt: fromPaiseNumber(r.cgstPaise),
              samt: fromPaiseNumber(r.sgstPaise),
              csamt: 0,
            },
          })),
        })),
      })),
      cdnur: cdnurDocs.rows.map((cn) => ({
        typ: "B2CL",
        nt_num: cn.number,
        nt_dt: cn.date.split("-").reverse().join("-"),
        ntty: "C",
        val: fromPaiseNumber(cn.valuePaise),
        pos: cn.placeOfSupply || "",
        itms: cn.rates.map((r, idx) => ({
          num: idx + 1,
          itm_det: {
            rt: r.gstRate,
            txval: fromPaiseNumber(r.taxablePaise),
            iamt: fromPaiseNumber(r.igstPaise),
            csamt: 0,
          },
        })),
      })),
      nil: {
        inv: [
          {
            sply_ty: "INTRAB2B",
            nil_amt: fromPaiseNumber(gstr1.nil_rated.intraRegisteredPaise),
            expt_amt: 0,
            ngsup_amt: 0,
          },
          {
            sply_ty: "INTERB2B",
            nil_amt: fromPaiseNumber(gstr1.nil_rated.interRegisteredPaise),
            expt_amt: 0,
            ngsup_amt: 0,
          },
          {
            sply_ty: "INTRAB2C",
            nil_amt: fromPaiseNumber(gstr1.nil_rated.intraUnregisteredPaise),
            expt_amt: 0,
            ngsup_amt: 0,
          },
          {
            sply_ty: "INTERB2C",
            nil_amt: fromPaiseNumber(gstr1.nil_rated.interUnregisteredPaise),
            expt_amt: 0,
            ngsup_amt: 0,
          },
        ],
      },
      hsn: {
        data: gstr1.hsn_summary.map((h, idx) => ({
          num: idx + 1,
          hsn_sc: h.hsnCode || "",
          uqc: h.unit,
          qty: Number(h.quantity),
          rt: h.gstRate,
          val: fromPaiseNumber(h.totalPaise),
          txval: fromPaiseNumber(h.taxablePaise),
          iamt: fromPaiseNumber(h.igstPaise),
          camt: fromPaiseNumber(h.cgstPaise),
          samt: fromPaiseNumber(h.sgstPaise),
          csamt: 0,
        })),
      },
      doc_issue: {
        doc_det: gstr1.doc_summary.map((d, idx) => ({
          doc_num: idx + 1,
          doc_typ: d.label,
          docs: [
            {
              num: 1,
              from: d.fromNumber || "",
              to: d.toNumber || "",
              totnum: d.totalIssued,
              cancel: d.cancelledCount,
              net_issue: d.netIssued,
            },
          ],
        })),
      },
    };

    // Audit-only side effect: this GET export never mutates accounting data.
    try {
      const { withTransaction } = await import("@/lib/db");
      const auditCtx = await buildAuditContext(request);
      await withTransaction(async (client) => {
        await recordAudit(client, {
          userId,
          actor: auditCtx,
          action: "report.export_json",
          entityType: "report",
          entityLabel: `GSTR-1 ${gstr1.returnPeriod}`,
          summary: `GSTR-1 JSON export generated for ${gstr1.returnPeriod}`,
          related: { from: gstr1.from, to: gstr1.to },
        });
      });
    } catch (err) {
      console.error("[gstr1-export] audit failed (non-blocking):", err);
    }

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="gstr1-draft-${gstr1.returnPeriod}.json"`,
      },
    });
  } catch (err: unknown) {
    if (err instanceof ReportValidationError) {
      return NextResponse.json({ success: false, error: err.message }, { status: 400 });
    }
    throw err;
  }
}
