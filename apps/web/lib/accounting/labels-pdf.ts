import { encodeCode128B } from "@/lib/accounting/barcode";

const MM_TO_PT = 72 / 25.4;

function mm(v: number): number {
  return v * MM_TO_PT;
}

function pdfEscape(str: string): string {
  // Replace non-ASCII characters (like ₹) with "Rs." for WinAnsi Helvetica
  const ascii = str.replace(/₹/g, "Rs.").replace(/[^\x20-\x7E]/g, "?");
  return ascii.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

export interface PdfLabelItem {
  name: string;
  sku?: string | null;
  barcode?: string | null;
  bin_location?: string | null;
  sale_price: number;
  mrp?: number | null;
}

export interface PdfLabelsLayout {
  sheetWidthMm: number;
  sheetHeightMm: number;
  cols: number;
  widthMm: number;
  heightMm: number;
  marginTopMm: number;
  marginLeftMm: number;
  gapXMm: number;
  gapYMm: number;
  showPrice: boolean;
  showMrp?: boolean;
  showSku: boolean;
  showBin: boolean;
}

/**
 * Generates a pure vector PDF (Code 128-B bars + Helvetica text) in exact mm dimensions.
 */
export function buildLabelsPdfBlob(
  pages: PdfLabelItem[][],
  layout: PdfLabelsLayout
): Blob {
  const pageW = mm(layout.sheetWidthMm);
  const pageH = mm(layout.sheetHeightMm);

  const objects: string[] = [];
  const addObj = (body: string): number => {
    objects.push(body);
    return objects.length;
  };

  // 1: Catalog, 2: Pages (placeholder), 3: Helvetica, 4: Helvetica-Bold
  const catalogId = addObj("");
  const pagesId = addObj("");
  const fontRegularId = addObj(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"
  );
  const fontBoldId = addObj(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"
  );

  const pageIds: number[] = [];

  for (const pageItems of pages) {
    const cmds: string[] = [];
    const compact = layout.widthMm < 55 || layout.heightMm < 30;
    const padMm = compact ? 1.2 : 2.0;

    pageItems.forEach((item, idx) => {
      const col = idx % layout.cols;
      const row = Math.floor(idx / layout.cols);
      const xMm = layout.marginLeftMm + col * (layout.widthMm + layout.gapXMm);
      const topYmm = layout.marginTopMm + row * (layout.heightMm + layout.gapYMm);

      // PDF Y=0 is bottom of page
      const boxX = mm(xMm);
      const boxBottomY = pageH - mm(topYmm + layout.heightMm);
      const boxW = mm(layout.widthMm);
      const boxH = mm(layout.heightMm);
      const padPt = mm(padMm);

      // Light border for sticker cut guide
      cmds.push(
        `0.82 0.80 0.85 RG 0.4 w ${boxX.toFixed(2)} ${boxBottomY.toFixed(2)} ${boxW.toFixed(2)} ${boxH.toFixed(2)} re S`
      );

      // Item Name (top)
      const nameSize = compact ? 6.5 : 8.5;
      const maxChars = Math.max(10, Math.floor((layout.widthMm - padMm * 2) / (compact ? 1.6 : 2.0)));
      const nameText =
        item.name.length > maxChars ? `${item.name.slice(0, maxChars - 1)}...` : item.name;
      const nameY = boxBottomY + boxH - padPt - nameSize;
      cmds.push(
        `0.16 0.16 0.18 rg BT /F2 ${nameSize} Tf ${(boxX + padPt).toFixed(2)} ${nameY.toFixed(2)} Td (${pdfEscape(nameText)}) Tj ET`
      );

      // Barcode (middle)
      const scanCode = (item.barcode || item.sku || "").trim();
      const footerSize = compact ? 5.5 : 7;
      const footerY = boxBottomY + padPt;
      const barcodeBottomY = footerY + footerSize + mm(2.2);
      const barcodeTopY = nameY - mm(1.2);
      const barcodeH = Math.max(mm(5), barcodeTopY - barcodeBottomY);

      if (scanCode) {
        const encoded = encodeCode128B(scanCode);
        if (encoded) {
          const availW = Math.max(mm(12), boxW - padPt * 2);
          const barScale = availW / encoded.totalWidth;
          cmds.push("0.07 0.07 0.07 rg");
          for (const bar of encoded.bars) {
            const bx = boxX + padPt + bar.x * barScale;
            const bw = bar.width * barScale;
            cmds.push(
              `${bx.toFixed(2)} ${barcodeBottomY.toFixed(2)} ${bw.toFixed(2)} ${barcodeH.toFixed(2)} re f`
            );
          }
          // Human-readable code under barcode
          const codeSize = compact ? 5 : 6.5;
          const codeY = barcodeBottomY - codeSize - 0.8;
          cmds.push(
            `0.16 0.16 0.18 rg BT /F1 ${codeSize} Tf ${(boxX + padPt).toFixed(2)} ${codeY.toFixed(2)} Td (${pdfEscape(scanCode)}) Tj ET`
          );
        }
      }

      // Footer (SKU / Shelf on left, Price on right)
      const leftParts: string[] = [];
      if (layout.showSku && item.sku) leftParts.push(item.sku);
      if (layout.showBin && item.bin_location) leftParts.push(item.bin_location);
      const leftText = leftParts.join(" - ");
      if (leftText) {
        cmds.push(
          `0.35 0.35 0.40 rg BT /F1 ${footerSize} Tf ${(boxX + padPt).toFixed(2)} ${footerY.toFixed(2)} Td (${pdfEscape(leftText)}) Tj ET`
        );
      }
      if (layout.showPrice) {
        const hasMrp =
          layout.showMrp &&
          item.mrp !== null &&
          item.mrp !== undefined &&
          Number(item.mrp) > Number(item.sale_price);
        const priceText = hasMrp
          ? `MRP ${Number(item.mrp).toFixed(0)} / Rs.${Number(item.sale_price).toFixed(2)}`
          : `Rs.${Number(item.sale_price).toFixed(2)}`;
        const estWidth = priceText.length * footerSize * 0.52;
        const priceX = Math.max(boxX + padPt, boxX + boxW - padPt - estWidth);
        cmds.push(
          `0.16 0.16 0.18 rg BT /F2 ${footerSize} Tf ${priceX.toFixed(2)} ${footerY.toFixed(2)} Td (${pdfEscape(priceText)}) Tj ET`
        );
      }
    });

    const stream = cmds.join("\n");
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(
      `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${pageW.toFixed(2)} ${pageH.toFixed(2)}] /Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> /Contents ${contentId} 0 R >>`
    );
    pageIds.push(pageId);
  }

  objects[catalogId - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
  objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  // Assemble PDF bytes
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: "application/pdf" });
}
