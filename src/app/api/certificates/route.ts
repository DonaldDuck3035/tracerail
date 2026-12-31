import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import {
  appendAuditLog,
  makeId,
  readDb,
  withDbTransaction,
  withOrgScope,
} from "@/lib/db";
import { extractCertificateAndTelemetry } from "@/lib/ocr";
import {
  ALLOWED_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  getClientIp,
  sanitizeText,
  validateMagicBytes,
  verifySameOrigin,
} from "@/lib/security";
import {
  deleteCertificateBlob,
  putCertificateBlob,
  signCertificateFileUrl,
} from "@/lib/storage";
import type { CertificateDoc, CertificateStandard, CertificateStatus } from "@/lib/types";
import { computeCertStatus, daysUntil } from "@/lib/utils";
import {
  buildDemoCertificateBytes,
  recomputeSupplierAndStyleStatuses,
} from "./_compliance";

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

  const scope = await withOrgScope(auth.session.orgId);
  const supplierMap = new Map(scope.suppliers.map((s) => [s.id, s]));

  let certificates = scope.certificates.map((cert) => {
    const computedStatus = computeCertStatus(cert.validUntil, cert.status);
    return {
      ...cert,
      status: computedStatus,
      fileUrl: signCertificateFileUrl({
        certId: cert.id,
        scope: `org:${auth.session.orgId}`,
      }),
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

  const dbCheck = await readDb();
  const orgCheck = dbCheck.organizations.find(
    (o) => o.id === auth.session.orgId && !o.deletedAt
  );
  if (!orgCheck) {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }

  if (orgCheck.quotas.ocrScansUsed >= orgCheck.quotas.ocrScansLimit) {
    return NextResponse.json(
      {
        error: `Monthly OCR scan quota reached (${orgCheck.quotas.ocrScansLimit}). Upgrade plan or purchase OCR add-on.`,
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
  let uploadedBytes: Uint8Array | null = null;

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
      if (fileEntry.size === 0 || fileEntry.size > MAX_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "File must be non-empty and under 5 MB" },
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
      uploadedBytes = bytes;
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
  }

  const supplierCheck = dbCheck.suppliers.find(
    (s) => s.id === supplierId && s.orgId === orgCheck.id && !s.deletedAt
  );
  if (!supplierCheck) {
    return NextResponse.json(
      { error: "Valid supplierId within your organization is required" },
      { status: 400 }
    );
  }

  if (styleId) {
    const styleCheck = dbCheck.styles.find(
      (s) => s.id === styleId && s.orgId === orgCheck.id && !s.deletedAt
    );
    if (!styleCheck) {
      return NextResponse.json({ error: "Referenced style not found" }, { status: 400 });
    }
  }

  const standardHint: CertificateStandard | undefined = VALID_STANDARDS.has(
    standardRaw as CertificateStandard
  )
    ? (standardRaw as CertificateStandard)
    : undefined;

  let fileBytes: Uint8Array;
  if (uploadedBytes) {
    fileBytes = uploadedBytes;
  } else {
    const generated = buildDemoCertificateBytes({
      standard: standardHint ?? "GOTS",
      certNumber,
      issuer,
      facilityName: supplierCheck.name,
      validUntil,
      fileName,
      mimeType,
    });
    fileBytes = generated.bytes;
    mimeType = generated.mimeType;
    fileName = generated.fileName;
  }

  const certId = makeId("cert");
  const ocrResult = await extractCertificateAndTelemetry({
    bytes: fileBytes,
    mimeType,
    fileName,
    standardHint,
    certNumberHint: certNumber || undefined,
    facilityName: supplierCheck.name,
    validUntilHint: validUntil || undefined,
    issuerHint: issuer || undefined,
  });

  const standard: CertificateStandard = standardHint ?? ocrResult.detectedStandard;
  const extracted = {
    ...ocrResult.extracted,
    standard,
  };

  const stored = await putCertificateBlob({
    orgId: orgCheck.id,
    certId,
    fileName,
    bytes: fileBytes,
    mimeType,
  });

  const ip = getClientIp(req);
  let outcome:
    | { kind: "ok"; certificate: CertificateDoc; supplierName: string }
    | { kind: "no_org" }
    | { kind: "quota"; limit: number }
    | { kind: "no_supplier" }
    | { kind: "no_style" };

  try {
    outcome = await withDbTransaction((db) => {
      const org = db.organizations.find(
        (o) => o.id === auth.session.orgId && !o.deletedAt
      );
      if (!org) return { kind: "no_org" as const };
      if (org.quotas.ocrScansUsed >= org.quotas.ocrScansLimit) {
        return { kind: "quota" as const, limit: org.quotas.ocrScansLimit };
      }

      const supplier = db.suppliers.find(
        (s) => s.id === supplierId && s.orgId === org.id && !s.deletedAt
      );
      if (!supplier) return { kind: "no_supplier" as const };

      if (styleId) {
        const style = db.styles.find(
          (s) => s.id === styleId && s.orgId === org.id && !s.deletedAt
        );
        if (!style) return { kind: "no_style" as const };
      }

      const now = new Date().toISOString();
      const finalValidUntil = extracted.validUntil;
      const status = computeCertStatus(finalValidUntil);

      const certificate: CertificateDoc = {
        id: certId,
        orgId: org.id,
        supplierId: supplier.id,
        styleId,
        standard,
        certNumber: extracted.certNumber,
        issuer: extracted.issuer,
        validFrom: extracted.validFrom || now.slice(0, 10),
        validUntil: finalValidUntil,
        status,
        fileName,
        mimeType,
        fileSizeBytes: stored.fileSizeBytes,
        sha256: stored.sha256,
        storageKey: stored.storageKey,
        storageProvider: stored.provider,
        source: "dashboard",
        extracted,
        utilityMetrics: ocrResult.utilityMetrics,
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
        ip,
      });

      return { kind: "ok" as const, certificate, supplierName: supplier.name };
    });
  } catch (err) {
    await deleteCertificateBlob(stored.storageKey, stored.provider).catch(() => {});
    throw err;
  }

  if (outcome.kind !== "ok") {
    await deleteCertificateBlob(stored.storageKey, stored.provider).catch(() => {});
    if (outcome.kind === "no_org") {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }
    if (outcome.kind === "quota") {
      return NextResponse.json(
        {
          error: `Monthly OCR scan quota reached (${outcome.limit}). Upgrade plan or purchase OCR add-on.`,
        },
        { status: 429 }
      );
    }
    if (outcome.kind === "no_style") {
      return NextResponse.json({ error: "Referenced style not found" }, { status: 400 });
    }
    return NextResponse.json(
      { error: "Valid supplierId within your organization is required" },
      { status: 400 }
    );
  }

  const fileUrl = signCertificateFileUrl({
    certId: outcome.certificate.id,
    scope: `org:${outcome.certificate.orgId}`,
  });

  return NextResponse.json(
    {
      certificate: {
        ...outcome.certificate,
        fileUrl,
        daysRemaining: daysUntil(outcome.certificate.validUntil),
        supplierName: outcome.supplierName,
      },
    },
    { status: 201 }
  );
}
