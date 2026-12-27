import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appendAuditLog, makeId, readDb, withOrgScope, writeDb } from "@/lib/db";
import {
  ALLOWED_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  getClientIp,
  sanitizeText,
  sha256Hex,
  simulateCertificateOcr,
  validateMagicBytes,
  verifySameOrigin,
} from "@/lib/security";
import type { CertificateDoc, CertificateStandard, CertificateStatus } from "@/lib/types";
import { computeCertStatus, daysUntil } from "@/lib/utils";
import { recomputeSupplierAndStyleStatuses } from "./_compliance";

const VALID_STANDARDS = new Set<CertificateStandard>([
  "GOTS",
  "GRS",
  "RCS",
  "OEKO-TEX",
  "ZDHC-MRSL",
  "ISO-14001",
  "UTILITY-LOG",
]);

const VALID_STATUSES = new Set<CertificateStatus>([
  "verified",
  "expiring",
  "expired",
  "pending_review",
  "rejected",
]);

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const statusFilter = req.nextUrl.searchParams.get("status");
  const supplierFilter = req.nextUrl.searchParams.get("supplierId");
  const styleFilter = req.nextUrl.searchParams.get("styleId");

  const scope = withOrgScope(auth.session.orgId);
  const supplierMap = new Map(scope.suppliers.map((s) => [s.id, s]));

  let certificates = scope.certificates.map((cert) => {
    const computedStatus = computeCertStatus(cert.validUntil, cert.status);
    return {
      ...cert,
      status: computedStatus,
      daysRemaining: daysUntil(cert.validUntil),
      supplierName: supplierMap.get(cert.supplierId)?.name ?? "Unknown Supplier",
    };
  });

  if (statusFilter && VALID_STATUSES.has(statusFilter as CertificateStatus)) {
    certificates = certificates.filter((c) => c.status === statusFilter);
  }
  if (supplierFilter) {
    certificates = certificates.filter((c) => c.supplierId === supplierFilter);
  }
  if (styleFilter) {
    certificates = certificates.filter((c) => c.styleId === styleFilter);
  }

  certificates.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return NextResponse.json({ certificates });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const auth = await requireAuth(req, ["owner", "admin", "member"]);
  if ("error" in auth) return auth.error;

  const db = readDb();
  const org = db.organizations.find(
    (o) => o.id === auth.session.orgId && !o.deletedAt
  );
  if (!org) {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }

  if (org.quotas.ocrScansUsed >= org.quotas.ocrScansLimit) {
    return NextResponse.json(
      {
        error: `Monthly OCR scan quota reached (${org.quotas.ocrScansLimit}). Upgrade plan or purchase OCR add-on.`,
      },
      { status: 429 }
    );
  }

  const contentType = req.headers.get("content-type") ?? "";
  let supplierId = "";
  let styleId: string | undefined;
  let standardRaw = "";
  let certNumber = "";
  let validUntil = "";
  let issuer = "";
  let notes = "";
  let fileName = "certificate.pdf";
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

    supplierId = sanitizeText(formData.get("supplierId"), 64);
    const styleVal = sanitizeText(formData.get("styleId"), 64);
    styleId = styleVal || undefined;
    standardRaw = sanitizeText(formData.get("standard"), 32);
    certNumber = sanitizeText(formData.get("certNumber"), 64);
    validUntil = sanitizeText(formData.get("validUntil"), 32);
    issuer = sanitizeText(formData.get("issuer"), 120);
    notes = sanitizeText(formData.get("notes"), 400);

    const fileEntry = formData.get("file");
    if (fileEntry && fileEntry instanceof File) {
      if (fileEntry.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "File exceeds maximum allowed size of 5 MB" },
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
      fileName = sanitizeText(fileEntry.name, 120) || "certificate.pdf";
      mimeType = detectedMime;
      fileSizeBytes = bytes.byteLength;
      sha256 = sha256Hex(bytes);
    }
  } else {
    let body: Record<string, unknown>;
    try {
      body = (await req.json()) as Record<string, unknown>;
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    supplierId = sanitizeText(body.supplierId, 64);
    const styleVal = sanitizeText(body.styleId, 64);
    styleId = styleVal || undefined;
    standardRaw = sanitizeText(body.standard, 32);
    certNumber = sanitizeText(body.certNumber, 64);
    validUntil = sanitizeText(body.validUntil, 32);
    issuer = sanitizeText(body.issuer, 120);
    notes = sanitizeText(body.notes, 400);
    fileName = sanitizeText(body.fileName, 120) || "uploaded-certificate.pdf";
    const reqMime = sanitizeText(body.mimeType, 100) || "application/pdf";
    mimeType = ALLOWED_MIME_TYPES.has(reqMime) ? reqMime : "application/pdf";
    const reqSize = Number(body.fileSizeBytes);
    fileSizeBytes =
      Number.isFinite(reqSize) && reqSize > 0
        ? Math.min(Math.round(reqSize), MAX_UPLOAD_BYTES)
        : 245760;
    sha256 = sha256Hex(
      `${org.id}|${supplierId}|${standardRaw}|${certNumber}|${fileName}|${Date.now()}`
    );
  }

  const supplier = db.suppliers.find(
    (s) => s.id === supplierId && s.orgId === org.id && !s.deletedAt
  );
  if (!supplier) {
    return NextResponse.json(
      { error: "Valid supplierId within your organization is required" },
      { status: 400 }
    );
  }

  if (styleId) {
    const style = db.styles.find(
      (s) => s.id === styleId && s.orgId === org.id && !s.deletedAt
    );
    if (!style) {
      return NextResponse.json({ error: "Referenced style not found" }, { status: 400 });
    }
  }

  const standard: CertificateStandard = VALID_STANDARDS.has(
    standardRaw as CertificateStandard
  )
    ? (standardRaw as CertificateStandard)
    : "GOTS";

  if (!sha256) {
    fileSizeBytes = 214500;
    sha256 = sha256Hex(
      `${org.id}|${supplier.id}|${standard}|${certNumber}|${fileName}|${Date.now()}`
    );
  }

  const extracted = simulateCertificateOcr({
    standard,
    certNumber,
    facilityName: supplier.name,
    validUntil,
    issuer,
    fileName,
  });

  const now = new Date().toISOString();
  const finalValidUntil = extracted.validUntil;
  const status = computeCertStatus(finalValidUntil);

  const certificate: CertificateDoc = {
    id: makeId("cert"),
    orgId: org.id,
    supplierId: supplier.id,
    styleId,
    standard,
    certNumber: extracted.certNumber,
    issuer: extracted.issuer,
    validFrom: now.slice(0, 10),
    validUntil: finalValidUntil,
    status,
    fileName,
    mimeType,
    fileSizeBytes,
    sha256,
    source: "dashboard",
    extracted,
    notes: notes || undefined,
    reviewedBy: auth.session.name,
    createdAt: now,
    updatedAt: now,
  };

  db.certificates.unshift(certificate);
  org.quotas.ocrScansUsed += 1;
  org.updatedAt = now;
  supplier.lastUploadAt = now;
  recomputeSupplierAndStyleStatuses(db, org.id, supplier.id);

  appendAuditLog(db, {
    orgId: org.id,
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    action: "certificate.uploaded",
    targetType: "certificate",
    targetId: certificate.id,
    summary: `Uploaded ${certificate.standard} (${certificate.certNumber}) for ${supplier.name} via dashboard OCR`,
    ip: getClientIp(req),
  });
  writeDb(db);

  return NextResponse.json(
    {
      certificate: {
        ...certificate,
        daysRemaining: daysUntil(certificate.validUntil),
        supplierName: supplier.name,
      },
    },
    { status: 201 }
  );
}
