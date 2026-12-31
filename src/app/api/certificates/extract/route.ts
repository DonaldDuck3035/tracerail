import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { readDb } from "@/lib/db";
import { extractCertificateAndTelemetry } from "@/lib/ocr";
import {
  ALLOWED_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  checkRateLimit,
  getClientIp,
  sanitizeText,
  sha256Hex,
  validateMagicBytes,
  verifySameOrigin,
} from "@/lib/security";
import type { CertificateStandard } from "@/lib/types";

const VALID_STANDARDS = new Set<CertificateStandard>([
  "GOTS",
  "GRS",
  "RCS",
  "OEKO-TEX",
  "ZDHC-MRSL",
  "ISO-14001",
  "UTILITY-LOG",
]);

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`cert:extract:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many extraction requests. Please wait briefly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return NextResponse.json(
      { error: "Expected multipart/form-data with a certificate file" },
      { status: 400 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 });
  }

  const uploadToken = sanitizeText(formData.get("uploadToken"), 100);
  const supplierId = sanitizeText(formData.get("supplierId"), 64);
  const standardRaw = sanitizeText(formData.get("standard"), 32);
  const certNumberHint = sanitizeText(formData.get("certNumber"), 64) || undefined;
  const issuerHint = sanitizeText(formData.get("issuer"), 120) || undefined;
  const validUntilHint = sanitizeText(formData.get("validUntil"), 32) || undefined;

  let authorized = false;
  let facilityName = "Supplier Facility";

  if (uploadToken) {
    const db = await readDb();
    const supplier = db.suppliers.find(
      (s) => s.uploadToken === uploadToken && !s.deletedAt
    );
    if (
      supplier &&
      db.organizations.some((o) => o.id === supplier.orgId && !o.deletedAt)
    ) {
      authorized = true;
      facilityName = supplier.name;
    }
  }

  if (!authorized) {
    const auth = await requireAuth(req);
    if ("error" in auth) {
      return uploadToken
        ? NextResponse.json(
            { error: "Invalid upload token or authentication required" },
            { status: 401 }
          )
        : auth.error;
    }
    authorized = true;

    const db = await readDb();
    if (supplierId) {
      const supplier = db.suppliers.find(
        (s) => s.id === supplierId && s.orgId === auth.session.orgId && !s.deletedAt
      );
      if (supplier) {
        facilityName = supplier.name;
      }
    } else {
      const org = db.organizations.find(
        (o) => o.id === auth.session.orgId && !o.deletedAt
      );
      if (org) {
        facilityName = org.name;
      }
    }
  }

  const fileEntry = formData.get("file");
  if (!fileEntry || !(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: "Please attach a certificate file (PDF, PNG, JPEG, CSV, or XLSX)." },
      { status: 400 }
    );
  }
  if (fileEntry.size === 0 || fileEntry.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "File must be non-empty and under 5 MB." },
      { status: 400 }
    );
  }

  const detectedMime = fileEntry.type || "application/octet-stream";
  if (!ALLOWED_MIME_TYPES.has(detectedMime)) {
    return NextResponse.json(
      { error: `Unsupported file type: ${detectedMime}` },
      { status: 400 }
    );
  }

  const bytes = new Uint8Array(await fileEntry.arrayBuffer());
  if (!validateMagicBytes(bytes, detectedMime)) {
    return NextResponse.json(
      { error: "File header bytes do not match the declared MIME type" },
      { status: 400 }
    );
  }

  const fileName = sanitizeText(fileEntry.name, 120) || "certificate.pdf";
  const standardHint = VALID_STANDARDS.has(standardRaw as CertificateStandard)
    ? (standardRaw as CertificateStandard)
    : undefined;

  const sha256 = sha256Hex(bytes);
  const ocrResult = await extractCertificateAndTelemetry({
    bytes,
    mimeType: detectedMime,
    fileName,
    standardHint,
    certNumberHint,
    facilityName,
    validUntilHint,
    issuerHint,
  });

  return NextResponse.json({
    extracted: ocrResult.extracted,
    detectedStandard: ocrResult.detectedStandard,
    utilityMetrics: ocrResult.utilityMetrics,
    sha256,
    fileSizeBytes: bytes.byteLength,
    fileName,
    mimeType: detectedMime,
  });
}
