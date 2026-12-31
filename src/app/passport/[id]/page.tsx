import React from "react";
import type { Metadata } from "next";
import { SiteFooter, SiteHeader } from "@/components/cf/site-chrome";
import {
  PassportViewerClient,
  type PassportPayload,
} from "@/components/portal/passport-viewer-client";
import { readDb } from "@/lib/db";
import { signCertificateFileUrl } from "@/lib/storage";
import { getAppUrl } from "@/lib/utils";

export const dynamic = "force-dynamic";

async function loadPassportPayload(id: string): Promise<PassportPayload | null> {
  const db = await readDb();
  const passport = db.passports.find(
    (p) => p.id.toLowerCase() === id.toLowerCase()
  );
  if (!passport) return null;

  const org = db.organizations.find((o) => o.id === passport.orgId && !o.deletedAt);
  if (!org) return null;

  const certificates = db.certificates
    .filter(
      (c) =>
        c.orgId === passport.orgId &&
        passport.certificateIds.includes(c.id) &&
        !c.deletedAt
    )
    .map((c) => ({
      ...c,
      fileUrl: signCertificateFileUrl({
        certId: c.id,
        scope: `passport:${passport.id}`,
      }),
    }));

  const baseUrl = getAppUrl();
  const jsonLd: Record<string, unknown> = {
    "@context": [
      "https://www.w3.org/2018/credentials/v1",
      "https://w3id.org/traceability/v1",
      "https://espr.ec.europa.eu/dpp/2027/context",
    ],
    "@type": ["DigitalProductPassport", "VerifiableCredential"],
    id: `${baseUrl}/passport/${passport.id}`,
    schemaVersion: passport.esprSchemaVersion,
    status: passport.status,
    issuanceDate: passport.mintedAt,
    issuer: {
      "@type": "Organization",
      name: passport.manufacturerName,
      identifier: passport.bgmeaId,
      address: {
        addressLocality: passport.manufacturerCity,
        addressCountry: passport.originCountry,
      },
    },
    credentialSubject: {
      productName: passport.productName,
      styleCode: passport.styleCode,
      buyerName: passport.buyerName,
      buyerPo: passport.buyerPo,
      destinationPort: passport.destinationPort,
      quantity: passport.quantity,
      materialComposition: passport.composition,
      recycledContentPercent: passport.recycledContentPercent,
      environmentalFootprint: {
        waterLitersPerUnit: passport.waterLitersPerUnit,
        energyKwhPerUnit: passport.energyKwhPerUnit,
        estimatedCo2eKgPerUnit: passport.estimatedCo2eKgPerUnit,
      },
      chainOfCustody: passport.chainOfCustody,
      evidenceCertificates: certificates.map((c) => ({
        standard: c.standard,
        certNumber: c.certNumber,
        issuer: c.issuer,
        validFrom: c.validFrom,
        validUntil: c.validUntil,
        status: c.status,
        sha256: c.sha256,
      })),
    },
    proof: {
      type: "TraceRailSHA256Digest",
      created: passport.mintedAt,
      proofPurpose: "assertionMethod",
      verificationDigest: passport.proofHash,
    },
  };

  return { passport, certificates, jsonLd };
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const data = await loadPassportPayload(id);
  if (!data) {
    return {
      title: `Passport ${id} Not Found`,
      robots: { index: false, follow: false },
    };
  }
  return {
    title: `${data.passport.id} — ${data.passport.productName}`,
    description: `Verified EU ESPR 2027 Digital Product Passport for ${data.passport.productName} (${data.passport.manufacturerName}, ${data.passport.bgmeaId}). Composition: ${data.passport.composition}.`,
    openGraph: {
      title: `${data.passport.id} · EU Digital Product Passport`,
      description: `${data.passport.productName} — ${data.passport.recycledContentPercent}% recycled, ${data.passport.waterLitersPerUnit}L water/unit, ${data.passport.estimatedCo2eKgPerUnit} kg CO2e/unit.`,
      type: "article",
    },
  };
}

export default async function PassportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const initialData = await loadPassportPayload(id);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-100)] text-[var(--fg-100)]">
      <div className="print:hidden">
        <SiteHeader />
      </div>
      <main className="flex-1">
        <PassportViewerClient passportId={id} initialData={initialData} />
      </main>
      <div className="print:hidden">
        <SiteFooter />
      </div>
    </div>
  );
}
