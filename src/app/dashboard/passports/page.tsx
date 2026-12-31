"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  Download,
  Droplets,
  ExternalLink,
  Leaf,
  QrCode,
  Zap,
} from "lucide-react";
import { CfButton, CfLinkButton } from "@/components/cf/primitives";
import {
  CfStatusBadge,
  copyToClipboard,
  EmptyState,
  extractErrorMessage,
  InlineBanner,
  PageHeader,
  QrMatrixSvg,
  SectionPanel,
  SkeletonBlock,
} from "@/components/dashboard/ui";
import { formatDate } from "@/lib/utils";
import type { DigitalPassport } from "@/lib/types";

function unwrapPassports(payload: unknown): DigitalPassport[] {
  if (Array.isArray(payload)) return payload as DigitalPassport[];
  if (payload && typeof payload === "object") {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.passports)) return rec.passports as DigitalPassport[];
    if (Array.isArray(rec.items)) return rec.items as DigitalPassport[];
  }
  return [];
}

function buildJsonLd(passport: DigitalPassport) {
  return {
    "@context": [
      "https://www.w3.org/2018/credentials/v1",
      "https://espr.ec.europa.eu/dpp/2027/context.jsonld",
    ],
    type: ["VerifiableCredential", "EU_DigitalProductPassport"],
    id: `urn:tracerail:dpp:${passport.id}`,
    schemaVersion: passport.esprSchemaVersion,
    issuanceDate: passport.mintedAt,
    issuer: {
      name: passport.manufacturerName,
      city: passport.manufacturerCity,
      country: passport.originCountry,
      bgmeaId: passport.bgmeaId,
    },
    credentialSubject: {
      passportId: passport.id,
      styleCode: passport.styleCode,
      buyerName: passport.buyerName,
      buyerPo: passport.buyerPo,
      productName: passport.productName,
      destinationPort: passport.destinationPort,
      quantity: passport.quantity,
      composition: passport.composition,
      recycledContentPercent: passport.recycledContentPercent,
      environmentalFootprint: {
        waterLitersPerUnit: passport.waterLitersPerUnit,
        energyKwhPerUnit: passport.energyKwhPerUnit,
        estimatedCo2eKgPerUnit: passport.estimatedCo2eKgPerUnit,
      },
      chainOfCustody: passport.chainOfCustody,
      certificateIds: passport.certificateIds,
    },
    proof: {
      type: "Sha256IntegrityDigest2027",
      digest: passport.proofHash,
      mintedBy: passport.mintedBy,
    },
  };
}

export default function PassportsPage() {
  const [passports, setPassports] = useState<DigitalPassport[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ tone: "success" | "error" | "info"; message: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/passports", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, "Failed to load passports."));
      }
      setPassports(unwrapPassports(data));
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not load Digital Product Passports.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  const getPublicUrl = (id: string) => {
    if (typeof window === "undefined") return `/passport/${id}`;
    return `${window.location.origin}/passport/${id}`;
  };

  const handleCopy = async (id: string) => {
    const url = getPublicUrl(id);
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedId(id);
      setBanner({ tone: "success", message: `Copied public passport URL for ${id}.` });
      setTimeout(() => setCopiedId(null), 2200);
    } else {
      setBanner({ tone: "info", message: `Copy manually: ${url}` });
    }
  };

  const handleDownloadJsonLd = (passport: DigitalPassport) => {
    const doc = buildJsonLd(passport);
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/ld+json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${passport.id}.jsonld.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBanner({ tone: "success", message: `Downloaded JSON-LD dossier for ${passport.id}.` });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="EU ESPR 2027 Registry"
        title="Minted Digital Product Passports"
        description="Tamper-evident JSON-LD dossiers and scannable QR verification codes ready for garment hangtags and EU customs portals."
        actions={
          <CfLinkButton href="/dashboard/styles" size="sm">
            Mint from Styles
          </CfLinkButton>
        }
      />

      {banner && (
        <InlineBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <SkeletonBlock className="h-72 w-full" />
          <SkeletonBlock className="h-72 w-full" />
        </div>
      ) : passports.length === 0 ? (
        <EmptyState
          icon={<QrCode className="h-5 w-5" />}
          title="No passports minted yet"
          description="Verify the required supplier certificates on a style order and click Mint EU DPP 2027."
          action={
            <CfLinkButton href="/dashboard/styles" size="sm">
              Go to Styles &amp; POs
            </CfLinkButton>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {passports.map((p) => {
            const publicUrl = getPublicUrl(p.id);
            return (
              <SectionPanel key={p.id} bodyClassName="p-5 sm:p-6">
                <div className="flex flex-col gap-5 sm:flex-row">
                  {/* Inline SVG QR */}
                  <div className="flex flex-col items-center gap-2 shrink-0">
                    <QrMatrixSvg
                      value={publicUrl}
                      size={132}
                      className="border border-[var(--border-100)]"
                    />
                    <span className="font-mono text-[10px] tracking-[0.06em] text-[var(--fg-300)] tabular-nums">
                      {p.id}
                    </span>
                  </div>

                  {/* Metadata */}
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <CfStatusBadge
                        tone={p.status === "verified" ? "success" : "danger"}
                        dot
                        className="uppercase"
                      >
                        {p.status}
                      </CfStatusBadge>
                      <CfStatusBadge tone="accent">{p.esprSchemaVersion}</CfStatusBadge>
                    </div>

                    <div>
                      <h2 className="text-lg font-medium tracking-[-0.02em] text-[var(--fg-200)]">
                        {p.productName}
                      </h2>
                      <p className="mt-0.5 text-xs text-[var(--fg-300)]">
                        {p.buyerName} · <span className="font-mono">{p.buyerPo}</span>
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 rounded-sm border border-dashed border-[var(--border-100)] bg-[var(--bg-200)] p-3 text-center">
                      <div>
                        <p className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--fg-300)]">
                          <Droplets className="h-3 w-3 text-[var(--status-blue)]" />
                          Water
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-medium text-[var(--fg-200)] tabular-nums">
                          {p.waterLitersPerUnit}L
                        </p>
                      </div>
                      <div>
                        <p className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--fg-300)]">
                          <Zap className="h-3 w-3 text-[var(--status-amber)]" />
                          Energy
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-medium text-[var(--fg-200)] tabular-nums">
                          {p.energyKwhPerUnit} kWh
                        </p>
                      </div>
                      <div>
                        <p className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--fg-300)]">
                          <Leaf className="h-3 w-3 text-[var(--status-emerald)]" />
                          CO₂e
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-medium text-[var(--fg-200)] tabular-nums">
                          {p.estimatedCo2eKgPerUnit} kg
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1 font-mono text-[11px] text-[var(--fg-300)]">
                      <p>
                        Dest: {p.destinationPort} · Qty:{" "}
                        <span className="tabular-nums">{p.quantity.toLocaleString("en-US")}</span>{" "}
                        pcs · Recycled: {p.recycledContentPercent}%
                      </p>
                      <p className="truncate">Proof: {p.proofHash}</p>
                      <p>
                        Minted {formatDate(p.mintedAt)} by {p.mintedBy}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-dashed border-[var(--border-100)] pt-4">
                  <Link
                    href={`/passport/${p.id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-[34px] items-center gap-2 rounded-full bg-[var(--accent-100)] px-4 text-xs font-medium tracking-[-0.01em] text-[#fffbf5] transition-all duration-150 select-none hover:bg-[var(--accent-200)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-100)] whitespace-nowrap"
                  >
                    Open Public Viewer
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                  <CfButton variant="secondary" size="sm" onClick={() => handleCopy(p.id)}>
                    {copiedId === p.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[var(--status-emerald)]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Link
                      </>
                    )}
                  </CfButton>
                  <a
                    href={`/api/passports/${encodeURIComponent(p.id)}/qr?mode=label&download=1`}
                    download={`${p.id}-espr-qr.svg`}
                    className="inline-flex h-[34px] items-center justify-center gap-2 rounded-full border border-[var(--border-100)] bg-transparent px-4 text-xs font-medium tracking-[-0.01em] text-[var(--fg-100)] backdrop-blur-md transition-all duration-150 select-none hover:border-[var(--accent-100)] hover:bg-[rgba(255,94,31,0.06)] hover:text-[var(--accent-100)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-100)] whitespace-nowrap"
                  >
                    <QrCode className="h-3.5 w-3.5" />
                    Download QR SVG
                  </a>
                  <CfButton
                    variant="secondary"
                    size="sm"
                    onClick={() => handleDownloadJsonLd(p)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    JSON-LD Dossier
                  </CfButton>
                </div>
              </SectionPanel>
            );
          })}
        </div>
      )}
    </div>
  );
}
