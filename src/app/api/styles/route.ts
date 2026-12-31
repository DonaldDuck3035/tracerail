import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appendAuditLog, makeId, withDbTransaction, withOrgScope } from "@/lib/db";
import { getClientIp, sanitizeText, verifySameOrigin } from "@/lib/security";
import type { CertificateStandard, StyleOrder, StyleStatus } from "@/lib/types";
import { computeCertStatus } from "@/lib/utils";

const VALID_STANDARDS = new Set<CertificateStandard>([
  "GOTS",
  "GRS",
  "RCS",
  "OEKO-TEX",
  "ZDHC-MRSL",
  "ISO-14001",
  "UTILITY-LOG",
]);

function normalizeStandards(value: unknown): CertificateStandard[] {
  if (!Array.isArray(value)) return ["GOTS", "OEKO-TEX"];
  const filtered = value.filter(
    (s): s is CertificateStandard =>
      typeof s === "string" && VALID_STANDARDS.has(s as CertificateStandard)
  );
  return filtered.length > 0 ? Array.from(new Set(filtered)) : ["GOTS", "OEKO-TEX"];
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const scope = await withOrgScope(auth.session.orgId);
  const styles = [...scope.styles]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((style) => {
      const relevantCerts = scope.certificates.filter(
        (c) => c.styleId === style.id || style.supplierIds.includes(c.supplierId)
      );
      const metStandards = style.requiredStandards.filter((std) =>
        relevantCerts.some((c) => {
          if (c.standard !== std) return false;
          const st = computeCertStatus(c.validUntil, c.status);
          return st === "verified" || st === "expiring";
        })
      );
      const readinessPercent = style.requiredStandards.length
        ? Math.round((metStandards.length / style.requiredStandards.length) * 100)
        : 100;
      return {
        ...style,
        readinessPercent,
        certificateCount: relevantCerts.length,
      };
    });

  return NextResponse.json({ styles });
}

export async function POST(req: NextRequest) {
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

  const styleCode = sanitizeText(body.styleCode, 48).toUpperCase();
  const buyerName = sanitizeText(body.buyerName, 120);
  const buyerPo = sanitizeText(body.buyerPo, 64);
  const productName = sanitizeText(body.productName, 140);
  const destinationPort = sanitizeText(body.destinationPort, 80) || "Rotterdam (NL)";
  const fabricComposition =
    sanitizeText(body.fabricComposition, 160) || "100% Organic Cotton";
  const shipmentDate =
    sanitizeText(body.shipmentDate, 24) ||
    new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10);

  const quantityRaw = Number(body.quantity);
  const quantity = Number.isFinite(quantityRaw) && quantityRaw > 0 ? Math.round(quantityRaw) : 10000;
  const recycledRaw = Number(body.recycledPercent);
  const recycledPercent = Number.isFinite(recycledRaw)
    ? Math.min(100, Math.max(0, Math.round(recycledRaw)))
    : 0;

  if (!styleCode || !buyerName || !productName) {
    return NextResponse.json(
      { error: "styleCode, buyerName, and productName are required" },
      { status: 400 }
    );
  }

  const requiredStandards = normalizeStandards(body.requiredStandards);
  const ip = getClientIp(req);

  const style = await withDbTransaction((db) => {
    const orgSuppliers = db.suppliers.filter(
      (s) => s.orgId === auth.session.orgId && !s.deletedAt
    );
    const validSupplierIds = new Set(orgSuppliers.map((s) => s.id));
    const supplierIds = Array.isArray(body.supplierIds)
      ? Array.from(
          new Set(
            body.supplierIds.filter(
              (id): id is string => typeof id === "string" && validSupplierIds.has(id)
            )
          )
        )
      : [];

    const relevantCerts = db.certificates.filter(
      (c) =>
        c.orgId === auth.session.orgId &&
        !c.deletedAt &&
        supplierIds.includes(c.supplierId)
    );
    const hasExpired = requiredStandards.some((std) =>
      relevantCerts.some(
        (c) => c.standard === std && computeCertStatus(c.validUntil, c.status) === "expired"
      )
    );
    const allMet = requiredStandards.every((std) =>
      relevantCerts.some((c) => {
        if (c.standard !== std) return false;
        const st = computeCertStatus(c.validUntil, c.status);
        return st === "verified" || st === "expiring";
      })
    );
    const status: StyleStatus = hasExpired ? "blocked" : allMet ? "ready" : "at_risk";

    const now = new Date().toISOString();
    const nextStyle: StyleOrder = {
      id: makeId("sty"),
      orgId: auth.session.orgId,
      styleCode,
      buyerName,
      buyerPo: buyerPo || `PO-${styleCode}-${new Date().getFullYear()}`,
      productName,
      destinationPort,
      quantity,
      shipmentDate,
      fabricComposition,
      recycledPercent,
      supplierIds,
      requiredStandards,
      status,
      createdAt: now,
      updatedAt: now,
    };

    db.styles.unshift(nextStyle);
    appendAuditLog(db, {
      orgId: auth.session.orgId,
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: "style.created",
      targetType: "style",
      targetId: nextStyle.id,
      summary: `Created style ${nextStyle.styleCode} for ${nextStyle.buyerName} (${nextStyle.quantity.toLocaleString("en-US")} units)`,
      ip,
    });
    return nextStyle;
  });

  return NextResponse.json({ style }, { status: 201 });
}
