import { NextResponse, type NextRequest } from "next/server";
import { requireAuth, SESSION_COOKIE_NAME } from "@/lib/auth";
import { readDb } from "@/lib/db";
import {
  getCertificateBlob,
  sanitizeStorageFileName,
  verifyCertificateFileSignature,
} from "@/lib/storage";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = req.nextUrl;

  const scope = searchParams.get("scope") ?? "";
  const exp = searchParams.get("exp") ?? "";
  const sig = searchParams.get("sig") ?? "";
  const hasSigParams = Boolean(sig || exp || scope);
  const sigValid =
    hasSigParams &&
    verifyCertificateFileSignature({
      certId: id,
      scope,
      exp,
      sig,
    });

  let sessionOrgId: string | null = null;
  if (!sigValid) {
    const hasSessionCookie = Boolean(req.cookies.get(SESSION_COOKIE_NAME)?.value);
    if (hasSigParams && !hasSessionCookie) {
      return NextResponse.json(
        { error: "Invalid or expired file signature" },
        { status: 403 }
      );
    }
    const auth = await requireAuth(req);
    if ("error" in auth) return auth.error;
    sessionOrgId = auth.session.orgId;
  }

  const db = await readDb();
  const cert = db.certificates.find((c) => c.id === id && !c.deletedAt);
  if (!cert) {
    return NextResponse.json({ error: "Certificate not found" }, { status: 404 });
  }

  const orgActive = db.organizations.some((o) => o.id === cert.orgId && !o.deletedAt);
  if (!orgActive) {
    return NextResponse.json({ error: "Certificate not found" }, { status: 404 });
  }

  if (sigValid) {
    if (scope.startsWith("passport:")) {
      const passportId = scope.slice("passport:".length);
      const passport = db.passports.find(
        (p) =>
          p.id === passportId &&
          p.orgId === cert.orgId &&
          p.certificateIds.includes(cert.id)
      );
      if (!passport) {
        return NextResponse.json(
          { error: "Signed passport scope does not grant access to this certificate" },
          { status: 403 }
        );
      }
    } else if (scope.startsWith("portal:")) {
      const portalToken = scope.slice("portal:".length);
      const supplier = db.suppliers.find(
        (s) =>
          s.uploadToken === portalToken &&
          s.orgId === cert.orgId &&
          s.id === cert.supplierId &&
          !s.deletedAt
      );
      if (!supplier) {
        return NextResponse.json(
          { error: "Signed portal scope does not grant access to this certificate" },
          { status: 403 }
        );
      }
    } else if (scope.startsWith("org:")) {
      const scopedOrgId = scope.slice("org:".length);
      if (scopedOrgId !== cert.orgId) {
        return NextResponse.json(
          { error: "Signed organization scope mismatch" },
          { status: 403 }
        );
      }
    } else {
      return NextResponse.json(
        { error: "Unsupported signed file scope" },
        { status: 403 }
      );
    }
  } else if (sessionOrgId !== cert.orgId) {
    return NextResponse.json({ error: "Certificate not found" }, { status: 404 });
  }

  const supplier = db.suppliers.find(
    (s) => s.id === cert.supplierId && s.orgId === cert.orgId
  );

  const blob = await getCertificateBlob({
    storageKey: cert.storageKey,
    storageProvider: cert.storageProvider,
    orgId: cert.orgId,
    certId: cert.id,
    fileName: cert.fileName,
    mimeType: cert.mimeType,
    standard: cert.standard,
    certNumber: cert.certNumber,
    issuer: cert.issuer,
    facilityName: supplier?.name ?? cert.extracted.facilityName,
    validFrom: cert.validFrom,
    validUntil: cert.validUntil,
    scopeSummary: cert.extracted.scopeSummary,
  });

  if (!blob) {
    return NextResponse.json(
      { error: "Certificate file bytes not found in storage" },
      { status: 404 }
    );
  }

  const downloadParam = searchParams.get("download")?.trim().toLowerCase();
  const isDownload = downloadParam === "1" || downloadParam === "true";
  const safeName = sanitizeStorageFileName(cert.fileName);

  return new NextResponse(Buffer.from(blob.bytes), {
    status: 200,
    headers: {
      "Content-Type": blob.mimeType,
      "Content-Disposition": `${isDownload ? "attachment" : "inline"}; filename="${safeName}"`,
      "X-Content-Type-Options": "nosniff",
      "X-Content-SHA256": cert.sha256,
      "Cache-Control": "private, max-age=300",
    },
  });
}
