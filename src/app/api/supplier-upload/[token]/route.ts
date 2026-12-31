import { NextResponse, type NextRequest } from "next/server";
import {
  appendAuditLog,
  getIdempotencyRecord,
  makeId,
  pushNotification,
  readDb,
  recordOutboxEmail,
  saveIdempotencyRecord,
  withDbTransaction,
} from "@/lib/db";
import { sendCertificateAlertEmail } from "@/lib/email";
import { extractCertificateAndTelemetry } from "@/lib/ocr";
import {
  ALLOWED_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  checkRateLimit,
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
import type { CertificateDoc, CertificateStandard } from "@/lib/types";
import { daysUntil, getAppUrl } from "@/lib/utils";
import {
  buildDemoCertificateBytes,
  recomputeSupplierAndStyleStatuses,
} from "../../certificates/_compliance";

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

  const db = await readDb();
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

  const dbCheck = await readDb();
  const supplierCheck = dbCheck.suppliers.find(
    (s) => s.uploadToken === cleanToken && !s.deletedAt
  );
  if (!supplierCheck) {
    return NextResponse.json(
      { error: "Upload link not found or expired" },
      { status: 404 }
    );
  }

  const orgCheck = dbCheck.organizations.find(
    (o) => o.id === supplierCheck.orgId && !o.deletedAt
  );
  if (!orgCheck) {
    return NextResponse.json(
      { error: "Requesting organization is no longer active" },
      { status: 404 }
    );
  }

  const idempotencyKey = sanitizeText(req.headers.get("idempotency-key"), 128) || null;
  if (idempotencyKey) {
    const existing = getIdempotencyRecord(dbCheck, `portal:${cleanToken}:${idempotencyKey}`);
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

  if (orgCheck.quotas.ocrScansUsed >= orgCheck.quotas.ocrScansLimit) {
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
  let uploadedBytes: Uint8Array | null = null;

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
    uploadedBytes = bytes;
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

  let outcome:
    | {
        kind: "ok";
        certificate: CertificateDoc;
        now: string;
        orgName: string;
        supplierName: string;
        alertRecipients: string[];
      }
    | { kind: "duplicate"; resourceId: string }
    | { kind: "no_supplier" }
    | { kind: "no_org" }
    | { kind: "quota" };

  try {
    outcome = await withDbTransaction((db) => {
      const supplier = db.suppliers.find(
        (s) => s.uploadToken === cleanToken && !s.deletedAt
      );
      if (!supplier) return { kind: "no_supplier" as const };

      const org = db.organizations.find((o) => o.id === supplier.orgId && !o.deletedAt);
      if (!org) return { kind: "no_org" as const };

      if (idempotencyKey) {
        const existing = getIdempotencyRecord(db, `portal:${cleanToken}:${idempotencyKey}`);
        if (existing) {
          return { kind: "duplicate" as const, resourceId: existing.resourceId };
        }
      }

      if (org.quotas.ocrScansUsed >= org.quotas.ocrScansLimit) {
        return { kind: "quota" as const };
      }

      const now = new Date().toISOString();
      const status = daysUntil(extracted.validUntil) < 0 ? "expired" : "pending_review";

      const certificate: CertificateDoc = {
        id: certId,
        orgId: org.id,
        supplierId: supplier.id,
        standard,
        certNumber: extracted.certNumber,
        issuer: extracted.issuer,
        validFrom: extracted.validFrom || now.slice(0, 10),
        validUntil: extracted.validUntil,
        status,
        fileName,
        mimeType,
        fileSizeBytes: stored.fileSizeBytes,
        sha256: stored.sha256,
        storageKey: stored.storageKey,
        storageProvider: stored.provider,
        source: "whatsapp_portal",
        extracted,
        utilityMetrics: ocrResult.utilityMetrics,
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

      const alertRecipients = db.users
        .filter(
          (u) =>
            u.orgId === org.id &&
            !u.deletedAt &&
            (u.role === "owner" || u.role === "admin")
        )
        .map((u) => u.email);

      return {
        kind: "ok" as const,
        certificate,
        now,
        orgName: org.name,
        supplierName: supplier.name,
        alertRecipients,
      };
    });
  } catch (err) {
    await deleteCertificateBlob(stored.storageKey, stored.provider).catch(() => {});
    throw err;
  }

  if (outcome.kind !== "ok") {
    await deleteCertificateBlob(stored.storageKey, stored.provider).catch(() => {});
    if (outcome.kind === "duplicate") {
      return NextResponse.json(
        {
          duplicate: true,
          resourceId: outcome.resourceId,
          message: "This submission was already processed.",
        },
        { status: 200 }
      );
    }
    if (outcome.kind === "quota") {
      return NextResponse.json(
        {
          error:
            "The requesting buyer has reached their monthly document processing quota. Please contact them directly.",
        },
        { status: 429 }
      );
    }
    if (outcome.kind === "no_org") {
      return NextResponse.json(
        { error: "Requesting organization is no longer active" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { error: "Upload link not found or expired" },
      { status: 404 }
    );
  }

  const { certificate, now, orgName, supplierName, alertRecipients } = outcome;
  const remainingDays = daysUntil(certificate.extracted.validUntil);
  if (certificate.status === "expired" || remainingDays <= 30) {
    const dashboardUrl = `${getAppUrl()}/dashboard/certificates`;
    const alertStatus = certificate.status === "expired" ? "expired" : "expiring_soon";
    try {
      for (const toEmail of alertRecipients) {
        const emailResult = await sendCertificateAlertEmail({
          toEmail,
          orgName,
          supplierName,
          standard: certificate.standard,
          certNumber: certificate.certNumber,
          status: alertStatus,
          validUntil: certificate.validUntil,
          dashboardUrl,
        });
        await recordOutboxEmail({
          orgId: certificate.orgId,
          toEmail: emailResult.toEmail,
          subject: emailResult.subject,
          template: emailResult.template,
          htmlBody: emailResult.htmlBody,
          textBody: emailResult.textBody,
          provider: emailResult.provider,
          providerMessageId: emailResult.messageId,
          previewUrl: emailResult.previewUrl,
          status: emailResult.status,
        });
      }
    } catch (err) {
      console.warn(
        "[TraceRail Portal] Failed to dispatch certificate alert email:",
        err instanceof Error ? err.message : "unknown error"
      );
    }
  }

  const fileUrl = signCertificateFileUrl({
    certId: certificate.id,
    scope: `portal:${cleanToken}`,
  });

  return NextResponse.json(
    {
      certificate: {
        ...certificate,
        fileUrl,
      },
      receipt: {
        id: certificate.id,
        standard: certificate.standard,
        certNumber: certificate.certNumber,
        status: certificate.status,
        sha256: certificate.sha256,
        extracted: certificate.extracted,
        submittedAt: now,
        fileUrl,
      },
    },
    { status: 201 }
  );
}
