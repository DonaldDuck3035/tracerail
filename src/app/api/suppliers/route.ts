import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appendAuditLog, makeId, withDbTransaction, withOrgScope } from "@/lib/db";
import { getClientIp, sanitizeText, verifySameOrigin } from "@/lib/security";
import type { Supplier, SupplierTier } from "@/lib/types";
import { buildWhatsAppChaseUrl, getAppUrl } from "@/lib/utils";

const VALID_TIERS = new Set<SupplierTier>([
  "tier_2_dyeing",
  "tier_2_washing",
  "tier_2_accessories",
  "tier_3_spinning",
]);

function enrichSupplier(supplier: Supplier, certificatesCount: number) {
  const uploadUrl = `${getAppUrl()}/upload/${supplier.uploadToken}`;
  return {
    ...supplier,
    uploadUrl,
    whatsappUrlBn: buildWhatsAppChaseUrl({
      phone: supplier.whatsappNumber,
      supplierName: supplier.banglaName || supplier.name,
      uploadUrl,
      lang: "bn",
    }),
    whatsappUrlEn: buildWhatsAppChaseUrl({
      phone: supplier.whatsappNumber,
      supplierName: supplier.name,
      uploadUrl,
      lang: "en",
    }),
    certificatesCount,
  };
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const scope = await withOrgScope(auth.session.orgId);
  const suppliers = scope.suppliers.map((sup) => {
    const count = scope.certificates.filter((c) => c.supplierId === sup.id).length;
    return enrichSupplier(sup, count);
  });

  return NextResponse.json({ suppliers });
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

  const name = sanitizeText(body.name, 120);
  const banglaName = sanitizeText(body.banglaName, 120) || name;
  const city = sanitizeText(body.city, 80) || "Gazipur";
  const contactName = sanitizeText(body.contactName, 100) || "Compliance Manager";
  const whatsappNumber = sanitizeText(body.whatsappNumber, 32).replace(/[^\d+]/g, "");
  const tierRaw = sanitizeText(body.tier, 40) as SupplierTier;
  const tier: SupplierTier = VALID_TIERS.has(tierRaw) ? tierRaw : "tier_2_dyeing";

  if (!name || name.length < 2) {
    return NextResponse.json({ error: "Supplier name is required" }, { status: 400 });
  }
  if (!whatsappNumber || whatsappNumber.replace(/[^\d]/g, "").length < 8) {
    return NextResponse.json(
      { error: "Valid WhatsApp phone number is required" },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const outcome = await withDbTransaction((db) => {
    const org = db.organizations.find(
      (o) => o.id === auth.session.orgId && !o.deletedAt
    );
    if (!org) {
      return { kind: "no_org" as const };
    }

    const activeCount = db.suppliers.filter(
      (s) => s.orgId === org.id && !s.deletedAt
    ).length;
    if (activeCount >= org.quotas.supplierLimit) {
      return { kind: "limit" as const, limit: org.quotas.supplierLimit };
    }

    const slugPart = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 18);
    const uploadToken = `${slugPart || "mill"}-${crypto.randomBytes(4).toString("hex")}`;

    const supplier: Supplier = {
      id: makeId("sup"),
      orgId: org.id,
      name,
      banglaName,
      tier,
      city,
      contactName,
      whatsappNumber,
      uploadToken,
      status: "invited",
      createdAt: new Date().toISOString(),
    };

    db.suppliers.unshift(supplier);
    appendAuditLog(db, {
      orgId: org.id,
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: "supplier.created",
      targetType: "supplier",
      targetId: supplier.id,
      summary: `Added supplier ${supplier.name} (${supplier.tier}) with zero-login upload token`,
      ip,
    });

    return { kind: "ok" as const, supplier };
  });

  if (outcome.kind === "no_org") {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }
  if (outcome.kind === "limit") {
    return NextResponse.json(
      {
        error: `Supplier limit reached (${outcome.limit}). Upgrade your plan to onboard more mills.`,
      },
      { status: 429 }
    );
  }

  return NextResponse.json(
    { supplier: enrichSupplier(outcome.supplier, 0) },
    { status: 201 }
  );
}
