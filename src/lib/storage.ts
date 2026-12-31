import crypto from "crypto";
import fs from "fs";
import path from "path";
import { BlobNotFoundError, del, get, put } from "@vercel/blob";

export type StorageProvider = "vercel_blob" | "local_disk";

export interface SeedCertificateMeta {
  certNumber?: string;
  standard?: string;
  issuer?: string;
  facilityName?: string;
  validFrom?: string;
  validUntil?: string;
  scopeSummary?: string;
}

interface SeedCertificateSpec {
  certId: string;
  fileName: string;
  mimeType: "application/pdf" | "image/jpeg" | "text/csv";
  standard: string;
  certNumber: string;
  issuer: string;
  facilityName: string;
  validFrom: string;
  validUntil: string;
  scopeSummary: string;
}

const DEFAULT_SIGNING_SECRET =
  "dev-tracerail-local-jwt-secret-key-2026-change-in-prod-9f8e7d6c";

/**
 * Valid baseline 16x16 JFIF JPEG (starts with FF D8 FF E0, ends with FF D9).
 * Generated once deterministically (solid emerald-teal swatch #0f5c48, quality 85).
 */
const MINIMAL_JFIF_JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDx2iiitT4Q/9k=";

const SEED_CERT_SPECS: Record<string, SeedCertificateSpec> = {
  cert_gots_jamuna: {
    certId: "cert_gots_jamuna",
    fileName: "jamuna-gots-2026-2027.pdf",
    mimeType: "application/pdf",
    standard: "GOTS",
    certNumber: "CU-GOTS-BD-849201",
    issuer: "Control Union Certifications",
    facilityName: "Jamuna Recycled Spinning",
    validFrom: "2026-07-02",
    validUntil: "2027-07-02",
    scopeSummary: "100% Organic & recycled combed cotton yarn spinning",
  },
  cert_grs_meghna: {
    certId: "cert_grs_meghna",
    fileName: "meghna-grs-scope.pdf",
    mimeType: "application/pdf",
    standard: "GRS",
    certNumber: "ITK-GRS-BD-33108",
    issuer: "Intertek Bangladesh",
    facilityName: "Meghna Wash & Laser Co.",
    validFrom: "2026-08-11",
    validUntil: "2027-08-11",
    scopeSummary: "Low-impact ozone denim wash & water recycling",
  },
  cert_oekotex_padma: {
    certId: "cert_oekotex_padma",
    fileName: "padma-oekotex-std100.pdf",
    mimeType: "application/pdf",
    standard: "OEKO-TEX",
    certNumber: "24.HBD.91204",
    issuer: "Hohenstein Institute",
    facilityName: "Padma Eco Dyeing Ltd.",
    validFrom: "2026-01-16",
    validUntil: "2027-01-16",
    scopeSummary: "STANDARD 100 Class II - reactive dyed knit & denim fabrics",
  },
  cert_zdhc_meghna: {
    certId: "cert_zdhc_meghna",
    fileName: "meghna-zdhc-mrsl-l3.pdf",
    mimeType: "application/pdf",
    standard: "ZDHC-MRSL",
    certNumber: "ZDHC-L3-88412",
    issuer: "ZDHC Gateway",
    facilityName: "Meghna Wash & Laser Co.",
    validFrom: "2026-09-30",
    validUntil: "2027-09-30",
    scopeSummary: "ClearStream wastewater conformance Level 3",
  },
  cert_iso_buriganga: {
    certId: "cert_iso_buriganga",
    fileName: "buriganga-iso14001-2025.jpg",
    mimeType: "image/jpeg",
    standard: "ISO-14001",
    certNumber: "BV-ISO14-BD-00419",
    issuer: "Bureau Veritas BD",
    facilityName: "Buriganga Trims & Zippers",
    validFrom: "2025-12-14",
    validUntil: "2026-12-15",
    scopeSummary: "Environmental management system - metal zippers & trims",
  },
  cert_utility_padma: {
    certId: "cert_utility_padma",
    fileName: "padma-q4-water-energy.csv",
    mimeType: "text/csv",
    standard: "UTILITY-LOG",
    certNumber: "UTIL-PADMA-2026-Q4",
    issuer: "DESCO / WASA Monthly Feed",
    facilityName: "Padma Eco Dyeing Ltd.",
    validFrom: "2026-11-29",
    validUntil: "2027-02-27",
    scopeSummary: "Monthly boiler gas, electricity kWh & ETP recycled water ratio (62%)",
  },
};

function hasVercelBlobToken(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

export function getStorageCapabilities(): StorageProvider {
  return hasVercelBlobToken() ? "vercel_blob" : "local_disk";
}

function getLocalBlobRoot(): string {
  const configured = process.env.TRACERAIL_BLOB_DIR?.trim();
  if (configured) return path.resolve(configured);
  if (process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.resolve("/tmp/tracerail-blobs");
  }
  return path.resolve(process.cwd(), ".local-db", "blobs");
}

function getFileSigningSecret(): string {
  return (
    process.env.TRACERAIL_FILE_SIGNING_SECRET ||
    process.env.TRACERAIL_JWT_SECRET ||
    process.env.TRACERAIL_WEBHOOK_SECRET ||
    DEFAULT_SIGNING_SECRET
  );
}

function computeSha256Hex(bytes: Uint8Array): string {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function sanitizeStorageSegment(segment: string, fallback: string): string {
  const cleaned = String(segment ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[/\\]+/g, "")
    .replace(/\.\.+/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/^[._-]+|[._-]+$/g, "")
    .slice(0, 100);
  return cleaned || fallback;
}

export function sanitizeStorageFileName(fileName: string): string {
  const raw = String(fileName ?? "").replace(/[\u0000-\u001f\u007f]/g, "");
  const base = raw.split(/[/\\]+/).pop() ?? "";
  const cleaned = base
    .replace(/\.\.+/g, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[._-]+/, "")
    .replace(/[_-]+$/, "")
    .slice(0, 140);
  return cleaned && /[a-zA-Z0-9]/.test(cleaned) ? cleaned : "certificate.pdf";
}

export function buildCertificateStorageKey(
  orgId: string,
  certId: string,
  fileName: string
): string {
  const safeOrgId = sanitizeStorageSegment(orgId, "org");
  const safeCertId = sanitizeStorageSegment(certId, "cert");
  const safeFileName = sanitizeStorageFileName(fileName);
  return `certificates/${safeOrgId}/${safeCertId}/${safeFileName}`;
}

function isRemoteHttpUrl(value: string): boolean {
  return value.startsWith("https://") || value.startsWith("http://");
}

function resolveSafeLocalPath(storageKey: string): string {
  if (
    !storageKey ||
    storageKey.includes("\0") ||
    storageKey.includes("\\") ||
    path.isAbsolute(storageKey)
  ) {
    throw new Error("Invalid storage key: path traversal rejected");
  }
  const segments = storageKey.split("/");
  if (segments.some((seg) => !seg || seg === "." || seg === "..")) {
    throw new Error("Invalid storage key: illegal path segment");
  }
  const rootDir = getLocalBlobRoot();
  const resolved = path.resolve(rootDir, storageKey);
  if (!resolved.startsWith(rootDir + path.sep)) {
    throw new Error("Invalid storage key: escapes blob root directory");
  }
  return resolved;
}

function writeLocalAtomic(storageKey: string, bytes: Uint8Array): void {
  const targetPath = resolveSafeLocalPath(storageKey);
  const rootDir = getLocalBlobRoot();
  fs.mkdirSync(/* turbopackIgnore: true */ path.dirname(targetPath), { recursive: true });
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${crypto
    .randomBytes(4)
    .toString("hex")}.tmp`;
  if (!path.resolve(tmpPath).startsWith(rootDir + path.sep)) {
    throw new Error("Invalid temporary storage path");
  }
  try {
    fs.writeFileSync(/* turbopackIgnore: true */ tmpPath, bytes);
    fs.renameSync(/* turbopackIgnore: true */ tmpPath, /* turbopackIgnore: true */ targetPath);
  } catch (err) {
    try {
      if (fs.existsSync(/* turbopackIgnore: true */ tmpPath)) fs.unlinkSync(/* turbopackIgnore: true */ tmpPath);
    } catch {
      // ignore temp cleanup failure
    }
    throw err;
  }
}

async function readableStreamToUint8Array(
  stream: ReadableStream<Uint8Array>
): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value && value.byteLength > 0) {
      chunks.push(value);
      total += value.byteLength;
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

export async function putCertificateBlob(params: {
  orgId: string;
  certId: string;
  fileName: string;
  bytes: Uint8Array;
  mimeType: string;
}): Promise<{
  storageKey: string;
  provider: StorageProvider;
  fileSizeBytes: number;
  sha256: string;
}> {
  const storageKey = buildCertificateStorageKey(
    params.orgId,
    params.certId,
    params.fileName
  );
  const sha256 = computeSha256Hex(params.bytes);
  const fileSizeBytes = params.bytes.byteLength;

  if (hasVercelBlobToken()) {
    await put(storageKey, Buffer.from(params.bytes), {
      access: "private",
      contentType: params.mimeType,
      addRandomSuffix: false,
      allowOverwrite: true,
    });
    return { storageKey, provider: "vercel_blob", fileSizeBytes, sha256 };
  }

  writeLocalAtomic(storageKey, params.bytes);
  return { storageKey, provider: "local_disk", fileSizeBytes, sha256 };
}

export async function getCertificateBlob(params: {
  storageKey?: string;
  storageProvider?: StorageProvider;
  orgId: string;
  certId: string;
  fileName: string;
  mimeType: string;
  standard?: string;
  certNumber?: string;
  issuer?: string;
  facilityName?: string;
  validFrom?: string;
  validUntil?: string;
  scopeSummary?: string;
}): Promise<{
  bytes: Uint8Array;
  mimeType: string;
  provider: StorageProvider;
} | null> {
  const storageKey =
    params.storageKey?.trim() ||
    buildCertificateStorageKey(params.orgId, params.certId, params.fileName);

  if (params.storageProvider === "vercel_blob" && hasVercelBlobToken()) {
    try {
      const result = await get(storageKey, { access: "private" });
      if (result && result.statusCode === 200 && result.stream) {
        const bytes = await readableStreamToUint8Array(result.stream);
        return {
          bytes,
          mimeType: result.blob.contentType || params.mimeType,
          provider: "vercel_blob",
        };
      }
    } catch (err) {
      if (!(err instanceof BlobNotFoundError)) {
        throw err;
      }
    }
  }

  if (!isRemoteHttpUrl(storageKey)) {
    const localPath = resolveSafeLocalPath(storageKey);
    if (fs.existsSync(/* turbopackIgnore: true */ localPath)) {
      const buf = fs.readFileSync(/* turbopackIgnore: true */ localPath);
      return {
        bytes: new Uint8Array(buf),
        mimeType: params.mimeType,
        provider: "local_disk",
      };
    }
  }

  if (params.certId in SEED_CERT_SPECS) {
    const seeded = await ensureSeedCertificateBlob(params.certId, params.orgId, {
      certNumber: params.certNumber,
      standard: params.standard,
      issuer: params.issuer,
      facilityName: params.facilityName,
      validFrom: params.validFrom,
      validUntil: params.validUntil,
      scopeSummary: params.scopeSummary,
    });
    if (seeded) {
      return {
        bytes: seeded.bytes,
        mimeType: seeded.mimeType,
        provider: seeded.provider,
      };
    }
  }

  return null;
}

export async function deleteCertificateBlob(
  storageKey: string,
  provider?: StorageProvider
): Promise<void> {
  const trimmedKey = storageKey?.trim();
  if (!trimmedKey) return;

  if (
    hasVercelBlobToken() &&
    (provider === "vercel_blob" || (!provider && isRemoteHttpUrl(trimmedKey)) || !provider)
  ) {
    try {
      await del(trimmedKey);
    } catch (err) {
      if (!(err instanceof BlobNotFoundError)) {
        throw err;
      }
    }
  }

  if (!isRemoteHttpUrl(trimmedKey) && (provider === "local_disk" || !provider)) {
    const localPath = resolveSafeLocalPath(trimmedKey);
    if (fs.existsSync(/* turbopackIgnore: true */ localPath)) {
      fs.unlinkSync(/* turbopackIgnore: true */ localPath);
    }
  }
}

function normalizeToAscii(input: string): string {
  return String(input ?? "")
    .replace(/[\u2014\u2013\u00b7]/g, "-")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u2026/g, "...")
    .replace(/\u00a0/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapePdfString(input: string): string {
  return normalizeToAscii(input)
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function wrapAsciiText(input: string, maxChars: number): string[] {
  const clean = normalizeToAscii(input);
  if (!clean) return ["N/A"];
  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    if (!current) {
      current = word;
    } else if (current.length + 1 + word.length <= maxChars) {
      current = `${current} ${word}`;
    } else {
      lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  const finalLines: string[] = [];
  for (const line of lines) {
    if (line.length <= maxChars) {
      finalLines.push(line);
    } else {
      for (let i = 0; i < line.length; i += maxChars) {
        finalLines.push(line.slice(i, i + maxChars));
      }
    }
  }
  return finalLines;
}

function buildDeterministicPdf(spec: SeedCertificateSpec): Uint8Array {
  const ops: string[] = [];

  // Page border frame
  ops.push("0.82 0.86 0.84 RG 1 w 36 36 540 720 re S");

  // Header banner
  ops.push("0.06 0.36 0.28 rg 36 672 540 84 re f");

  // Banner text
  ops.push("1 1 1 rg");
  ops.push("BT /F2 20 Tf 60 722 Td (TraceRail Compliance Evidence Vault) Tj ET");
  ops.push(
    `BT /F1 11 Tf 60 698 Td (${escapePdfString(
      `${spec.standard} Certificate Summary - EU ESPR 2027 DPP Vault`
    )}) Tj ET`
  );

  // Badge pill & cert header
  ops.push("0.10 0.16 0.14 rg");
  ops.push(
    `BT /F2 15 Tf 60 628 Td (${escapePdfString(
      `${spec.standard} | ${spec.certNumber}`
    )}) Tj ET`
  );
  ops.push("0.82 0.86 0.84 RG 0.75 w 60 614 m 552 614 l S");

  const rows: Array<[string, string]> = [
    ["Record ID", spec.certId],
    ["Certificate Number", spec.certNumber],
    ["Standard", spec.standard],
    ["Facility Name", spec.facilityName],
    ["Issuing Body", spec.issuer],
    ["Valid From", spec.validFrom],
    ["Valid Until", spec.validUntil],
    ["Document File", spec.fileName],
  ];

  let y = 582;
  for (const [label, value] of rows) {
    const wrapped = wrapAsciiText(value, 54);
    ops.push("0.32 0.39 0.36 rg");
    ops.push(`BT /F2 10 Tf 60 ${y} Td (${escapePdfString(label)}:) Tj ET`);
    ops.push("0.09 0.12 0.11 rg");
    for (let i = 0; i < wrapped.length; i += 1) {
      ops.push(
        `BT /F1 11 Tf 196 ${y - i * 16} Td (${escapePdfString(wrapped[i])}) Tj ET`
      );
    }
    const rowStep = Math.max(1, wrapped.length) * 16 + 14;
    ops.push(
      `0.92 0.94 0.93 RG 0.5 w 60 ${y - rowStep + 22} m 552 ${y - rowStep + 22} l S`
    );
    y -= rowStep;
  }

  // Scope summary box
  const scopeLines = wrapAsciiText(spec.scopeSummary, 72);
  const boxHeight = Math.max(76, 38 + scopeLines.length * 16);
  const boxBottom = Math.max(120, y - boxHeight - 6);

  ops.push(`0.95 0.97 0.96 rg 60 ${boxBottom} 492 ${boxHeight} re f`);
  ops.push(`0.76 0.84 0.80 RG 0.75 w 60 ${boxBottom} 492 ${boxHeight} re S`);

  ops.push("0.06 0.36 0.28 rg");
  ops.push(
    `BT /F2 10 Tf 74 ${boxBottom + boxHeight - 20} Td (Scope Summary) Tj ET`
  );
  ops.push("0.12 0.18 0.16 rg");
  for (let i = 0; i < scopeLines.length; i += 1) {
    ops.push(
      `BT /F1 10 Tf 74 ${boxBottom + boxHeight - 40 - i * 16} Td (${escapePdfString(
        scopeLines[i]
      )}) Tj ET`
    );
  }

  // Footer
  ops.push("0.82 0.86 0.84 RG 0.75 w 60 88 m 552 88 l S");
  ops.push("0.38 0.44 0.41 rg");
  ops.push(
    "BT /F1 8.5 Tf 60 70 Td (Deterministic compliance evidence artifact generated by TraceRail.) Tj ET"
  );
  ops.push(
    "BT /F1 8.5 Tf 60 56 Td (Verify authenticity against the SHA-256 digest recorded in the organization passport ledger.) Tj ET"
  );

  const contentStream = ops.join("\n");
  const streamByteLen = Buffer.byteLength(contentStream, "ascii");

  const header = Buffer.from("%PDF-1.4\n", "ascii");
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
    `6 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
  ];

  const chunks: Buffer[] = [header];
  const offsets: number[] = [0];
  let cursor = header.byteLength;

  for (const obj of objects) {
    offsets.push(cursor);
    const buf = Buffer.from(obj, "ascii");
    chunks.push(buf);
    cursor += buf.byteLength;
  }

  const xrefOffset = cursor;
  const xrefLines = [
    "xref",
    `0 ${objects.length + 1}`,
    "0000000000 65535 f ",
  ];
  for (let i = 1; i < offsets.length; i += 1) {
    xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n `);
  }
  const trailer = [
    ...xrefLines,
    "trailer",
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    "startxref",
    String(xrefOffset),
    "%%EOF",
    "",
  ].join("\n");

  chunks.push(Buffer.from(trailer, "ascii"));
  return new Uint8Array(Buffer.concat(chunks));
}

function buildDeterministicJpeg(spec: SeedCertificateSpec): Uint8Array {
  const base = Buffer.from(MINIMAL_JFIF_JPEG_BASE64, "base64");
  // Insert a standard JPEG COM (0xFF 0xFE) segment right after the JFIF APP0 header (bytes 0..19)
  const commentText = normalizeToAscii(
    `TraceRail Evidence | ${spec.certId} | ${spec.standard} | ${spec.certNumber} | ${spec.facilityName} | ${spec.issuer} | ${spec.validFrom}..${spec.validUntil} | ${spec.scopeSummary}`
  ).slice(0, 500);
  const commentBytes = Buffer.from(commentText, "ascii");
  const segmentLen = commentBytes.byteLength + 2;
  const comHeader = Buffer.from([
    0xff,
    0xfe,
    (segmentLen >> 8) & 0xff,
    segmentLen & 0xff,
  ]);

  const app0End = 20; // SOI (2) + APP0 marker (2) + APP0 len (16)
  return new Uint8Array(
    Buffer.concat([
      base.subarray(0, app0End),
      comHeader,
      commentBytes,
      base.subarray(app0End),
    ])
  );
}

function escapeCsvCell(value: string | number): string {
  const text = String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function buildDeterministicCsv(spec: SeedCertificateSpec): Uint8Array {
  // 2026 Q4 Padma Eco Dyeing Ltd. monthly utility feed totaling 120,000 units,
  // 1,128,000 L water (9.4 L/unit), weighted ~62.0% recycled water, 201,600 kWh electricity (1.68 kWh/unit).
  const header = [
    "month",
    "units_produced",
    "water_liters",
    "recycled_water_pct",
    "electricity_kwh",
    "solar_kwh",
    "gas_m3",
    "cert_number",
    "issuer",
  ];
  const rows: Array<Array<string | number>> = [
    ["2026-10", 38000, 357200, 61, 63840, 12768, 9500, spec.certNumber, spec.issuer],
    ["2026-11", 40000, 376000, 62, 67200, 14112, 10000, spec.certNumber, spec.issuer],
    ["2026-12", 42000, 394800, 63, 70560, 15523, 10500, spec.certNumber, spec.issuer],
  ];
  const csv = [
    header.join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
    "",
  ].join("\n");
  return new Uint8Array(Buffer.from(csv, "utf8"));
}

function resolveSeedSpec(
  certId: string,
  meta?: SeedCertificateMeta
): SeedCertificateSpec | null {
  const base = SEED_CERT_SPECS[certId];
  if (!base) return null;
  return {
    ...base,
    standard: meta?.standard?.trim() || base.standard,
    certNumber: meta?.certNumber?.trim() || base.certNumber,
    issuer: meta?.issuer?.trim() || base.issuer,
    facilityName: meta?.facilityName?.trim() || base.facilityName,
    validFrom: meta?.validFrom?.trim() || base.validFrom,
    validUntil: meta?.validUntil?.trim() || base.validUntil,
    scopeSummary: meta?.scopeSummary?.trim() || base.scopeSummary,
  };
}

export function getDeterministicSeedFile(
  certId: string,
  meta?: SeedCertificateMeta
): {
  bytes: Uint8Array;
  sha256: string;
  fileSizeBytes: number;
  mimeType: string;
  fileName: string;
} | null {
  const spec = resolveSeedSpec(certId, meta);
  if (!spec) return null;

  let bytes: Uint8Array;
  if (spec.mimeType === "application/pdf") {
    bytes = buildDeterministicPdf(spec);
  } else if (spec.mimeType === "image/jpeg") {
    bytes = buildDeterministicJpeg(spec);
  } else {
    bytes = buildDeterministicCsv(spec);
  }

  return {
    bytes,
    sha256: computeSha256Hex(bytes),
    fileSizeBytes: bytes.byteLength,
    mimeType: spec.mimeType,
    fileName: spec.fileName,
  };
}

export async function ensureSeedCertificateBlob(
  certId: string,
  orgId: string,
  meta?: SeedCertificateMeta
): Promise<{
  storageKey: string;
  provider: StorageProvider;
  bytes: Uint8Array;
  sha256: string;
  fileSizeBytes: number;
  mimeType: string;
} | null> {
  const seed = getDeterministicSeedFile(certId, meta);
  if (!seed) return null;

  const storageKey = buildCertificateStorageKey(orgId, certId, seed.fileName);

  if (!hasVercelBlobToken()) {
    const localPath = resolveSafeLocalPath(storageKey);
    if (fs.existsSync(/* turbopackIgnore: true */ localPath)) {
      const existing = new Uint8Array(fs.readFileSync(/* turbopackIgnore: true */ localPath));
      if (
        existing.byteLength === seed.fileSizeBytes &&
        computeSha256Hex(existing) === seed.sha256
      ) {
        return {
          storageKey,
          provider: "local_disk",
          bytes: existing,
          sha256: seed.sha256,
          fileSizeBytes: seed.fileSizeBytes,
          mimeType: seed.mimeType,
        };
      }
    }
  }

  const stored = await putCertificateBlob({
    orgId,
    certId,
    fileName: seed.fileName,
    bytes: seed.bytes,
    mimeType: seed.mimeType,
  });

  return {
    storageKey: stored.storageKey,
    provider: stored.provider,
    bytes: seed.bytes,
    sha256: stored.sha256,
    fileSizeBytes: stored.fileSizeBytes,
    mimeType: seed.mimeType,
  };
}

export function signCertificateFileUrl(params: {
  certId: string;
  scope: string;
  ttlSeconds?: number;
  download?: boolean;
}): string {
  const ttl = params.ttlSeconds ?? 900;
  const exp = Math.floor(Date.now() / 1000) + Math.floor(ttl);
  const sig = crypto
    .createHmac("sha256", getFileSigningSecret())
    .update(`${params.certId}.${params.scope}.${exp}`)
    .digest("hex");
  const downloadParam = params.download ? "&download=1" : "";
  return `/api/certificates/${encodeURIComponent(
    params.certId
  )}/file?scope=${encodeURIComponent(params.scope)}&exp=${exp}&sig=${sig}${downloadParam}`;
}

export function verifyCertificateFileSignature(params: {
  certId: string;
  scope: string;
  exp: string;
  sig: string;
}): boolean {
  if (!params.certId || !params.scope || !params.exp || !params.sig) {
    return false;
  }
  if (!/^\d+$/.test(params.exp)) {
    return false;
  }
  const expNum = Number(params.exp);
  if (!Number.isSafeInteger(expNum) || expNum <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", getFileSigningSecret())
    .update(`${params.certId}.${params.scope}.${params.exp}`)
    .digest("hex");

  const sigBuf = Buffer.from(params.sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
