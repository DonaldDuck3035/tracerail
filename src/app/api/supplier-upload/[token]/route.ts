import { NextResponse, type NextRequest } from "next/server";
import {
  appendAuditLog,
  getIdempotencyRecord,
  makeId,
  pushNotification,
  readDb,
  saveIdempotencyRecord,
  writeDb,
} from "@/lib/db";
import {
  ALLOWED_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  checkRateLimit,
  getClientIp,
  sanitizeText,
  sha256Hex,
  simulateCertificateOcr,
  validateMagicBytes,
  verifySameOrigin,
} from "@/lib/security";
import type { CertificateDoc, CertificateStandard } from "@/lib/types";
import { daysUntil } from "@/lib/utils";
import { recomputeSupplierAndStyleStatuses } from "../../certificates/_compliance";

const VALID_STANDARDS = new Set<CertificateStandard>([
  "GOTS",
  "GRS",
  "RCS",
  "OEKO-TEX",
  "ZDHC-MRSL",
  "ISO-14001",
  "UTILITY-LOG",
]);

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const ip = getClientIp(req);
  const rl = checkRateLimit(`portal:get:${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please slow down." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const cleanToken = sanitizeText(token, 100);
  if (!cleanToken) {
    return NextResponse.json({ error: "Invalid upload link" }, { status: 400 });
  }

  const db = readDb();
  const supplier = db.suppliers.find(
    (s) => s.uploadToken === cleanToken && !s.deletedAt
  );
  if (!supplier) {
    return NextResponse.json(
      { error: "Upload link not found or expired" },
      { status: 404 }
    );
  }

  const org = db.organizations.find((o) => o.id === supplier.orgId && !o.deletedAt);
  if (!org) {
    return NextResponse.json(
      { error: "Requesting organization is no longer active" },
      { status: 404 }
    );
  }

  const recentUploadsCount = db.certificates.filter(
    (c) => c.supplierId === supplier.id && c.orgId === org.id && !c.deletedAt
  ).length;

  return NextResponse.json({
    supplier: {
      name: supplier.name,
      banglaName: supplier.banglaName,
      tier: supplier.tier,
      city: supplier.city,
      status: supplier.status,
      lastUploadAt: supplier.lastUploadAt,
    },
    organization: {
      name: org.name,
      city: org.city,
      bgmeaId: org.bgmeaId,
    },
    recentUploadsCount,
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const { token } = await params;
  const cleanToken = sanitizeText(token, 100);
  const ip = getClientIp(req);

  const rl = checkRateLimit(`portal:post:${ip}:${cleanToken}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Upload rate limit reached. Please wait a minute and retry." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const db = readDb();
  const supplier = db.suppliers.find(
    (s) => s.uploadToken === cleanToken && !s.deletedAt
  );
  if (!supplier) {
    return NextResponse.json(
      { error: "Upload link not found or expired" },
      { status: 404 }
    );
  }

  const org = db.organizations.find((o) => o.id === supplier.orgId && !o.deletedAt);
  if (!org) {
    return NextResponse.json(
      { error: "Requesting organization is no longer active" },
      { status: 404 }
    );
  }

  const idempotencyKey = sanitizeText(req.headers.get("idempotency-key"), 128) || null;
  if (idempotencyKey) {
    const existing = getIdempotencyRecord(db, `portal:${cleanToken}:${idempotencyKey}`);
    if (existing) {
      return NextResponse.json(
        {
          duplicate: true,
          resourceId: existing.resourceId,
          message: "This submission was already processed.",
        },
        { status: 200 }
      );
    }
  }

  if (org.quotas.ocrScansUsed >= org.quotas.ocrScansLimit) {
    return NextResponse.json(
      {
        error:
          "The requesting buyer has reached their monthly document processing quota. Please contact them directly.",
      },
      { status: 429 }
    );
  }

  const contentType = req.headers.get("content-type") ?? "";
  let standardRaw = "";
  let certNumber = "";
  let validUntil = "";
  let issuer = "";
  let notes = "";
  let fileName = "supplier-certificate.pdf";
  let mimeType = "application/pdf";
  let fileSizeBytes = 0;
  let sha256 = "";

  if (contentType.includes("multipart/form-data")) {
    let formData: FormData;
    try {
      formData = await req.formData();
    } catch {
      return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 });
    }

    standardRaw = sanitizeText(formData.get("standard"), 32);
    certNumber = sanitizeText(formData.get("certNumber"), 64);
    validUntil = sanitizeText(formData.get("validUntil"), 32);
    issuer = sanitizeText(formData.get("issuer"), 120);
    notes = sanitizeText(formData.get("notes"), 400);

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
        { error: `Unsupported file type (${detectedMime}). Allowed: PDF, PNG, JPEG, CSV, XLSX.` },
        { status: 400 }
      );
    }
    const bytes = new Uint8Array(await fileEntry.arrayBuffer());
    if (!validateMagicBytes(bytes, detectedMime)) {
      return NextResponse.json(
        { error: "Uploaded file content does not match its declared file type." },
        { status: 400 }
      );
    }
    fileName = sanitizeText(fileEntry.name, 120) || "supplier-certificate.pdf";
    mimeType = detectedMime;
    fileSizeBytes = bytes.byteLength;
    sha256 = sha256Hex(bytes);
  } else {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    standardRaw = sanitizeText(body.standard, 32);
    certNumber = sanitizeText(body.certNumber, 64);
    validUntil = sanitizeText(body.validUntil, 32);
    issuer = sanitizeText(body.issuer, 120);
    notes = sanitizeText(body.notes, 400);
    fileName = sanitizeText(body.fileName, 120) || "demo-certificate.pdf";
    const reqMime = sanitizeText(body.mimeType, 100) || "application/pdf";
    if (!ALLOWED_MIME_TYPES.has(reqMime)) {
      return NextResponse.json(
        { error: `Unsupported file type (${reqMime}).` },
        { status: 400 }
      );
    }
    mimeType = reqMime;
    const reqSize = Number(body.fileSizeBytes);
    fileSizeBytes =
      Number.isFinite(reqSize) && reqSize > 0
        ? Math.min(Math.round(reqSize), MAX_UPLOAD_BYTES)
        : 312400;
    sha256 = sha256Hex(
      `${org.id}|${supplier.id}|${standardRaw}|${certNumber}|${fileName}|${Date.now()}`
    );
  }

  const standard: CertificateStandard = VALID_STANDARDS.has(
    standardRaw as CertificateStandard
  )
    ? (standardRaw as CertificateStandard)
    : "GOTS";

  const extracted = simulateCertificateOcr({
    standard,
    certNumber,
    facilityName: supplier.name,
    validUntil,
    issuer,
    fileName,
  });

  const now = new Date().toISOString();
  const status = daysUntil(extracted.validUntil) < 0 ? "expired" : "pending_review";

  const certificate: CertificateDoc = {
    id: makeId("cert"),
    orgId: org.id,
    supplierId: supplier.id,
    standard,
    certNumber: extracted.certNumber,
    issuer: extracted.issuer,
    validFrom: now.slice(0, 10),
    validUntil: extracted.validUntil,
    status,
    fileName,
    mimeType,
    fileSizeBytes,
    sha256,
    source: "whatsapp_portal",
    extracted,
    notes: notes || undefined,
    createdAt: now,
    updatedAt: now,
  };

  db.certificates.unshift(certificate);
  org.quotas.ocrScansUsed += 1;
  org.updatedAt = now;
  supplier.lastUploadAt = now;
  recomputeSupplierAndStyleStatuses(db, org.id, supplier.id);

  if (idempotencyKey) {
    saveIdempotencyRecord(db, `portal:${cleanToken}:${idempotencyKey}`, 201, certificate.id);
  }

  pushNotification(db, {
    orgId: org.id,
    channel: "whatsapp",
    severity: status === "expired" ? "critical" : "success",
    title: `New ${standard} upload from ${supplier.name}`,
    body: `${extracted.certNumber} (${fileName}) parsed via AI OCR and queued for review.`,
    href: "/dashboard/certificates",
  });

  appendAuditLog(db, {
    orgId: org.id,
    actorId: supplier.id,
    actorEmail: `portal:${cleanToken}`,
    actorRole: "supplier_portal",
    action: "certificate.portal_uploaded",
    targetType: "certificate",
    targetId: certificate.id,
    summary: `Supplier ${supplier.name} uploaded ${standard} (${extracted.certNumber}) via zero-login portal`,
    ip,
  });

  writeDb(db);

  return NextResponse.json(
    {
      certificate,
      receipt: {
        id: certificate.id,
        standard: certificate.standard,
        certNumber: certificate.certNumber,
        status: certificate.status,
        sha256: certificate.sha256,
        extracted: certificate.extracted,
        submittedAt: now,
      },
    },
    { status: 201 }
  );
}
