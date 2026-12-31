import { createHash } from "crypto";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText, Output } from "ai";
import { extractText } from "unpdf";
import * as XLSX from "xlsx";
import { z } from "zod";
import { sanitizeText } from "./security";
import type { CertificateStandard, ExtractedCertData } from "./types";

export type OcrEngineMode = "ai_vision" | "local_document_parser";

export interface UtilityTelemetryMetrics {
  periodLabel?: string;
  unitsProduced: number;
  totalWaterLiters: number;
  recycledWaterPercent: number;
  totalEnergyKwh: number;
  totalGasM3: number;
  waterLitersPerUnit: number;
  energyKwhPerUnit: number;
  estimatedCo2eKgPerUnit: number;
  rowCount: number;
}

export interface OcrExtractionInput {
  bytes?: Uint8Array;
  mimeType: string;
  fileName: string;
  standardHint?: CertificateStandard;
  certNumberHint?: string;
  facilityName: string;
  validUntilHint?: string;
  issuerHint?: string;
}

export interface OcrExtractionOutput {
  extracted: ExtractedCertData & {
    validFrom?: string;
    extractionEngine:
      | "ai_vision"
      | "pdf_text"
      | "spreadsheet_telemetry"
      | "metadata_fallback";
    warnings?: string[];
  };
  detectedStandard: CertificateStandard;
  utilityMetrics?: UtilityTelemetryMetrics;
}

const CERTIFICATE_STANDARDS = [
  "GOTS",
  "GRS",
  "RCS",
  "OEKO-TEX",
  "ZDHC-MRSL",
  "ISO-14001",
  "UTILITY-LOG",
] as const satisfies readonly CertificateStandard[];

const DEFAULT_ISSUER_MAP: Record<CertificateStandard, string> = {
  GOTS: "Control Union Certifications",
  GRS: "Intertek Bangladesh",
  RCS: "SGS Bangladesh Ltd.",
  "OEKO-TEX": "Hohenstein Institute",
  "ZDHC-MRSL": "ZDHC Approved MRSL Certifier",
  "ISO-14001": "Bureau Veritas BD",
  "UTILITY-LOG": "DESCO / WASA Monthly Verified Feed",
};

const SCOPE_MAP: Record<CertificateStandard, string> = {
  GOTS: "Organic cotton yarn dyeing & wet processing (Category PR0008)",
  GRS: "Post-consumer recycled polyester blend knitting & finishing",
  RCS: "Recycled claimed content chain-of-custody lot verification",
  "OEKO-TEX": "STANDARD 100 Class II — direct skin contact apparel",
  "ZDHC-MRSL": "Level 3 wastewater & chemical inventory conformance",
  "ISO-14001": "Environmental management system — industrial effluent & energy",
  "UTILITY-LOG": "Electricity, gas, boiler steam & ETP water consumption ledger",
};

const MAX_SPREADSHEET_ROWS = 5000;
const AI_TIMEOUT_MS = 20_000;
const GRID_CO2E_KG_PER_KWH = 0.62;
const GAS_CO2E_KG_PER_M3 = 2.02;

const ocrSchema = z.object({
  detectedStandard: z.enum(CERTIFICATE_STANDARDS),
  certNumber: z.string().nullable(),
  facilityName: z.string().nullable(),
  issuer: z.string().nullable(),
  validFrom: z.string().nullable(),
  validUntil: z.string().nullable(),
  scopeSummary: z.string().nullable(),
  confidence: z.number().min(0).max(1),
  warnings: z.array(z.string()).default([]),
});

export function getOcrEngineMode(): OcrEngineMode {
  const hasKey = Boolean(
    process.env.AI_GATEWAY_API_KEY?.trim() ||
      process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim() ||
      process.env.OPENAI_API_KEY?.trim()
  );
  return hasKey ? "ai_vision" : "local_document_parser";
}

function getFallbackValidUntil(): string {
  return new Date(Date.now() + 270 * 86_400_000).toISOString().slice(0, 10);
}

function shortDeterministicCode(seed: string): string {
  return createHash("sha256").update(seed).digest("hex").slice(0, 6).toUpperCase();
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .replace(/^\uFEFF/, "")
    .toLowerCase()
    .replace(/[\s_-]+/g, "")
    .trim();
}

function parseSpreadsheetNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/,/g, "").replace(/%/g, "").trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

function formatIsoDate(year: number, month: number, day: number): string | undefined {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return undefined;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return undefined;
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseFlexibleDate(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return formatIsoDate(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate());
  }
  if (typeof value !== "string") return undefined;
  const raw = value.trim();
  if (!raw) return undefined;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) {
    return formatIsoDate(Number(m[1]), Number(m[2]), Number(m[3]));
  }

  // DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (falls back to MM/DD/YYYY if second > 12)
  m = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const year = Number(m[3]);
    if (b > 12 && a <= 12) {
      return formatIsoDate(year, a, b);
    }
    return formatIsoDate(year, b, a);
  }

  // DD Mon YYYY or DD Month, YYYY
  m = raw.match(/^(\d{1,2})\s+([A-Za-z]{3,9}),?\s+(\d{4})$/);
  if (m) {
    const month = MONTH_MAP[m[2].toLowerCase()];
    if (month) return formatIsoDate(Number(m[3]), month, Number(m[1]));
  }

  // Mon DD, YYYY
  m = raw.match(/^([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})$/);
  if (m) {
    const month = MONTH_MAP[m[1].toLowerCase()];
    if (month) return formatIsoDate(Number(m[3]), month, Number(m[2]));
  }

  return undefined;
}

function formatPeriodValue(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, "0");
    const d = value.getUTCDate();
    return d === 1 ? `${y}-${m}` : `${y}-${m}-${String(d).padStart(2, "0")}`;
  }
  const str = sanitizeText(typeof value === "number" ? String(value) : value, 40);
  return str || undefined;
}

function isSpreadsheetInput(mimeType: string, fileName: string): boolean {
  const lowerMime = mimeType.toLowerCase();
  const lowerName = fileName.toLowerCase();
  return (
    lowerMime === "text/csv" ||
    lowerMime === "text/plain" ||
    lowerMime === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    lowerName.endsWith(".csv") ||
    lowerName.endsWith(".xlsx")
  );
}

function parseSpreadsheetTelemetry(input: OcrExtractionInput): OcrExtractionOutput {
  const bytes = input.bytes;
  const safeFileName = sanitizeText(input.fileName, 120) || "utility-telemetry.csv";
  const safeFacilityFallback = sanitizeText(input.facilityName, 120) || "Supplier Facility";
  const warnings: string[] = [];

  if (!bytes || bytes.length === 0) {
    return buildMetadataFallback(input, "UTILITY-LOG", [
      "No file bytes were supplied for spreadsheet telemetry parsing.",
    ]);
  }

  const lowerMime = input.mimeType.toLowerCase();
  const lowerName = input.fileName.toLowerCase();
  const isTextCsv =
    lowerMime === "text/csv" || lowerMime === "text/plain" || lowerName.endsWith(".csv");

  let rows: Record<string, unknown>[] = [];
  try {
    const workbook = isTextCsv
      ? XLSX.read(Buffer.from(bytes).toString("utf8"), { type: "string", raw: true })
      : XLSX.read(Buffer.from(bytes), { type: "buffer", cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    if (firstSheetName) {
      const sheet = workbook.Sheets[firstSheetName];
      const allRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      if (allRows.length > MAX_SPREADSHEET_ROWS) {
        warnings.push(`Spreadsheet truncated to first ${MAX_SPREADSHEET_ROWS} rows.`);
        rows = allRows.slice(0, MAX_SPREADSHEET_ROWS);
      } else {
        rows = allRows;
      }
    }
  } catch (err) {
    const reason = err instanceof Error ? sanitizeText(err.message, 120) : "invalid format";
    return buildMetadataFallback(input, "UTILITY-LOG", [
      `Unable to parse spreadsheet/CSV content (${reason}); using metadata hints.`,
    ]);
  }

  const UNITS_KEYS = new Set(["unitsproduced", "units", "quantity", "qty", "pcs", "garments"]);
  const WATER_L_KEYS = new Set(["waterliters", "waterl", "water", "waterlitres"]);
  const WATER_M3_KEYS = new Set(["waterm3", "watercubicmeters", "watercubicmetres"]);
  const RECYCLED_KEYS = new Set([
    "recycledwaterpct",
    "recycledwaterpercent",
    "etprecycledpct",
    "recycledpct",
    "recycledwater%",
  ]);
  const ENERGY_KEYS = new Set(["electricitykwh", "energykwh", "kwh", "gridkwh"]);
  const SOLAR_KEYS = new Set(["solarkwh", "renewablekwh"]);
  const GAS_KEYS = new Set(["gasm3", "naturalgasm3", "boilergasm3", "gas"]);
  const PERIOD_KEYS = new Set(["month", "period", "date"]);
  const CERT_KEYS = new Set(["certnumber", "reference", "certno"]);
  const ISSUER_KEYS = new Set(["issuer", "source", "provider"]);
  const VALID_UNTIL_KEYS = new Set(["validuntil", "expiry", "expires", "expiration"]);
  const VALID_FROM_KEYS = new Set(["validfrom", "issued", "issuedate", "issueddate"]);
  const FACILITY_KEYS = new Set(["facility", "facilityname", "factory", "supplier"]);

  let unitsSum = 0;
  let waterLitersSum = 0;
  let energyKwhSum = 0;
  let solarKwhSum = 0;
  let gasM3Sum = 0;
  let recycledWeightedSum = 0;
  let recycledWeightTotal = 0;
  let recycledSimpleSum = 0;
  let recycledCount = 0;

  let hasUnits = false;
  let hasWater = false;
  let hasEnergy = false;
  let hasSolar = false;
  let hasGas = false;
  let hasRecycled = false;

  const periods: string[] = [];
  let parsedCertNo: string | undefined;
  let parsedIssuer: string | undefined;
  let parsedValidUntil: string | undefined;
  let parsedValidFrom: string | undefined;
  let parsedFacility: string | undefined;
  let validRowCount = 0;

  for (const rawRow of rows) {
    let rowHasValue = false;
    let rowWaterLiters = 0;
    let rowRecycledPct: number | null = null;

    for (const [rawKey, rawVal] of Object.entries(rawRow)) {
      const key = normalizeHeaderKey(rawKey);
      if (!key) continue;

      if (rawVal !== "" && rawVal !== null && rawVal !== undefined) {
        rowHasValue = true;
      }

      if (UNITS_KEYS.has(key)) {
        const n = parseSpreadsheetNumber(rawVal);
        if (n !== null && n >= 0) {
          unitsSum += n;
          hasUnits = true;
        }
      } else if (WATER_L_KEYS.has(key)) {
        const n = parseSpreadsheetNumber(rawVal);
        if (n !== null && n >= 0) {
          waterLitersSum += n;
          rowWaterLiters += n;
          hasWater = true;
        }
      } else if (WATER_M3_KEYS.has(key)) {
        const n = parseSpreadsheetNumber(rawVal);
        if (n !== null && n >= 0) {
          const liters = n * 1000;
          waterLitersSum += liters;
          rowWaterLiters += liters;
          hasWater = true;
        }
      } else if (RECYCLED_KEYS.has(key)) {
        const n = parseSpreadsheetNumber(rawVal);
        if (n !== null) {
          rowRecycledPct = Math.min(100, Math.max(0, n));
          hasRecycled = true;
        }
      } else if (ENERGY_KEYS.has(key)) {
        const n = parseSpreadsheetNumber(rawVal);
        if (n !== null && n >= 0) {
          energyKwhSum += n;
          hasEnergy = true;
        }
      } else if (SOLAR_KEYS.has(key)) {
        const n = parseSpreadsheetNumber(rawVal);
        if (n !== null && n >= 0) {
          solarKwhSum += n;
          hasSolar = true;
        }
      } else if (GAS_KEYS.has(key)) {
        const n = parseSpreadsheetNumber(rawVal);
        if (n !== null && n >= 0) {
          gasM3Sum += n;
          hasGas = true;
        }
      } else if (PERIOD_KEYS.has(key)) {
        const period = formatPeriodValue(rawVal);
        if (period && !periods.includes(period)) {
          periods.push(period);
        }
      } else if (CERT_KEYS.has(key) && !parsedCertNo) {
        const candidate = sanitizeText(String(rawVal ?? ""), 64);
        if (candidate) parsedCertNo = candidate;
      } else if (ISSUER_KEYS.has(key) && !parsedIssuer) {
        const candidate = sanitizeText(String(rawVal ?? ""), 120);
        if (candidate) parsedIssuer = candidate;
      } else if (VALID_UNTIL_KEYS.has(key) && !parsedValidUntil) {
        parsedValidUntil = parseFlexibleDate(rawVal);
      } else if (VALID_FROM_KEYS.has(key) && !parsedValidFrom) {
        parsedValidFrom = parseFlexibleDate(rawVal);
      } else if (FACILITY_KEYS.has(key) && !parsedFacility) {
        const candidate = sanitizeText(String(rawVal ?? ""), 120);
        if (candidate) parsedFacility = candidate;
      }
    }

    if (rowHasValue) {
      validRowCount += 1;
      if (rowRecycledPct !== null) {
        recycledSimpleSum += rowRecycledPct;
        recycledCount += 1;
        if (rowWaterLiters > 0) {
          recycledWeightedSum += rowRecycledPct * rowWaterLiters;
          recycledWeightTotal += rowWaterLiters;
        }
      }
    }
  }

  const unitsProduced = Math.round(unitsSum);
  const totalWaterLiters = Number(waterLitersSum.toFixed(2));
  const totalEnergyKwh = Number(energyKwhSum.toFixed(2));
  const totalSolarKwh = Number(solarKwhSum.toFixed(2));
  const totalGasM3 = Number(gasM3Sum.toFixed(2));
  const recycledWaterPercent =
    recycledWeightTotal > 0
      ? Number(Math.min(100, Math.max(0, recycledWeightedSum / recycledWeightTotal)).toFixed(1))
      : recycledCount > 0
        ? Number(Math.min(100, Math.max(0, recycledSimpleSum / recycledCount)).toFixed(1))
        : 0;

  const waterLitersPerUnit =
    unitsProduced > 0 ? Number((totalWaterLiters / unitsProduced).toFixed(2)) : 0;
  const energyKwhPerUnit =
    unitsProduced > 0 ? Number((totalEnergyKwh / unitsProduced).toFixed(2)) : 0;
  const netGridKwh = Math.max(0, totalEnergyKwh - totalSolarKwh);
  const estimatedCo2eKg = netGridKwh * GRID_CO2E_KG_PER_KWH + totalGasM3 * GAS_CO2E_KG_PER_M3;
  const estimatedCo2eKgPerUnit =
    unitsProduced > 0 ? Number((estimatedCo2eKg / unitsProduced).toFixed(2)) : 0;

  const periodLabel =
    periods.length === 1
      ? periods[0]
      : periods.length > 1
        ? `${periods[0]} – ${periods[periods.length - 1]}`
        : undefined;

  if (validRowCount === 0) {
    warnings.push("No telemetry rows found in spreadsheet.");
  }
  if (!hasUnits) {
    warnings.push("Missing units produced column (per-unit intensity ratios defaulted to 0).");
  }
  if (!hasWater) {
    warnings.push("Missing water consumption column (water_liters or water_m3).");
  }
  if (!hasEnergy) {
    warnings.push("Missing electricity/energy column (electricity_kwh, energy_kwh, or kwh).");
  }

  let confidence: number;
  if (validRowCount === 0) {
    confidence = 0.45;
  } else if (hasUnits && hasWater && hasEnergy) {
    confidence = 0.96;
  } else {
    confidence =
      0.48 +
      (hasUnits ? 0.14 : 0) +
      (hasWater ? 0.12 : 0) +
      (hasEnergy ? 0.12 : 0) +
      (hasGas ? 0.03 : 0) +
      (hasRecycled ? 0.03 : 0);
    confidence = Number(Math.min(0.89, Math.max(0.45, confidence)).toFixed(2));
  }

  const certNumber =
    parsedCertNo ||
    sanitizeText(input.certNumberHint, 64) ||
    `UTIL-${new Date().getUTCFullYear()}-${shortDeterministicCode(
      `${safeFileName}:${periodLabel ?? ""}:${unitsProduced}:${validRowCount}`
    )}`;
  const issuer =
    parsedIssuer || sanitizeText(input.issuerHint, 120) || DEFAULT_ISSUER_MAP["UTILITY-LOG"];
  const validUntil =
    parsedValidUntil || sanitizeText(input.validUntilHint, 32) || getFallbackValidUntil();
  const facilityName = parsedFacility || safeFacilityFallback;

  const summaryParts = [
    `Parsed ${validRowCount} ${validRowCount === 1 ? "row" : "rows"}${periodLabel ? ` (${periodLabel})` : ""}`,
    `${unitsProduced.toLocaleString("en-US")} units`,
    `${waterLitersPerUnit} L water/unit${hasRecycled ? ` (${recycledWaterPercent}% ETP recycled)` : ""}`,
    `${energyKwhPerUnit} kWh/unit`,
    `${estimatedCo2eKgPerUnit} kg CO2e/unit`,
  ];
  if (hasGas && totalGasM3 > 0) {
    summaryParts.push(`${totalGasM3.toLocaleString("en-US")} m³ gas`);
  }
  if (hasSolar && totalSolarKwh > 0) {
    summaryParts.push(`${totalSolarKwh.toLocaleString("en-US")} kWh solar`);
  }

  const utilityMetrics: UtilityTelemetryMetrics = {
    ...(periodLabel ? { periodLabel } : {}),
    unitsProduced,
    totalWaterLiters,
    recycledWaterPercent,
    totalEnergyKwh,
    totalGasM3,
    waterLitersPerUnit,
    energyKwhPerUnit,
    estimatedCo2eKgPerUnit,
    rowCount: validRowCount,
  };

  return {
    detectedStandard: "UTILITY-LOG",
    utilityMetrics,
    extracted: {
      certNumber,
      standard: "UTILITY-LOG",
      facilityName,
      validUntil,
      ...(parsedValidFrom ? { validFrom: parsedValidFrom } : {}),
      issuer,
      scopeSummary: sanitizeText(summaryParts.join(" · "), 240),
      confidence,
      extractionEngine: "spreadsheet_telemetry",
      ...(warnings.length > 0 ? { warnings } : {}),
    },
  };
}

function unescapePdfLiteral(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    i += 1;
    if (i >= raw.length) break;
    const next = raw[i];
    if (next === "n") out += "\n";
    else if (next === "r") out += "\r";
    else if (next === "t") out += "\t";
    else if (next === "b") out += "\b";
    else if (next === "f") out += "\f";
    else if (next === "(" || next === ")" || next === "\\") out += next;
    else if (next === "\r") {
      if (raw[i + 1] === "\n") i += 1;
    } else if (next === "\n") {
      // PDF line continuation
    } else if (next >= "0" && next <= "7") {
      let oct = next;
      if (i + 1 < raw.length && raw[i + 1] >= "0" && raw[i + 1] <= "7") {
        oct += raw[++i];
      }
      if (i + 1 < raw.length && raw[i + 1] >= "0" && raw[i + 1] <= "7") {
        oct += raw[++i];
      }
      out += String.fromCharCode(parseInt(oct, 8) & 0xff);
    } else {
      out += next;
    }
  }
  return out;
}

function isReadableChunk(str: string): boolean {
  if (!str) return false;
  let printable = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if ((code >= 32 && code <= 126) || code === 9 || code === 10 || code === 13) {
      printable += 1;
    }
  }
  return printable / str.length >= 0.7;
}

function extractLiteralsFromPdfSegment(segment: string): string[] {
  const chunks: string[] = [];
  const len = segment.length;
  let i = 0;

  while (i < len) {
    // Parse (...) Tj literal
    if (segment[i] === "(") {
      let depth = 1;
      let j = i + 1;
      let escaped = false;
      while (j < len && depth > 0) {
        const c = segment[j];
        if (escaped) {
          escaped = false;
        } else if (c === "\\") {
          escaped = true;
        } else if (c === "(") {
          depth += 1;
        } else if (c === ")") {
          depth -= 1;
        }
        j += 1;
      }
      if (depth === 0) {
        const rawLiteral = segment.slice(i + 1, j - 1);
        const after = segment.slice(j, j + 12);
        if (/^\s*(?:Tj|'|")/.test(after)) {
          const decoded = unescapePdfLiteral(rawLiteral).trim();
          if (decoded && isReadableChunk(decoded)) chunks.push(decoded);
        }
        i = j;
        continue;
      }
    }

    // Parse [...] TJ array
    if (segment[i] === "[") {
      let j = i + 1;
      let inStr = false;
      let depth = 0;
      let escaped = false;
      while (j < len) {
        const c = segment[j];
        if (inStr) {
          if (escaped) {
            escaped = false;
          } else if (c === "\\") {
            escaped = true;
          } else if (c === "(") {
            depth += 1;
          } else if (c === ")") {
            depth -= 1;
            if (depth === 0) inStr = false;
          }
        } else {
          if (c === "(") {
            inStr = true;
            depth = 1;
          } else if (c === "]") {
            break;
          }
        }
        j += 1;
      }
      if (j < len && segment[j] === "]") {
        const after = segment.slice(j + 1, j + 10);
        if (/^\s*TJ\b/.test(after)) {
          const arrayBody = segment.slice(i + 1, j);
          const joined = decodeTjArray(arrayBody);
          if (joined && isReadableChunk(joined)) chunks.push(joined);
        }
        i = j + 1;
        continue;
      }
    }

    i += 1;
  }

  return chunks;
}

function decodeTjArray(arrayBody: string): string {
  let out = "";
  let i = 0;
  const len = arrayBody.length;
  while (i < len) {
    if (arrayBody[i] === "(") {
      let depth = 1;
      let j = i + 1;
      let escaped = false;
      while (j < len && depth > 0) {
        const c = arrayBody[j];
        if (escaped) escaped = false;
        else if (c === "\\") escaped = true;
        else if (c === "(") depth += 1;
        else if (c === ")") depth -= 1;
        j += 1;
      }
      out += unescapePdfLiteral(arrayBody.slice(i + 1, j - 1));
      i = j;
    } else if (arrayBody[i] === "-" || (arrayBody[i] >= "0" && arrayBody[i] <= "9")) {
      let j = i;
      while (j < len && /[-0-9.]/.test(arrayBody[j])) j += 1;
      const kern = Number(arrayBody.slice(i, j));
      if (Number.isFinite(kern) && kern <= -120 && out && !out.endsWith(" ")) {
        out += " ";
      }
      i = j;
    } else {
      i += 1;
    }
  }
  return out.trim();
}

function extractRawPdfTextOperators(bytes: Uint8Array): string {
  const latin1 = Buffer.from(bytes).toString("latin1");
  const btBlocks = latin1.match(/BT[\s\S]*?ET/g);
  const chunks: string[] = [];

  if (btBlocks && btBlocks.length > 0) {
    for (const block of btBlocks) {
      chunks.push(...extractLiteralsFromPdfSegment(block));
    }
  }

  if (chunks.length === 0) {
    chunks.push(...extractLiteralsFromPdfSegment(latin1));
  }

  return chunks.join("\n").trim();
}

function detectStandardFromText(text: string): CertificateStandard | undefined {
  if (/\bGOTS\b|Global\s+Organic\s+Textile\s+Standard/i.test(text)) return "GOTS";
  if (/\bGRS\b|Global\s+Recycled\s+Standard/i.test(text)) return "GRS";
  if (/\bRCS\b|Recycled\s+Claim\s+Standard/i.test(text)) return "RCS";
  if (/\bOEKO[\s-]?TEX\b|\bSTANDARD\s*100\b/i.test(text)) return "OEKO-TEX";
  if (/\bZDHC\b|\bMRSL\b/i.test(text)) return "ZDHC-MRSL";
  if (/\bISO[\s-]*14001\b/i.test(text)) return "ISO-14001";
  if (/\bUTILITY[\s-]*LOG\b|(?:\bWASA\b[\s\S]{0,80}\bDESCO\b)|(?:\bDESCO\b[\s\S]{0,80}\bWASA\b)/i.test(text)) {
    return "UTILITY-LOG";
  }
  return undefined;
}

function extractCertNumberFromText(text: string): string | undefined {
  const specificPatterns: RegExp[] = [
    /\b(CU-GOTS-[A-Z0-9-]{3,20})\b/i,
    /\b(ITK-GRS-[A-Z0-9-]{3,20})\b/i,
    /\b(\d{2}\.[A-Z]{2,4}\.\d{4,8})\b/,
    /\b(ZDHC-L\d-[A-Z0-9-]{3,20})\b/i,
    /\b(BV-ISO14-[A-Z0-9-]{3,20})\b/i,
    /\b(UTIL-[A-Z0-9-]{3,24})\b/i,
    /\b((?:CU|ITK|SGS|BV|TUV)-[A-Z0-9]+-[A-Z0-9-]{3,24})\b/i,
  ];
  for (const re of specificPatterns) {
    const m = text.match(re);
    if (m?.[1]) return sanitizeText(m[1].toUpperCase(), 64);
  }

  const labeledRe =
    /(?:Cert(?:ificate)?|License|Licence|Ref(?:erence)?)\s*(?:No\.?|Number|#)?\s*[:\s#-]+\s*([A-Z0-9][A-Z0-9./-]{4,32})/gi;
  for (const match of text.matchAll(labeledRe)) {
    const candidate = match[1]?.replace(/[.,;]+$/, "");
    // Require at least one digit so prose words like "Gazipur" or "Standard" are never mistaken for a cert ID.
    if (candidate && /\d/.test(candidate)) {
      return sanitizeText(candidate, 64);
    }
  }
  return undefined;
}

function extractIssuerFromText(text: string): string | undefined {
  const labeled = text.match(
    /(?:Issuer|Issued\s+by|Certifying\s+Body|Certification\s+Body)\s*:\s*([^\n\r|;]{2,120})/i
  );
  if (labeled?.[1]) {
    const val = sanitizeText(labeled[1], 120);
    if (val) return val;
  }

  if (/Control\s+Union\s+Certifications/i.test(text)) return "Control Union Certifications";
  if (/Control\s+Union/i.test(text)) return "Control Union Certifications";
  if (/Intertek\s+Bangladesh/i.test(text)) return "Intertek Bangladesh";
  if (/\bIntertek\b/i.test(text)) return "Intertek";
  if (/SGS\s+Bangladesh/i.test(text)) return "SGS Bangladesh Ltd.";
  if (/\bSGS\b/i.test(text)) return "SGS";
  if (/Hohenstein\s+Institute/i.test(text)) return "Hohenstein Institute";
  if (/\bHohenstein\b/i.test(text)) return "Hohenstein Institute";
  if (/Bureau\s+Veritas/i.test(text)) return "Bureau Veritas BD";
  if (/T[ÜU]V\s+Rheinland/i.test(text)) return "TÜV Rheinland";
  if (/\bT[ÜU]V\b/i.test(text)) return "TÜV";
  if (/ZDHC\s+Gateway/i.test(text)) return "ZDHC Gateway";
  if (/OEKO[\s-]?TEX\s+Association/i.test(text)) return "OEKO-TEX Association";
  if (/\bDESCO\b/i.test(text) && /\bWASA\b/i.test(text)) {
    return "DESCO / WASA Monthly Verified Feed";
  }
  if (/\bDESCO\b/i.test(text)) return "DESCO";
  if (/\bWASA\b/i.test(text)) return "WASA";
  return undefined;
}

const DATE_TOKEN =
  "([0-9]{4}[-/.][0-9]{1,2}[-/.][0-9]{1,2}|[0-9]{1,2}[-/.][0-9]{1,2}[-/.][0-9]{4}|[0-9]{1,2}\\s+[A-Za-z]{3,9},?\\s+[0-9]{4}|[A-Za-z]{3,9}\\s+[0-9]{1,2},?\\s+[0-9]{4})";

function extractDatesFromText(text: string): { validFrom?: string; validUntil?: string } {
  const validUntilMatch = text.match(
    new RegExp(
      `(?:Valid\\s*(?:Until|Thru|Through|To)|Expiry(?:\\s*Date)?|Expires(?:\\s*On)?|Expiration(?:\\s*Date)?)\\s*[:\\s-]*${DATE_TOKEN}`,
      "i"
    )
  );
  const validFromMatch = text.match(
    new RegExp(
      `(?:Valid\\s*From|Issued(?:\\s*On|\\s*Date)?|Date\\s*of\\s*Issue|Issue\\s*Date)\\s*[:\\s-]*${DATE_TOKEN}`,
      "i"
    )
  );

  let validUntil = validUntilMatch?.[1] ? parseFlexibleDate(validUntilMatch[1]) : undefined;
  let validFrom = validFromMatch?.[1] ? parseFlexibleDate(validFromMatch[1]) : undefined;

  if (!validUntil || !validFrom) {
    const allDates: string[] = [];
    const globalDateRe = new RegExp(`\\b${DATE_TOKEN}\\b`, "gi");
    for (const m of text.matchAll(globalDateRe)) {
      const parsed = m[1] ? parseFlexibleDate(m[1]) : undefined;
      if (parsed && !allDates.includes(parsed)) {
        allDates.push(parsed);
      }
    }
    allDates.sort();

    if (!validFrom && !validUntil) {
      if (allDates.length >= 2) {
        validFrom = allDates[0];
        validUntil = allDates[allDates.length - 1];
      } else if (allDates.length === 1) {
        const todayIso = new Date().toISOString().slice(0, 10);
        if (allDates[0] > todayIso) validUntil = allDates[0];
        else validFrom = allDates[0];
      }
    } else if (!validFrom && allDates.length > 0 && validUntil) {
      const earlier = allDates.find((d) => d < validUntil!);
      if (earlier) validFrom = earlier;
    } else if (!validUntil && allDates.length > 0 && validFrom) {
      const later = [...allDates].reverse().find((d) => d > validFrom!);
      if (later) validUntil = later;
    }
  }

  return { validFrom, validUntil };
}

function extractFacilityFromText(text: string): string | undefined {
  const m = text.match(
    /(?:Facility|Supplier|Factory|Mill|Operator)\s*(?:Name)?\s*:\s*([^\n\r|;]{2,120})/i
  );
  if (m?.[1]) {
    const val = sanitizeText(m[1], 120);
    if (val) return val;
  }
  return undefined;
}

async function parsePdfLocally(
  input: OcrExtractionInput,
  extraWarnings: string[] = []
): Promise<OcrExtractionOutput> {
  const bytes = input.bytes;
  if (!bytes || bytes.length === 0) {
    return buildMetadataFallback(input, input.standardHint ?? "GOTS", [
      ...extraWarnings,
      "No PDF bytes supplied for text extraction.",
    ]);
  }

  let unpdfText = "";
  try {
    const res = await extractText(new Uint8Array(bytes), { mergePages: true });
    if (typeof res.text === "string") {
      unpdfText = res.text.trim();
    }
  } catch {
    // Minimal or malformed xref PDFs fall through to literal operator extraction.
  }

  const rawOpText = extractRawPdfTextOperators(bytes);
  const combinedText = [unpdfText, rawOpText && rawOpText !== unpdfText ? rawOpText : ""]
    .filter(Boolean)
    .join("\n")
    .trim();

  if (!combinedText) {
    return buildMetadataFallback(input, input.standardHint ?? "GOTS", [
      ...extraWarnings,
      "No readable text layer found in PDF; using metadata hints.",
    ]);
  }

  const warnings = [...extraWarnings];
  const detectedFromText = detectStandardFromText(combinedText);
  const detectedStandard: CertificateStandard =
    detectedFromText ?? input.standardHint ?? "GOTS";
  if (!detectedFromText) {
    warnings.push("Standard was not explicitly matched in PDF text; used hint/default.");
  }

  const parsedCertNo = extractCertNumberFromText(combinedText);
  const parsedIssuer = extractIssuerFromText(combinedText);
  const { validFrom: parsedValidFrom, validUntil: parsedValidUntil } =
    extractDatesFromText(combinedText);
  const parsedFacility = extractFacilityFromText(combinedText);

  const certNumber =
    parsedCertNo ||
    sanitizeText(input.certNumberHint, 64) ||
    `${detectedStandard}-BD-${new Date().getUTCFullYear()}-${shortDeterministicCode(
      `${input.fileName}:${combinedText.slice(0, 128)}`
    )}`;
  if (!parsedCertNo) {
    warnings.push("Certificate number not detected in PDF text; used hint/default.");
  }

  const issuer =
    parsedIssuer ||
    sanitizeText(input.issuerHint, 120) ||
    DEFAULT_ISSUER_MAP[detectedStandard];
  if (!parsedIssuer) {
    warnings.push("Issuer not detected in PDF text; used hint/default.");
  }

  const validUntil =
    parsedValidUntil || sanitizeText(input.validUntilHint, 32) || getFallbackValidUntil();
  if (!parsedValidUntil) {
    warnings.push("Expiry date not detected in PDF text; used hint/default.");
  }

  const facilityName = parsedFacility || sanitizeText(input.facilityName, 120) || "Supplier Facility";

  let confidence = 0.45;
  if (detectedFromText) confidence += 0.15;
  if (parsedCertNo) confidence += 0.15;
  if (parsedIssuer) confidence += 0.1;
  if (parsedValidUntil) confidence += 0.1;
  confidence = Number(Math.min(0.95, confidence).toFixed(2));

  const safeFile = sanitizeText(input.fileName, 80) || "certificate.pdf";
  const scopeSummary = sanitizeText(
    `${SCOPE_MAP[detectedStandard]} · extracted from ${safeFile}`,
    240
  );

  return {
    detectedStandard,
    extracted: {
      certNumber,
      standard: detectedStandard,
      facilityName,
      validUntil,
      ...(parsedValidFrom ? { validFrom: parsedValidFrom } : {}),
      issuer,
      scopeSummary,
      confidence,
      extractionEngine: "pdf_text",
      ...(warnings.length > 0 ? { warnings } : {}),
    },
  };
}

function buildMetadataFallback(
  input: OcrExtractionInput,
  standard: CertificateStandard,
  warnings: string[]
): OcrExtractionOutput {
  const safeFile = sanitizeText(input.fileName, 80) || "document";
  const certNumber =
    sanitizeText(input.certNumberHint, 64) ||
    `${standard}-BD-${new Date().getUTCFullYear()}-${shortDeterministicCode(
      `${safeFile}:${input.facilityName}`
    )}`;
  const issuer = sanitizeText(input.issuerHint, 120) || DEFAULT_ISSUER_MAP[standard];
  const validUntil = sanitizeText(input.validUntilHint, 32) || getFallbackValidUntil();
  const facilityName = sanitizeText(input.facilityName, 120) || "Supplier Facility";

  return {
    detectedStandard: standard,
    extracted: {
      certNumber,
      standard,
      facilityName,
      validUntil,
      issuer,
      scopeSummary: sanitizeText(
        `${SCOPE_MAP[standard]} · metadata fallback for ${safeFile}`,
        240
      ),
      confidence: 0.45,
      extractionEngine: "metadata_fallback",
      warnings,
    },
  };
}

function resolveVisionModel() {
  if (process.env.AI_GATEWAY_API_KEY?.trim()) {
    return "google/gemini-2.5-flash" as const;
  }
  const googleKey =
    process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (googleKey) {
    const provider = createGoogleGenerativeAI({ apiKey: googleKey });
    return provider("gemini-2.5-flash");
  }
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    const provider = createOpenAI({ apiKey: openAiKey });
    return provider("gpt-4o-mini");
  }
  return null;
}

async function runAiVisionExtraction(input: OcrExtractionInput): Promise<OcrExtractionOutput> {
  const model = resolveVisionModel();
  if (!model || !input.bytes || input.bytes.length === 0) {
    throw new Error("AI vision model or document bytes unavailable.");
  }

  const safeFacilityHint = sanitizeText(input.facilityName, 120);
  const safeFileName = sanitizeText(input.fileName, 120) || "certificate";

  const { output } = await generateText({
    model,
    output: Output.object({ schema: ocrSchema }),
    abortSignal: AbortSignal.timeout(AI_TIMEOUT_MS),
    messages: [
      {
        role: "user",
        content: [
          {
            type: "text",
            text: [
              "Extract structured textile/apparel compliance certificate metadata from the attached document.",
              "Return ISO YYYY-MM-DD dates for validFrom and validUntil when visible, or null if absent.",
              "Classify detectedStandard into one of: GOTS, GRS, RCS, OEKO-TEX, ZDHC-MRSL, ISO-14001, UTILITY-LOG.",
              `Context hints (use only when unreadable in the document): facilityName="${safeFacilityHint}", standardHint="${input.standardHint ?? ""}", certNumberHint="${sanitizeText(input.certNumberHint, 64)}", issuerHint="${sanitizeText(input.issuerHint, 120)}", validUntilHint="${sanitizeText(input.validUntilHint, 32)}".`,
              "Do not fabricate certificate numbers or expiry dates; return null if missing and include a short warning.",
              "Keep scopeSummary concise (under 200 characters), summarizing certified scope and activities.",
            ].join("\n"),
          },
          {
            type: "file",
            mediaType: input.mimeType,
            data: Buffer.from(input.bytes),
            filename: safeFileName,
          },
        ],
      },
    ],
  });

  if (!output) {
    throw new Error("AI vision returned an empty structured payload.");
  }

  const warnings = output.warnings
    .map((w) => sanitizeText(w, 160))
    .filter(Boolean)
    .slice(0, 8);

  const detectedStandard: CertificateStandard = output.detectedStandard;
  const aiCertNo = sanitizeText(output.certNumber, 64);
  const aiIssuer = sanitizeText(output.issuer, 120);
  const aiFacility = sanitizeText(output.facilityName, 120);
  const aiValidUntil = output.validUntil ? parseFlexibleDate(output.validUntil) : undefined;
  const aiValidFrom = output.validFrom ? parseFlexibleDate(output.validFrom) : undefined;
  const aiScope = sanitizeText(output.scopeSummary, 240);

  const certNumber =
    aiCertNo ||
    sanitizeText(input.certNumberHint, 64) ||
    `${detectedStandard}-BD-${new Date().getUTCFullYear()}-${shortDeterministicCode(safeFileName)}`;
  if (!aiCertNo) warnings.push("Certificate number not readable by AI vision; used hint/default.");

  const issuer =
    aiIssuer || sanitizeText(input.issuerHint, 120) || DEFAULT_ISSUER_MAP[detectedStandard];
  if (!aiIssuer) warnings.push("Issuer not readable by AI vision; used hint/default.");

  const validUntil =
    aiValidUntil || sanitizeText(input.validUntilHint, 32) || getFallbackValidUntil();
  if (!aiValidUntil) warnings.push("Expiry date not readable by AI vision; used hint/default.");

  const confidence = Number(Math.min(0.99, Math.max(0.1, output.confidence)).toFixed(2));

  return {
    detectedStandard,
    extracted: {
      certNumber,
      standard: detectedStandard,
      facilityName: aiFacility || safeFacilityHint || "Supplier Facility",
      validUntil,
      ...(aiValidFrom ? { validFrom: aiValidFrom } : {}),
      issuer,
      scopeSummary: aiScope || sanitizeText(`${SCOPE_MAP[detectedStandard]} · parsed from ${safeFileName}`, 240),
      confidence,
      extractionEngine: "ai_vision",
      ...(warnings.length > 0 ? { warnings } : {}),
    },
  };
}

export async function extractCertificateAndTelemetry(
  input: OcrExtractionInput
): Promise<OcrExtractionOutput> {
  const mimeType = input.mimeType.toLowerCase();

  // a) Spreadsheet & CSV utility telemetry parser
  if (isSpreadsheetInput(mimeType, input.fileName)) {
    return parseSpreadsheetTelemetry(input);
  }

  const isVisionMime =
    mimeType === "application/pdf" || mimeType === "image/png" || mimeType === "image/jpeg";

  // b) Multimodal AI vision extraction when configured
  if (isVisionMime && input.bytes && input.bytes.length > 0 && getOcrEngineMode() === "ai_vision") {
    try {
      return await runAiVisionExtraction(input);
    } catch (err) {
      const reason = err instanceof Error ? sanitizeText(err.message, 120) : "provider error";
      console.warn(`[TraceRail OCR] AI vision fallback triggered (${reason}).`);
      if (mimeType === "application/pdf") {
        return parsePdfLocally(input, [
          `AI vision unavailable (${reason}); fell back to local PDF text extraction.`,
        ]);
      }
      return buildMetadataFallback(input, input.standardHint ?? "GOTS", [
        `AI vision unavailable (${reason}); fell back to metadata hints.`,
      ]);
    }
  }

  // c) Local PDF text & regex entity parser
  if (mimeType === "application/pdf") {
    return parsePdfLocally(input);
  }

  // d) Image or unsupported MIME without AI vision credentials
  return buildMetadataFallback(input, input.standardHint ?? "GOTS", [
    "No AI vision API key configured for image OCR; using provided metadata hints.",
  ]);
}
