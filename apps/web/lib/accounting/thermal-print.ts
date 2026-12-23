export interface ThermalLabelItem {
  name: string;
  sku?: string | null;
  barcode?: string | null;
  bin_location?: string | null;
  sale_price: number;
}

export interface ThermalPrintLayout {
  cols: number;
  widthMm: number;
  heightMm: number;
  gapXMm: number;
  gapYMm: number;
  showPrice: boolean;
  showSku: boolean;
  showBin: boolean;
  dpi?: 203 | 300;
}

function cleanAscii(str: string): string {
  return str
    .replace(/₹/g, "Rs.")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/"/g, "'")
    .trim();
}

/**
 * Builds raw TSPL2 commands (TSC, Rugtek, TVS, Godex, Xprinter) for 1-up or N-up rows.
 */
export function buildTsplLabels(
  rows: ThermalLabelItem[][],
  layout: ThermalPrintLayout
): string {
  const dotsPerMm = (layout.dpi ?? 203) === 300 ? 11.811 : 8;
  const totalWidthMm =
    layout.cols * layout.widthMm + Math.max(0, layout.cols - 1) * layout.gapXMm;
  const gapMm = Math.max(2, layout.gapYMm);

  const out: string[] = [];

  for (const row of rows) {
    out.push(`SIZE ${totalWidthMm.toFixed(1)} mm, ${layout.heightMm.toFixed(1)} mm`);
    out.push(`GAP ${gapMm.toFixed(1)} mm, 0 mm`);
    out.push("DIRECTION 1,0");
    out.push("REFERENCE 0,0");
    out.push("CLS");

    row.forEach((item, colIdx) => {
      const originX = Math.round(colIdx * (layout.widthMm + layout.gapXMm) * dotsPerMm);
      const padDots = Math.round(2 * dotsPerMm);
      const x = originX + padDots;
      const yName = Math.round(2 * dotsPerMm);
      const maxNameChars = Math.max(10, Math.floor((layout.widthMm - 4) / 2.1));
      const name = cleanAscii(item.name).slice(0, maxNameChars);

      out.push(`TEXT ${x},${yName},"2",0,1,1,"${name}"`);

      const scanCode = cleanAscii(item.barcode || item.sku || "");
      const barcodeY = Math.round(6 * dotsPerMm);
      const barcodeH = Math.max(24, Math.round((layout.heightMm - 14) * dotsPerMm));
      if (scanCode) {
        out.push(`BARCODE ${x},${barcodeY},"128",${barcodeH},1,0,2,2,"${scanCode}"`);
      }

      const footerY = Math.round((layout.heightMm - 4.2) * dotsPerMm);
      const priceStr = layout.showPrice ? `Rs.${Number(item.sale_price).toFixed(2)}` : "";
      const meta: string[] = [];
      if (layout.showSku && item.sku) meta.push(cleanAscii(item.sku));
      if (layout.showBin && item.bin_location) meta.push(cleanAscii(item.bin_location));
      const maxFooterChars = maxNameChars + 6;
      const metaBudget = priceStr
        ? Math.max(0, maxFooterChars - priceStr.length - 1)
        : maxFooterChars;
      const metaStr = meta.join(" ").slice(0, metaBudget).trim();
      const footerText = [metaStr, priceStr].filter(Boolean).join(" ");
      if (footerText) {
        out.push(`TEXT ${x},${footerY},"1",0,1,1,"${footerText}"`);
      }
    });

    out.push("PRINT 1,1");
  }

  return out.join("\r\n") + "\r\n";
}

/**
 * Builds raw ZPL II commands (Zebra & ZPL-compatible thermal printers) for 1-up or N-up rows.
 */
export function buildZplLabels(
  rows: ThermalLabelItem[][],
  layout: ThermalPrintLayout
): string {
  const dotsPerMm = (layout.dpi ?? 203) === 300 ? 12 : 8;
  const totalWidthDots = Math.round(
    (layout.cols * layout.widthMm + Math.max(0, layout.cols - 1) * layout.gapXMm) * dotsPerMm
  );
  const labelHeightDots = Math.round(layout.heightMm * dotsPerMm);

  const out: string[] = [];

  for (const row of rows) {
    out.push("^XA");
    out.push(`^PW${totalWidthDots}`);
    out.push(`^LL${labelHeightDots}`);
    out.push("^LH0,0");

    row.forEach((item, colIdx) => {
      const originX = Math.round(colIdx * (layout.widthMm + layout.gapXMm) * dotsPerMm);
      const padDots = Math.round(2 * dotsPerMm);
      const x = originX + padDots;
      const yName = Math.round(1.5 * dotsPerMm);
      const maxChars = Math.max(10, Math.floor((layout.widthMm - 4) / 2.1));
      const name = cleanAscii(item.name).slice(0, maxChars);

      out.push(`^FO${x},${yName}^A0N,22,22^FD${name}^FS`);

      const scanCode = cleanAscii(item.barcode || item.sku || "");
      const barcodeY = Math.round(5.5 * dotsPerMm);
      const barcodeH = Math.max(24, Math.round((layout.heightMm - 14) * dotsPerMm));
      if (scanCode) {
        out.push(`^FO${x},${barcodeY}^BY2,2,${barcodeH}^BCN,${barcodeH},Y,N,N^FD${scanCode}^FS`);
      }

      const footerY = Math.round((layout.heightMm - 4) * dotsPerMm);
      const priceStr = layout.showPrice ? `Rs.${Number(item.sale_price).toFixed(2)}` : "";
      const meta: string[] = [];
      if (layout.showSku && item.sku) meta.push(cleanAscii(item.sku));
      if (layout.showBin && item.bin_location) meta.push(cleanAscii(item.bin_location));
      const maxFooterChars = maxChars + 6;
      const metaBudget = priceStr
        ? Math.max(0, maxFooterChars - priceStr.length - 1)
        : maxFooterChars;
      const metaStr = meta.join(" ").slice(0, metaBudget).trim();
      const footerText = [metaStr, priceStr].filter(Boolean).join(" ");
      if (footerText) {
        out.push(`^FO${x},${footerY}^A0N,18,18^FD${footerText}^FS`);
      }
    });

    out.push("^XZ");
  }

  return out.join("\r\n") + "\r\n";
}
