import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import {
  appendAuditLog,
  pushNotification,
  withDbTransaction,
  withOrgScope,
} from "@/lib/db";
import { getClientIp, sanitizeText, sha256Hex, verifySameOrigin } from "@/lib/security";
import type { DigitalPassport, PassportChainNode } from "@/lib/types";
import { computeCertStatus } from "@/lib/utils";

function mapTier(
  tier: "tier_2_dyeing" | "tier_2_washing" | "tier_2_accessories" | "tier_3_spinning"
): "Tier 3" | "Tier 2" {
  return tier === "tier_3_spinning" ? "Tier 3" : "Tier 2";
}

function mapStage(
  tier: "tier_2_dyeing" | "tier_2_washing" | "tier_2_accessories" | "tier_3_spinning"
): string {
  switch (tier) {
    case "tier_3_spinning":
      return "Yarn Spinning & Blending";
    case "tier_2_dyeing":
      return "Fabric Dyeing & Wet Processing";
    case "tier_2_washing":
      return "Finishing & Wash Plant";
    case "tier_2_accessories":
      return "Trims, Labels & Hardware";
  }
}

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const scope = await withOrgScope(auth.session.orgId);
  const passports = [...scope.passports].sort((a, b) =>
    b.mintedAt.localeCompare(a.mintedAt)
  );

  return NextResponse.json({ passports });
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

  const styleId = sanitizeText(body.styleId, 64);
  if (!styleId) {
    return NextResponse.json({ error: "styleId is required" }, { status: 400 });
  }

  const ip = getClientIp(req);
  const outcome = await withDbTransaction((db) => {
    const org = db.organizations.find(
      (o) => o.id === auth.session.orgId && !o.deletedAt
    );
    if (!org) {
      return { kind: "no_org" as const };
    }

    const style = db.styles.find(
      (s) => s.id === styleId && s.orgId === org.id && !s.deletedAt
    );
    if (!style) {
      return { kind: "no_style" as const };
    }

    const orgSuppliers = db.suppliers.filter(
      (s) => s.orgId === org.id && !s.deletedAt
    );
    const supplierMap = new Map(orgSuppliers.map((s) => [s.id, s]));

    const relevantCerts = db.certificates.filter(
      (c) =>
        c.orgId === org.id &&
        !c.deletedAt &&
        (c.styleId === style.id || style.supplierIds.includes(c.supplierId))
    );

    const missingStandards: string[] = [];
    const expiredStandards: string[] = [];
    const linkedCerts = relevantCerts.filter((c) => {
      const st = computeCertStatus(c.validUntil, c.status);
      return st === "verified" || st === "expiring";
    });

    for (const std of style.requiredStandards) {
      const matches = relevantCerts.filter((c) => c.standard === std);
      const hasValid = matches.some((c) => {
        const st = computeCertStatus(c.validUntil, c.status);
        return st === "verified" || st === "expiring";
      });
      if (hasValid) continue;

      const hasExpired = matches.some(
        (c) => computeCertStatus(c.validUntil, c.status) === "expired"
      );
      if (hasExpired) {
        expiredStandards.push(std);
      } else {
        missingStandards.push(std);
      }
    }

    if (missingStandards.length > 0 || expiredStandards.length > 0) {
      return {
        kind: "blocked" as const,
        missingStandards,
        expiredStandards,
      };
    }

    const chainOfCustody: PassportChainNode[] = [];
    const sortedSupplierIds = [...style.supplierIds].sort((a, b) => {
      const tierA = supplierMap.get(a)?.tier === "tier_3_spinning" ? 0 : 1;
      const tierB = supplierMap.get(b)?.tier === "tier_3_spinning" ? 0 : 1;
      return tierA - tierB;
    });

    for (const supId of sortedSupplierIds) {
      const supplier = supplierMap.get(supId);
      if (!supplier) continue;
      const supCert = linkedCerts.find((c) => c.supplierId === supplier.id);
      chainOfCustody.push({
        stage: mapStage(supplier.tier),
        tier: mapTier(supplier.tier),
        facilityName: supplier.name,
        location: supplier.city,
        standard: supCert?.standard,
        certNumber: supCert?.certNumber,
        status: supCert ? "verified" : "pending",
      });
    }

    chainOfCustody.push({
      stage: "Cut, Make & Trim (CMT)",
      tier: "Tier 1",
      facilityName: org.name,
      location: `${org.city}, ${org.country}`,
      status: "verified",
    });

    chainOfCustody.push({
      stage: "Ocean Export Clearance",
      tier: "Export",
      facilityName: `Chattogram Port -> ${style.destinationPort}`,
      location: "CTG / EU",
      status: "verified",
    });

    const mintedAt = new Date().toISOString();
    const certIds = Array.from(new Set(linkedCerts.map((c) => c.id)));
    const certDigests = linkedCerts.map((c) => c.sha256).sort().join("|");

    const cleanCode =
      style.styleCode.replace(/[^A-Z0-9-]/gi, "").toUpperCase().slice(0, 12) || "STYLE";
    const basePassportId = `TR-${new Date().getFullYear()}-${cleanCode}`;
    const passportId =
      style.passportId && db.passports.some((p) => p.id === style.passportId)
        ? style.passportId
        : db.passports.some((p) => p.id === basePassportId)
          ? `${basePassportId}-${sha256Hex(`${style.id}:${mintedAt}`).slice(0, 4).toUpperCase()}`
          : basePassportId;

    // Prefer unit-weighted telemetry from linked verified/expiring UTILITY-LOG certificates
    const utilityCerts = linkedCerts.filter(
      (c) =>
        c.standard === "UTILITY-LOG" &&
        c.utilityMetrics &&
        (c.utilityMetrics.waterLitersPerUnit > 0 || c.utilityMetrics.energyKwhPerUnit > 0)
    );

    let waterLitersPerUnit: number;
    let energyKwhPerUnit: number;
    let estimatedCo2eKgPerUnit: number;

    if (utilityCerts.length > 0) {
      let totalUnits = 0;
      let totalWater = 0;
      let totalEnergy = 0;
      let totalCo2e = 0;
      for (const cert of utilityCerts) {
        const metrics = cert.utilityMetrics!;
        const weight = metrics.unitsProduced > 0 ? metrics.unitsProduced : 1;
        totalUnits += weight;
        totalWater +=
          metrics.totalWaterLiters > 0
            ? metrics.totalWaterLiters
            : metrics.waterLitersPerUnit * weight;
        totalEnergy +=
          metrics.totalEnergyKwh > 0
            ? metrics.totalEnergyKwh
            : metrics.energyKwhPerUnit * weight;
        totalCo2e += metrics.estimatedCo2eKgPerUnit * weight;
      }
      waterLitersPerUnit = Number((totalWater / totalUnits).toFixed(1));
      energyKwhPerUnit = Number((totalEnergy / totalUnits).toFixed(2));
      estimatedCo2eKgPerUnit = Number((totalCo2e / totalUnits).toFixed(2));
    } else {
      const recycledFactor = style.recycledPercent / 100;
      waterLitersPerUnit = Number((16.5 - recycledFactor * 6.2).toFixed(1));
      energyKwhPerUnit = Number((2.6 - recycledFactor * 0.7).toFixed(2));
      estimatedCo2eKgPerUnit = Number((3.4 - recycledFactor * 1.1).toFixed(2));
    }

    const proofPayload = JSON.stringify({
      passportId,
      orgId: org.id,
      bgmeaId: org.bgmeaId,
      styleCode: style.styleCode,
      buyerPo: style.buyerPo,
      composition: style.fabricComposition,
      recycledPercent: style.recycledPercent,
      waterLitersPerUnit,
      energyKwhPerUnit,
      estimatedCo2eKgPerUnit,
      certDigests,
      mintedAt,
    });
    const proofHash = `sha256:${sha256Hex(proofPayload)}`;

    const passport: DigitalPassport = {
      id: passportId,
      orgId: org.id,
      styleId: style.id,
      styleCode: style.styleCode,
      buyerName: style.buyerName,
      buyerPo: style.buyerPo,
      productName: style.productName,
      manufacturerName: org.name,
      manufacturerCity: `${org.city}, ${org.country}`,
      bgmeaId: org.bgmeaId,
      originCountry: "BD",
      destinationPort: style.destinationPort,
      quantity: style.quantity,
      composition: style.fabricComposition,
      recycledContentPercent: style.recycledPercent,
      waterLitersPerUnit,
      energyKwhPerUnit,
      estimatedCo2eKgPerUnit,
      esprSchemaVersion: "EU-ESPR-DPP-2027.1",
      status: "verified",
      proofHash,
      chainOfCustody,
      certificateIds: certIds,
      mintedAt,
      mintedBy: auth.session.name,
    };

    const existingIdx = db.passports.findIndex((p) => p.id === passport.id);
    if (existingIdx >= 0) {
      db.passports[existingIdx] = passport;
    } else {
      db.passports.unshift(passport);
    }

    style.status = "minted";
    style.passportId = passport.id;
    style.updatedAt = mintedAt;

    pushNotification(db, {
      orgId: org.id,
      channel: "in_app",
      severity: "success",
      title: `Passport ${passport.id} minted`,
      body: `Verified EU ESPR 2027 DPP ready for ${style.buyerName} (${style.quantity.toLocaleString("en-US")} units).`,
      href: `/passport/${passport.id}`,
    });

    appendAuditLog(db, {
      orgId: org.id,
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: "passport.minted",
      targetType: "passport",
      targetId: passport.id,
      summary: `Minted EU ESPR 2027 passport for ${style.styleCode} (${certIds.length} verified certificates${utilityCerts.length > 0 ? ", telemetry-weighted" : ""})`,
      ip,
    });

    return { kind: "ok" as const, passport };
  });

  if (outcome.kind === "no_org") {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }
  if (outcome.kind === "no_style") {
    return NextResponse.json({ error: "Style not found" }, { status: 404 });
  }
  if (outcome.kind === "blocked") {
    const parts: string[] = [];
    if (outcome.expiredStandards.length > 0) {
      parts.push(`expired (${outcome.expiredStandards.join(", ")})`);
    }
    if (outcome.missingStandards.length > 0) {
      parts.push(`missing (${outcome.missingStandards.join(", ")})`);
    }
    return NextResponse.json(
      {
        error: `Cannot mint EU DPP while required certificates are ${parts.join(" and ")}.`,
        missingStandards: outcome.missingStandards,
        expiredStandards: outcome.expiredStandards,
      },
      { status: 400 }
    );
  }

  return NextResponse.json({ passport: outcome.passport }, { status: 201 });
}
