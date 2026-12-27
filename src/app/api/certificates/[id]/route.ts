import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appendAuditLog, readDb, writeDb } from "@/lib/db";
import { getClientIp, sanitizeText, verifySameOrigin } from "@/lib/security";
import { computeCertStatus } from "@/lib/utils";
import { recomputeSupplierAndStyleStatuses } from "../_compliance";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const auth = await requireAuth(req, ["owner", "admin"]);
  if ("error" in auth) return auth.error;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const db = readDb();
  const cert = db.certificates.find(
    (c) => c.id === id && c.orgId === auth.session.orgId && !c.deletedAt
  );
  if (!cert) {
    return NextResponse.json({ error: "Certificate not found" }, { status: 404 });
  }

  if (typeof body.validUntil === "string") {
    const cleanDate = sanitizeText(body.validUntil, 32);
    if (cleanDate) cert.validUntil = cleanDate;
  }

  const action = sanitizeText(body.action, 20);
  const statusInput = sanitizeText(body.status, 24);

  if (action === "approve" || statusInput === "verified") {
    cert.status = computeCertStatus(cert.validUntil);
    cert.reviewedBy = auth.session.name;
  } else if (action === "reject" || statusInput === "rejected") {
    cert.status = "rejected";
    cert.reviewedBy = auth.session.name;
  } else if (statusInput === "pending_review") {
    cert.status = "pending_review";
  } else if (!body.notes && !body.validUntil) {
    return NextResponse.json(
      { error: "Provide action ('approve' | 'reject'), status, notes, or validUntil" },
      { status: 400 }
    );
  }

  if (typeof body.notes === "string") {
    cert.notes = sanitizeText(body.notes, 400);
  }

  cert.updatedAt = new Date().toISOString();
  recomputeSupplierAndStyleStatuses(db, auth.session.orgId, cert.supplierId);

  appendAuditLog(db, {
    orgId: auth.session.orgId,
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    action: cert.status === "rejected" ? "certificate.rejected" : "certificate.reviewed",
    targetType: "certificate",
    targetId: cert.id,
    summary: `Set ${cert.standard} (${cert.certNumber}) status to ${cert.status}`,
    ip: getClientIp(req),
  });
  writeDb(db);

  return NextResponse.json({ certificate: cert });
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

  const db = readDb();
  const cert = db.certificates.find(
    (c) => c.id === id && c.orgId === auth.session.orgId && !c.deletedAt
  );
  if (!cert) {
    return NextResponse.json({ error: "Certificate not found" }, { status: 404 });
  }

  cert.deletedAt = new Date().toISOString();
  cert.updatedAt = cert.deletedAt;
  recomputeSupplierAndStyleStatuses(db, auth.session.orgId, cert.supplierId);

  appendAuditLog(db, {
    orgId: auth.session.orgId,
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    action: "certificate.deleted",
    targetType: "certificate",
    targetId: cert.id,
    summary: `Soft-deleted ${cert.standard} certificate ${cert.certNumber}`,
    ip: getClientIp(req),
  });
  writeDb(db);

  return NextResponse.json({ ok: true, id: cert.id });
}
