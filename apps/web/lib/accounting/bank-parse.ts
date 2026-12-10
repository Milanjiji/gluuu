import crypto from "crypto";
import { MAX_IMPORT_BYTES, MAX_IMPORT_ROWS } from "@/lib/accounting/bank-config";
import { toPaise } from "@/lib/accounting/money";

export type BankDateFormat =
  | "DD/MM/YYYY"
  | "DD-MM-YYYY"
  | "DD-Mon-YYYY"
  | "YYYY-MM-DD"
  | "DD/MM/YY";

export interface BankCsvMapping {
  dateColumn: string;
  dateFormat: BankDateFormat;
  descriptionColumn: string;
  referenceColumn?: string | null;
  amountMode: "single" | "split";
  amountColumn?: string | null;
  withdrawalColumn?: string | null;
  depositColumn?: string | null;
  balanceColumn?: string | null;
}

export interface ParsedStatementRow {
  rowNumber: number; // 1-based data row (excluding header)
  lineNo: number; // 1-based index among non-zero parsed rows
  lineDate: string;
  description: string;
  reference: string | null;
  amountPaise: number;
  balanceAfterPaise: number | null;
  dedupeHash: string;
  occurrenceInFile: number;
}

export interface BankImportError {
  rowNumber: number;
  reason: string;
}

export interface BankImportWarning {
  rowNumber: number;
  message: string;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

/**
 * RFC 4180 CSV parser supporting quotes, embedded commas/newlines, escaped quotes (""),
 * UTF-8 BOM, CRLF/LF, and trimming trailing blank lines.
 */
export function parseCsvText(rawText: string): string[][] {
  const text = rawText.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField);
      currentField = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i += 1;
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else if (ch === "\n") {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (inQuotes) {
    throw new Error("Malformed CSV: unclosed quoted field");
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Drop trailing blank lines
  while (
    rows.length > 0 &&
    rows[rows.length - 1].every((cell) => cell.trim() === "")
  ) {
    rows.pop();
  }

  return rows;
}

function isValidCalendarYmd(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function parseStatementDate(
  raw: string,
  format: BankDateFormat
): string | null {
  const s = raw.trim();
  if (!s) return null;

  let y = 0;
  let m = 0;
  let d = 0;

  if (format === "YYYY-MM-DD") {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!match) return null;
    y = Number(match[1]);
    m = Number(match[2]);
    d = Number(match[3]);
  } else if (format === "DD/MM/YYYY") {
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
    if (!match) return null;
    d = Number(match[1]);
    m = Number(match[2]);
    y = Number(match[3]);
  } else if (format === "DD-MM-YYYY") {
    const match = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(s);
    if (!match) return null;
    d = Number(match[1]);
    m = Number(match[2]);
    y = Number(match[3]);
  } else if (format === "DD/MM/YY") {
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/.exec(s);
    if (!match) return null;
    d = Number(match[1]);
    m = Number(match[2]);
    const yy = Number(match[3]);
    y = yy <= 69 ? 2000 + yy : 1900 + yy;
  } else if (format === "DD-Mon-YYYY") {
    const match = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(s);
    if (!match) return null;
    d = Number(match[1]);
    m = MONTH_MAP[match[2].toLowerCase()] || 0;
    y = Number(match[3]);
  }

  if (!isValidCalendarYmd(y, m, d)) return null;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(
    d
  ).padStart(2, "0")}`;
}

/**
 * Parses a bank statement amount string into signed integer paise.
 * Supports Indian/international grouping, parentheses for negative,
 * currency symbols (₹, Rs, INR, $), and Dr/Cr suffixes (Dr = negative, Cr = positive).
 * Rejects >2 decimal places. Blank returns 0. Never uses floats.
 */
export function parseStatementAmountPaise(raw: string): number {
  let s = raw.trim();
  if (!s) return 0;

  let sign = 1;
  if (s.startsWith("(") && s.endsWith(")")) {
    sign *= -1;
    s = s.slice(1, -1).trim();
  }

  const suffixMatch = /\b(dr|cr)\.?$/i.exec(s);
  if (suffixMatch) {
    if (suffixMatch[1].toLowerCase() === "dr") {
      sign *= -1;
    }
    s = s.slice(0, suffixMatch.index).trim();
  }

  s = s.replace(/^(₹|rs\.?|inr|\$)\s*/i, "").trim();
  if (s.startsWith("-")) {
    sign *= -1;
    s = s.slice(1).trim();
  } else if (s.startsWith("+")) {
    s = s.slice(1).trim();
  }

  // Strip commas used for Indian or international grouping
  s = s.replace(/,/g, "").trim();
  if (!s) return 0;

  if (!/^\d+(\.\d+)?$/.test(s)) {
    throw new Error(`Invalid amount "${raw}"`);
  }

  const dotIdx = s.indexOf(".");
  if (dotIdx !== -1 && s.length - dotIdx - 1 > 2) {
    throw new Error(`Amount "${raw}" has more than 2 decimal places`);
  }

  const paise = toPaise(s);
  return paise === 0 ? 0 : sign * paise;
}

export function normalizeStatementDescription(desc: string): string {
  return desc.trim().replace(/\s+/g, " ").toLowerCase();
}

export function computeStatementDedupeHash(params: {
  accountId: string;
  lineDate: string;
  amountPaise: number;
  description: string;
  reference: string | null;
}): string {
  const normDesc = normalizeStatementDescription(params.description);
  const normRef = (params.reference || "").trim().toLowerCase();
  const input = `${params.accountId}|${params.lineDate}|${params.amountPaise}|${normDesc}|${normRef}`;
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function suggestCsvMapping(headers: string[]): BankCsvMapping {
  const find = (patterns: RegExp[]) =>
    headers.find((h) => patterns.some((p) => p.test(h.trim()))) || "";

  const dateColumn =
    find([/^date$/i, /txn.*date/i, /trans.*date/i, /value.*date/i, /date/i]) ||
    headers[0] ||
    "";
  const descriptionColumn =
    find([/description/i, /narration/i, /particulars/i, /details/i, /memo/i]) ||
    headers[1] ||
    headers[0] ||
    "";
  const referenceColumn =
    find([/ref/i, /cheque/i, /chq/i, /utr/i, /instrument/i]) || null;
  const withdrawalColumn = find([/withdraw/i, /debit/i, /\bdr\b/i]);
  const depositColumn = find([/deposit/i, /credit/i, /\bcr\b/i]);
  const amountColumn = find([/^amount$/i, /txn.*amount/i, /amount/i]);
  const balanceColumn = find([/balance/i, /closing/i]) || null;

  if (withdrawalColumn && depositColumn) {
    return {
      dateColumn,
      dateFormat: "DD/MM/YYYY",
      descriptionColumn,
      referenceColumn,
      amountMode: "split",
      withdrawalColumn,
      depositColumn,
      balanceColumn,
    };
  }

  return {
    dateColumn,
    dateFormat: "DD/MM/YYYY",
    descriptionColumn,
    referenceColumn,
    amountMode: "single",
    amountColumn: amountColumn || headers[2] || "",
    balanceColumn,
  };
}

export function parseBankCsvForImport(params: {
  csvText: string;
  mapping: BankCsvMapping;
  accountId: string;
}): {
  headers: string[];
  totalRows: number;
  parsedRows: ParsedStatementRow[];
  skippedZeroCount: number;
  errors: BankImportError[];
  warnings: BankImportWarning[];
} {
  const { csvText, mapping, accountId } = params;
  if (Buffer.byteLength(csvText, "utf8") > MAX_IMPORT_BYTES) {
    throw new Error(
      `CSV file exceeds the maximum allowed size of ${MAX_IMPORT_BYTES / (1024 * 1024)} MB`
    );
  }

  const matrix = parseCsvText(csvText);
  if (matrix.length < 2) {
    throw new Error("CSV must include a header row and at least one data row");
  }

  const headers = matrix[0].map((h) => h.trim());
  const dataRows = matrix.slice(1);
  if (dataRows.length > MAX_IMPORT_ROWS) {
    throw new Error(`CSV exceeds maximum ${MAX_IMPORT_ROWS} rows per import`);
  }

  const colIndex = (name?: string | null) =>
    name ? headers.findIndex((h) => h === name) : -1;

  const dateIdx = colIndex(mapping.dateColumn);
  const descIdx = colIndex(mapping.descriptionColumn);
  const refIdx = colIndex(mapping.referenceColumn);
  const balIdx = colIndex(mapping.balanceColumn);
  const amtIdx = colIndex(mapping.amountColumn);
  const wdrIdx = colIndex(mapping.withdrawalColumn);
  const depIdx = colIndex(mapping.depositColumn);

  if (dateIdx < 0) throw new Error("Mapped date column not found in CSV headers");
  if (descIdx < 0) throw new Error("Mapped description column not found in CSV headers");
  if (mapping.amountMode === "single" && amtIdx < 0) {
    throw new Error("Mapped amount column not found in CSV headers");
  }
  if (mapping.amountMode === "split" && (wdrIdx < 0 || depIdx < 0)) {
    throw new Error("Mapped withdrawal/deposit columns not found in CSV headers");
  }

  const parsedRows: ParsedStatementRow[] = [];
  const errors: BankImportError[] = [];
  const warnings: BankImportWarning[] = [];
  const hashCounts = new Map<string, number>();
  let skippedZeroCount = 0;
  let prevBalance: number | null = null;
  let lineNo = 0;

  for (let i = 0; i < dataRows.length; i += 1) {
    const row = dataRows[i];
    const rowNumber = i + 1;
    if (row.every((c) => c.trim() === "")) {
      continue;
    }

    const rawDate = row[dateIdx] ?? "";
    const lineDate = parseStatementDate(rawDate, mapping.dateFormat);
    if (!lineDate) {
      errors.push({
        rowNumber,
        reason: `Invalid date "${rawDate}" for format ${mapping.dateFormat}`,
      });
      continue;
    }

    let amountPaise = 0;
    try {
      if (mapping.amountMode === "single") {
        amountPaise = parseStatementAmountPaise(row[amtIdx] ?? "");
      } else {
        const wdr = parseStatementAmountPaise(row[wdrIdx] ?? "");
        const dep = parseStatementAmountPaise(row[depIdx] ?? "");
        if (wdr < 0 || dep < 0) {
          throw new Error("Split withdrawal/deposit columns cannot be negative");
        }
        amountPaise = dep - wdr;
      }
    } catch (err: unknown) {
      errors.push({
        rowNumber,
        reason: err instanceof Error ? err.message : "Invalid amount",
      });
      continue;
    }

    if (amountPaise === 0) {
      skippedZeroCount += 1;
      continue;
    }

    let balanceAfterPaise: number | null = null;
    if (balIdx >= 0 && (row[balIdx] ?? "").trim() !== "") {
      try {
        balanceAfterPaise = parseStatementAmountPaise(row[balIdx] ?? "");
      } catch (err: unknown) {
        errors.push({
          rowNumber,
          reason: err instanceof Error ? err.message : "Invalid balance",
        });
        continue;
      }

      if (
        prevBalance !== null &&
        prevBalance + amountPaise !== balanceAfterPaise
      ) {
        warnings.push({
          rowNumber,
          message: `Running balance discontinuity at row ${rowNumber}`,
        });
      }
      prevBalance = balanceAfterPaise;
    }

    const description = (row[descIdx] ?? "").trim();
    const reference = refIdx >= 0 ? (row[refIdx] ?? "").trim() || null : null;
    const dedupeHash = computeStatementDedupeHash({
      accountId,
      lineDate,
      amountPaise,
      description,
      reference,
    });
    const occ = (hashCounts.get(dedupeHash) ?? 0) + 1;
    hashCounts.set(dedupeHash, occ);
    lineNo += 1;

    parsedRows.push({
      rowNumber,
      lineNo,
      lineDate,
      description,
      reference,
      amountPaise,
      balanceAfterPaise,
      dedupeHash,
      occurrenceInFile: occ,
    });
  }

  return {
    headers,
    totalRows: dataRows.length,
    parsedRows,
    skippedZeroCount,
    errors,
    warnings,
  };
}

/**
 * Escapes CSV cells and neutralizes spreadsheet formula injection (=, +, -, @).
 */
export function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}
