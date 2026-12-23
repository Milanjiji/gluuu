/**
 * Pure TypeScript Code 128-B barcode encoder & SVG generator.
 * Supports all printable ASCII characters (32..126), ideal for both
 * human-readable SKUs (e.g. "TSH-POLO-BLU-M") and numeric factory barcodes.
 */

// Standard Code 128 bar/space widths (indices 0..106)
const CODE128_PATTERNS: readonly string[] = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213",
  "221312", "231212", "112232", "122132", "122231", "113222", "123122", "123221", "223211", "221132",
  "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212", "322112", "322211",
  "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331",
  "231131", "213113", "213311", "213131", "311123", "311321", "331121", "312113", "312311", "332111",
  "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112", "421211", "212141",
  "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113", "411311", "113141",
  "114131", "311141", "411131",
  "211412", // 103: Start A
  "211214", // 104: Start B
  "211232", // 105: Start C
  "2331112", // 106: Stop (7 elements)
];

export interface Code128Encoded {
  bars: Array<{ x: number; width: number }>;
  totalWidth: number;
  checksum: number;
}

export function encodeCode128B(rawText: string): Code128Encoded | null {
  const text = rawText.trim();
  if (!text) return null;

  const codes: number[] = [104]; // Start B
  let checksum = 104;

  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    if (ch < 32 || ch > 126) {
      return null;
    }
    const val = ch - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }

  const checkDigit = checksum % 103;
  codes.push(checkDigit);
  codes.push(106); // Stop

  const bars: Array<{ x: number; width: number }> = [];
  let cursor = 0;
  for (const code of codes) {
    const pattern = CODE128_PATTERNS[code];
    for (let j = 0; j < pattern.length; j++) {
      const w = Number(pattern[j]);
      const isBar = j % 2 === 0;
      if (isBar) {
        bars.push({ x: cursor, width: w });
      }
      cursor += w;
    }
  }

  return { bars, totalWidth: cursor, checksum: checkDigit };
}

/**
 * Generates a readable internal SKU suggestion from a product name, e.g.
 * "Polo T-Shirt Blue" -> "POL-TSH-BLU-482"
 */
export function suggestSkuFromName(name: string): string {
  const tokens = name
    .toUpperCase()
    .replace(/[^A-Z0-9\s]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((t) => t.slice(0, 4));

  const prefix = tokens.length > 0 ? tokens.join("-") : "ITEM";
  const suffix = String(Math.floor(100 + Math.random() * 900));
  return `${prefix}-${suffix}`;
}
