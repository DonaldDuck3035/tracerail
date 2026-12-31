import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appendAuditLog, withDbTransaction, withOrgScope } from "@/lib/db";
import { getClientIp, sanitizeText, verifySameOrigin } from "@/lib/security";
import type { CertificateStandard, StyleStatus } from "@/lib/types";

const VALID_STANDARDS = new Set<CertificateStandard>([
  "GOTS",
  "GRS",
  "RCS",
  "OEKO-TEX",
  "ZDHC-MRSL",
  "ISO-14001",
  "UTILITY-LOG",
]);

const VALID_STATUSES = new Set<StyleStatus>(["ready", "at_risk", "blocked", "minted"]);

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const scope = await withOrgScope(auth.session.orgId);
  const style = scope.styles.find((s) => s.id === id);
  if (!style) {
    return NextResponse.json({ error: "Style not found" }, { status: 404 });
  }

  const certificates = scope.certificates.filter(
    (c) => c.styleId === style.id || style.supplierIds.includes(c.supplierId)
  );
  const passport = style.passportId
    ? scope.passports.find((p) => p.id === style.passportId) ?? null
    : null;

  return NextResponse.json({ style, certificates, passport });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const auth = await requireAuth(req, ["owner", "admin", "member"]);
  if ("error" in auth) return auth.error;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const ip = getClientIp(req);
  const style = await withDbTransaction((db) => {
    const target = db.styles.find(
      (s) => s.id === id && s.orgId === auth.session.orgId && !s.deletedAt
    );
    if (!target) return null;

    if (typeof body.styleCode === "string") {
      const clean = sanitizeText(body.styleCode, 48).toUpperCase();
      if (clean) target.styleCode = clean;
    }
    if (typeof body.buyerName === "string") {
      const clean = sanitizeText(body.buyerName, 120);
      if (clean) target.buyerName = clean;
    }
    if (typeof body.buyerPo === "string") {
      const clean = sanitizeText(body.buyerPo, 64);
      if (clean) target.buyerPo = clean;
    }
    if (typeof body.productName === "string") {
      const clean = sanitizeText(body.productName, 140);
      if (clean) target.productName = clean;
    }
    if (typeof body.destinationPort === "string") {
      const clean = sanitizeText(body.destinationPort, 80);
      if (clean) target.destinationPort = clean;
    }
    if (typeof body.fabricComposition === "string") {
      const clean = sanitizeText(body.fabricComposition, 160);
      if (clean) target.fabricComposition = clean;
    }
    if (typeof body.shipmentDate === "string") {
      const clean = sanitizeText(body.shipmentDate, 24);
      if (clean) target.shipmentDate = clean;
    }
    if (body.quantity !== undefined) {
      const q = Number(body.quantity);
      if (Number.isFinite(q) && q > 0) target.quantity = Math.round(q);
    }
    if (body.recycledPercent !== undefined) {
      const r = Number(body.recycledPercent);
      if (Number.isFinite(r)) target.recycledPercent = Math.min(100, Math.max(0, Math.round(r)));
    }
    if (Array.isArray(body.requiredStandards)) {
      const filtered = body.requiredStandards.filter(
        (s): s is CertificateStandard =>
          typeof s === "string" && VALID_STANDARDS.has(s as CertificateStandard)
      );
      if (filtered.length > 0) target.requiredStandards = Array.from(new Set(filtered));
    }
    if (Array.isArray(body.supplierIds)) {
      const validIds = new Set(
        db.suppliers
          .filter((s) => s.orgId === auth.session.orgId && !s.deletedAt)
          .map((s) => s.id)
      );
      target.supplierIds = Array.from(
        new Set(
          body.supplierIds.filter(
            (sid): sid is string => typeof sid === "string" && validIds.has(sid)
          )
        )
      );
    }
    if (typeof body.status === "string" && VALID_STATUSES.has(body.status as StyleStatus)) {
      target.status = body.status as StyleStatus;
    }

    target.updatedAt = new Date().toISOString();
    appendAuditLog(db, {
      orgId: auth.session.orgId,
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: "style.updated",
      targetType: "style",
      targetId: target.id,
      summary: `Updated style ${target.styleCode}`,
      ip,
    });
    return target;
  });

  if (!style) {
    return NextResponse.json({ error: "Style not found" }, { status: 404 });
  }

  return NextResponse.json({ style });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const auth = await requireAuth(req, ["owner", "admin"]);
  if ("error" in auth) return auth.error;

  const ip = getClientIp(req);
  const styleId = await withDbTransaction((db) => {
    const style = db.styles.find(
      (s) => s.id === id && s.orgId === auth.session.orgId && !s.deletedAt
    );
    if (!style) return null;

    style.deletedAt = new Date().toISOString();
    style.updatedAt = style.deletedAt;

    appendAuditLog(db, {
      orgId: auth.session.orgId,
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: "style.deleted",
      targetType: "style",
      targetId: style.id,
      summary: `Soft-deleted style ${style.styleCode}`,
      ip,
    });
    return style.id;
  });

  if (!styleId) {
    return NextResponse.json({ error: "Style not found" }, { status: 404 });
  }

  return NextResponse.json({ ok: true, id: styleId });
}
