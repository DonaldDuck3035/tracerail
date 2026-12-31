import { NextResponse, type NextRequest } from "next/server";
import { readDb } from "@/lib/db";
import { sanitizeText } from "@/lib/security";
import { signCertificateFileUrl } from "@/lib/storage";
import { computeCertStatus, getAppUrl } from "@/lib/utils";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const cleanId = sanitizeText(id, 64);
  if (!cleanId) {
    return NextResponse.json({ error: "Invalid passport ID" }, { status: 400 });
  }

  const db = await readDb();
  const passport = db.passports.find((p) => p.id === cleanId);
  if (!passport) {
    return NextResponse.json(
      { error: "Digital Product Passport not found" },
      { status: 404 }
    );
  }

  const org = db.organizations.find((o) => o.id === passport.orgId && !o.deletedAt);
  if (!org) {
    return NextResponse.json(
      { error: "Digital Product Passport not found" },
      { status: 404 }
    );
  }

  const supplierMap = new Map(
    db.suppliers
      .filter((s) => s.orgId === passport.orgId)
      .map((s) => [s.id, s])
  );

  const certificates = db.certificates
    .filter(
      (c) =>
        c.orgId === passport.orgId &&
        !c.deletedAt &&
        passport.certificateIds.includes(c.id)
    )
    .map((c) => ({
      id: c.id,
      standard: c.standard,
      certNumber: c.certNumber,
      issuer: c.issuer,
      validFrom: c.validFrom,
      validUntil: c.validUntil,
      status: computeCertStatus(c.validUntil, c.status),
      sha256: c.sha256,
      fileName: c.fileName,
      fileSizeBytes: c.fileSizeBytes,
      fileUrl: signCertificateFileUrl({
        certId: c.id,
        scope: `passport:${passport.id}`,
      }),
      extracted: {
        scopeSummary: c.extracted.scopeSummary,
      },
      facilityName: supplierMap.get(c.supplierId)?.name ?? c.extracted.facilityName,
    }));

  const appUrl = getAppUrl();
  const passportUrl = `${appUrl}/passport/${passport.id}`;

  const jsonLd = {
    "@context": [
      "https://www.w3.org/2018/credentials/v1",
      "https://espr.ec.europa.eu/dpp/2027/v1",
    ],
    id: passportUrl,
    type: ["VerifiableCredential", "DigitalProductPassport"],
    schemaVersion: passport.esprSchemaVersion,
    issuer: {
      id: `urn:bgmea:${passport.bgmeaId}`,
      name: passport.manufacturerName,
      location: passport.manufacturerCity,
      country: passport.originCountry,
    },
    issuanceDate: passport.mintedAt,
    credentialSubject: {
      passportId: passport.id,
      styleCode: passport.styleCode,
      productName: passport.productName,
      buyerName: passport.buyerName,
      buyerPurchaseOrder: passport.buyerPo,
      destinationPort: passport.destinationPort,
      batchQuantity: passport.quantity,
      materialComposition: passport.composition,
      recycledContentPercent: passport.recycledContentPercent,
      environmentalFootprint: {
        waterLitersPerUnit: passport.waterLitersPerUnit,
        energyKwhPerUnit: passport.energyKwhPerUnit,
        estimatedCo2eKgPerUnit: passport.estimatedCo2eKgPerUnit,
      },
      chainOfCustody: passport.chainOfCustody,
      verifiedCertificates: certificates.map((cert) => ({
        standard: cert.standard,
        certificateNumber: cert.certNumber,
        issuer: cert.issuer,
        validUntil: cert.validUntil,
        status: cert.status,
        sha256: cert.sha256,
      })),
    },
    proof: {
      type: "Sha256IntegrityProof",
      created: passport.mintedAt,
      proofPurpose: "assertionMethod",
      verificationMethod: `${passportUrl}#proof`,
      digest: passport.proofHash,
    },
  };

  return NextResponse.json({
    passport,
    certificates,
    jsonLd,
  });
}
