"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudLightning,
  Copy,
  Download,
  Droplets,
  FileCheck2,
  Leaf,
  Loader2,
  MapPin,
  Printer,
  ShieldCheck,
  Ship,
  Zap,
} from "lucide-react";
import {
  CfButton,
  CfLinkButton,
  GuideRail,
  HalftoneBand,
  StatusPill,
} from "@/components/cf/primitives";
import { QrMatrixSvg } from "@/components/portal/qr-svg";
import type { CertificateDoc, DigitalPassport } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

export interface PassportPayload {
  passport: DigitalPassport;
  certificates: CertificateDoc[];
  jsonLd: Record<string, unknown>;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function statusTone(status: CertificateDoc["status"]) {
  switch (status) {
    case "verified":
      return "success" as const;
    case "expiring":
    case "pending_review":
      return "warning" as const;
    case "expired":
    case "rejected":
      return "danger" as const;
  }
}

export function PassportViewerClient({
  passportId,
  initialData,
}: {
  passportId: string;
  initialData: PassportPayload | null;
}) {
  const [data, setData] = useState<PassportPayload | null>(initialData);
  const [loading, setLoading] = useState(!initialData);
  const [notFoundError, setNotFoundError] = useState(false);

  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [copiedCertId, setCopiedCertId] = useState<string | null>(null);

  useEffect(() => {
    if (initialData) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setNotFoundError(false);
      try {
        const res = await fetch(`/api/passports/${encodeURIComponent(passportId)}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (!cancelled) setNotFoundError(true);
          return;
        }
        const json = (await res.json()) as Partial<PassportPayload> & {
          linkedCertificates?: CertificateDoc[];
        };
        if (!json.passport) {
          if (!cancelled) setNotFoundError(true);
          return;
        }
        if (!cancelled) {
          setData({
            passport: json.passport,
            certificates: json.certificates ?? json.linkedCertificates ?? [],
            jsonLd: json.jsonLd ?? {},
          });
        }
      } catch {
        if (!cancelled) setNotFoundError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [passportId, initialData]);

  const jsonLdString = useMemo(() => {
    if (!data) return "";
    return JSON.stringify(data.jsonLd, null, 2);
  }, [data]);

  const handleCopyLink = async () => {
    try {
      const url = typeof window !== "undefined" ? window.location.href : `/passport/${passportId}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyHash = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleCopyCertHash = async (certId: string, hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedCertId(certId);
      setTimeout(() => setCopiedCertId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(jsonLdString);
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDownloadJson = () => {
    if (!data) return;
    const blob = new Blob([jsonLdString], { type: "application/ld+json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${data.passport.id}-espr-dpp.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="py-12">
        <GuideRail topSeam bottomSeam innerClassName="px-6 py-24 text-center">
          <Loader2 className="mx-auto h-6 w-6 animate-spin text-[var(--accent-100)]" />
          <p className="mt-3 font-mono text-xs text-[var(--fg-300)]">
            Loading passport {passportId}...
          </p>
        </GuideRail>
      </div>
    );
  }

  if (notFoundError || !data) {
    return (
      <div className="py-10">
        <GuideRail topSeam bottomSeam innerClassName="px-6 py-20 text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-sm border border-red-500/35 bg-red-500/10 text-red-500">
            <AlertCircle className="h-5 w-5" />
          </div>
          <h1 className="mt-5 text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-[var(--fg-200)]">
            Passport {passportId} not found
          </h1>
          <p className="mx-auto mt-3 max-w-[480px] text-sm text-[var(--fg-300)]">
            No verified EU ESPR 2027 Digital Product Passport matches this identifier. Try one of
            the live demo passports below.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <CfLinkButton href="/passport/TR-2027-DNM-884" variant="primary" size="md">
              TR-2027-DNM-884
              <ArrowRight className="h-4 w-4" />
            </CfLinkButton>
            <CfLinkButton href="/passport/TR-2027-TEE-410" variant="secondary" size="md">
              TR-2027-TEE-410
            </CfLinkButton>
          </div>
        </GuideRail>
      </div>
    );
  }

  const { passport, certificates } = data;
  const verifyValue =
    typeof data.jsonLd?.id === "string" && /^https?:\/\//i.test(data.jsonLd.id)
      ? data.jsonLd.id
      : `https://tracerail.vercel.app/passport/${passport.id}`;
  const isVerified = passport.status === "verified";

  return (
    <div className="py-6 sm:py-10">
      {/* HERO BAND */}
      <GuideRail topSeam innerClassName="px-5 py-8 sm:px-10 sm:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-[var(--border-100)] pb-5 print:hidden">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--fg-300)] hover:text-[var(--fg-100)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            TraceRail Overview
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <CfButton type="button" variant="secondary" size="sm" onClick={handleCopyLink}>
              <Copy className="h-3.5 w-3.5" />
              {copiedLink ? "Link copied" : "Copy link"}
            </CfButton>
            <CfButton type="button" variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" />
              Print dossier
            </CfButton>
            <CfButton
              type="button"
              variant="primary"
              size="sm"
              onClick={() => setDrawerOpen(true)}
            >
              JSON-LD Proof
            </CfButton>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_240px] lg:items-start">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <StatusPill tone={isVerified ? "success" : "danger"}>
                {isVerified ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5" />
                )}
                {isVerified ? "EU ESPR 2027 Verified" : "Passport Revoked"}
              </StatusPill>
              <span className="rounded-full border border-[var(--border-100)] bg-[var(--bg-200)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--fg-300)]">
                {passport.esprSchemaVersion}
              </span>
              <span className="font-mono text-[11px] text-[var(--accent-100)]">
                {passport.id}
              </span>
            </div>

            <h1 className="mt-4 text-[32px] sm:text-[46px] lg:text-[52px] font-medium leading-[1.02] tracking-[-0.028em] text-[var(--fg-200)]">
              {passport.productName}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[var(--fg-300)]">
              Manufactured by{" "}
              <span className="font-medium text-[var(--fg-100)]">{passport.manufacturerName}</span>{" "}
              · {passport.manufacturerCity} · Exported for{" "}
              <span className="font-medium text-[var(--fg-100)]">{passport.buyerName}</span>
            </p>

            {/* Key Passport Metadata Matrix */}
            <div className="mt-7 grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-[var(--border-100)] bg-[var(--border-100)] sm:grid-cols-3 lg:grid-cols-4">
              <div className="bg-[var(--bg-200)] p-3.5">
                <div className="text-xs font-medium text-[var(--fg-300)]">
                  Buyer PO
                </div>
                <div className="mt-1 font-mono text-xs sm:text-sm font-medium text-[var(--fg-200)] break-all">
                  {passport.buyerPo}
                </div>
              </div>
              <div className="bg-[var(--bg-200)] p-3.5">
                <div className="text-xs font-medium text-[var(--fg-300)]">
                  Style Code
                </div>
                <div className="mt-1 font-mono text-xs sm:text-sm font-medium text-[var(--fg-200)]">
                  {passport.styleCode}
                </div>
              </div>
              <div className="bg-[var(--bg-200)] p-3.5">
                <div className="text-xs font-medium text-[var(--fg-300)]">
                  BGMEA ID
                </div>
                <div className="mt-1 font-mono text-xs sm:text-sm font-medium text-[var(--fg-200)]">
                  {passport.bgmeaId}
                </div>
              </div>
              <div className="bg-[var(--bg-200)] p-3.5">
                <div className="text-xs font-medium text-[var(--fg-300)]">
                  Destination Port
                </div>
                <div className="mt-1 inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[var(--fg-200)]">
                  <Ship className="h-3.5 w-3.5 text-[var(--accent-100)] shrink-0" />
                  <span>{passport.destinationPort}</span>
                </div>
              </div>
              <div className="bg-[var(--bg-200)] p-3.5 col-span-2">
                <div className="text-xs font-medium text-[var(--fg-300)]">
                  Material Composition
                </div>
                <div className="mt-1 text-xs sm:text-sm font-medium text-[var(--fg-200)]">
                  {passport.composition}
                </div>
              </div>
              <div className="bg-[var(--bg-200)] p-3.5">
                <div className="text-xs font-medium text-[var(--fg-300)]">
                  Recycled Content
                </div>
                <div className="mt-1 font-mono text-sm font-medium text-emerald-500 tabular-nums">
                  {passport.recycledContentPercent}%
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-300)]">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${Math.min(100, Math.max(0, passport.recycledContentPercent))}%` }}
                  />
                </div>
              </div>
              <div className="bg-[var(--bg-200)] p-3.5">
                <div className="text-xs font-medium text-[var(--fg-300)]">
                  Lot Quantity
                </div>
                <div className="mt-1 font-mono text-sm font-medium text-[var(--fg-200)] tabular-nums">
                  {passport.quantity.toLocaleString("en-US")} pcs
                </div>
              </div>
            </div>
          </div>

          {/* Crisp inline SVG QR Verification Card */}
          <div className="rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] p-4 text-center">
            <div className="mx-auto inline-block rounded-[4px] border border-[var(--border-200)] bg-[#fffbf5] p-2.5">
              <QrMatrixSvg
                value={verifyValue}
                size={168}
                label={`EU DPP QR code for ${passport.id}`}
              />
            </div>
            <div className="mt-3 font-mono text-[11px] font-medium text-[var(--fg-200)]">
              {passport.id}
            </div>
            <div className="mt-1 text-xs font-medium text-[var(--fg-300)]">
              Scan-ready GS1 / ESPR Link
            </div>
            <div className="mt-2.5 border-t border-dashed border-[var(--border-100)] pt-2.5 font-mono text-[10px] text-[var(--fg-300)]">
              Minted {formatDate(passport.mintedAt)}
              <br />
              by {passport.mintedBy}
            </div>
            <a
              href={`/api/passports/${encodeURIComponent(passport.id)}/qr?mode=label&download=1`}
              download={`${passport.id}-espr-qr.svg`}
              className="mt-3 inline-flex h-[34px] w-full items-center justify-center gap-2 rounded-full border border-[var(--border-100)] bg-transparent px-4 text-xs font-medium tracking-[-0.01em] text-[var(--fg-100)] backdrop-blur-md transition-all duration-150 select-none hover:border-[var(--accent-100)] hover:bg-[rgba(255,94,31,0.06)] hover:text-[var(--accent-100)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-100)] whitespace-nowrap print:hidden"
            >
              <Download className="h-3.5 w-3.5" />
              Download QR SVG
            </a>
          </div>
        </div>
      </GuideRail>

      {/* 3-COLUMN ENVIRONMENTAL TELEMETRY STRIP */}
      <GuideRail topSeam innerClassName="">
        <div className="grid grid-cols-1 divide-y divide-[var(--border-100)] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div className="text-xs font-medium text-[var(--fg-300)]">Water Footprint</div>
              <Droplets className="h-4 w-4 text-blue-500" />
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="font-mono text-[38px] sm:text-[44px] font-medium leading-none tracking-[-0.03em] text-[var(--fg-200)] tabular-nums">
                {passport.waterLitersPerUnit.toFixed(1)}
              </span>
              <span className="font-mono text-xs text-[var(--fg-300)]">L / unit</span>
            </div>
            <p className="mt-2 text-xs text-[var(--fg-300)]">
              Measured across Tier-2 rope dyeing, washing &amp; ETP recycling logs.
            </p>
          </div>

          <div className="p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div className="text-xs font-medium text-[var(--fg-300)]">Energy Intensity</div>
              <Zap className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="font-mono text-[38px] sm:text-[44px] font-medium leading-none tracking-[-0.03em] text-[var(--fg-200)] tabular-nums">
                {passport.energyKwhPerUnit.toFixed(2)}
              </span>
              <span className="font-mono text-xs text-[var(--fg-300)]">kWh / unit</span>
            </div>
            <p className="mt-2 text-xs text-[var(--fg-300)]">
              Grid electricity, solar rooftop offset &amp; thermal boiler consumption.
            </p>
          </div>

          <div className="p-6 sm:p-8">
            <div className="flex items-center justify-between">
              <div className="text-xs font-medium text-[var(--fg-300)]">Est. Carbon (CO2e)</div>
              <Leaf className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-4 flex items-baseline gap-2">
              <span className="font-mono text-[38px] sm:text-[44px] font-medium leading-none tracking-[-0.03em] text-[var(--fg-200)] tabular-nums">
                {passport.estimatedCo2eKgPerUnit.toFixed(2)}
              </span>
              <span className="font-mono text-xs text-[var(--fg-300)]">kg CO2e / unit</span>
            </div>
            <p className="mt-2 text-xs text-[var(--fg-300)]">
              Cradle-to-gate estimate covering spinning, wet processing &amp; CMT.
            </p>
          </div>
        </div>
      </GuideRail>

      <HalftoneBand heightClass="h-8" />

      {/* CHAIN OF CUSTODY TIMELINE */}
      <GuideRail topSeam innerClassName="px-5 py-10 sm:px-10 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-[34px] font-medium leading-[1.06] tracking-[-0.025em] text-[var(--fg-200)]">
              Tier-3 yarn to EU customs port
            </h2>
          </div>
          <span className="font-mono text-xs text-[var(--fg-300)]">
            Origin: {passport.originCountry} → {passport.destinationPort}
          </span>
        </div>

        <ol className="relative mt-8 space-y-4">
          {/* Vertical dashed connector line */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 left-[19px] top-6 border-l border-dashed border-[var(--border-200)]"
          />
          {passport.chainOfCustody.map((node, idx) => (
            <li key={`${node.tier}-${node.stage}-${idx}`} className="relative flex gap-4 sm:gap-5">
              <div
                className={cn(
                  "relative z-10 mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border font-mono text-xs font-medium",
                  node.status === "verified"
                    ? "border-emerald-500/45 bg-[var(--bg-100)] text-emerald-500"
                    : "border-amber-500/45 bg-[var(--bg-100)] text-amber-500"
                )}
              >
                {node.tier === "Export" ? (
                  <Ship className="h-4 w-4 text-[var(--accent-100)]" />
                ) : (
                  String(idx + 1).padStart(2, "0")
                )}
              </div>

              <div className="flex-1 rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] p-4 sm:p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-[var(--border-100)] bg-[var(--bg-300)] px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--fg-200)]">
                        {node.tier}
                      </span>
                      <h3 className="text-base font-medium text-[var(--fg-200)]">{node.stage}</h3>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[var(--fg-300)]">
                      <span className="font-medium text-[var(--fg-100)]">{node.facilityName}</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {node.location}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {node.standard && (
                      <StatusPill tone="accent">{node.standard}</StatusPill>
                    )}
                    <StatusPill tone={node.status === "verified" ? "success" : "warning"}>
                      {node.status === "verified" ? "Verified" : "Pending"}
                    </StatusPill>
                  </div>
                </div>

                {node.certNumber && (
                  <div className="mt-3 border-t border-dashed border-[var(--border-100)] pt-2.5 font-mono text-[11px] text-[var(--fg-300)]">
                    Certificate ref:{" "}
                    <span className="text-[var(--fg-100)]">{node.certNumber}</span>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      </GuideRail>

      {/* VERIFIED CERTIFICATES VAULT GRID */}
      <GuideRail topSeam innerClassName="px-5 py-10 sm:px-10 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl sm:text-[34px] font-medium leading-[1.06] tracking-[-0.025em] text-[var(--fg-200)]">
              Verified certificates &amp; hashes
            </h2>
          </div>
          <Link
            href="/upload/demo-gazipur-dyeing"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-[var(--accent-100)] hover:underline print:hidden"
          >
            Supplier upload portal
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {certificates.map((cert) => (
            <article
              key={cert.id}
              className="flex flex-col justify-between rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] p-5 transition-colors hover:border-[var(--accent-100)]/60"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[var(--accent-100)]">
                    <FileCheck2 className="h-3.5 w-3.5" />
                    {cert.standard}
                  </span>
                  <StatusPill tone={statusTone(cert.status)}>
                    {cert.status.replace("_", " ")}
                  </StatusPill>
                </div>

                <h3 className="mt-3 font-mono text-sm font-medium text-[var(--fg-200)] break-all">
                  {cert.certNumber}
                </h3>
                <p className="mt-1 text-xs text-[var(--fg-300)]">{cert.issuer}</p>
                <p className="mt-2.5 text-xs leading-relaxed text-[var(--fg-100)]/85">
                  {cert.extracted?.scopeSummary}
                </p>
              </div>

              <div className="mt-5 space-y-2.5 border-t border-dashed border-[var(--border-100)] pt-3.5">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-[var(--fg-300)]">Valid until</span>
                  <span className="text-[var(--fg-100)] tabular-nums">
                    {formatDate(cert.validUntil)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-[var(--fg-300)]">File</span>
                  <span className="truncate max-w-[170px] text-[var(--fg-300)] tabular-nums">
                    {typeof cert.fileSizeBytes === "number"
                      ? `${formatBytes(cert.fileSizeBytes)} · `
                      : ""}
                    {cert.fileName || "verified-certificate"}
                  </span>
                </div>
                {cert.fileUrl && /^(\/(?!\/)|https?:\/\/)/i.test(cert.fileUrl) && (
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-[var(--fg-300)]">Evidence</span>
                    <a
                      href={cert.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[var(--accent-muted)] hover:underline"
                    >
                      View evidence ↗
                    </a>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 rounded-sm border border-[var(--border-100)] bg-[var(--bg-content)] px-2.5 py-1.5">
                  <span className="truncate font-mono text-[10px] text-[var(--fg-300)] tabular-nums">
                    sha256:{cert.sha256.slice(0, 16)}…{cert.sha256.slice(-6)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCertHash(cert.id, cert.sha256)}
                    aria-label="Copy certificate SHA-256 hash"
                    className="shrink-0 font-mono text-[10px] text-[var(--accent-muted)] hover:underline cursor-pointer"
                  >
                    {copiedCertId === cert.id ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </GuideRail>

      {/* CRYPTOGRAPHIC PROOF & JSON-LD DRAWER */}
      <GuideRail topSeam bottomSeam innerClassName="px-5 py-8 sm:px-10 sm:py-10">
        <div className="rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)]">
          <button
            type="button"
            onClick={() => setDrawerOpen((o) => !o)}
            aria-expanded={drawerOpen}
            className="flex w-full flex-wrap items-center justify-between gap-4 p-5 text-left cursor-pointer hover:bg-[var(--bg-300)]/40 transition-colors"
          >
            <div className="flex items-start gap-3">
              <div className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm border border-[var(--accent-100)]/40 bg-[rgba(255,94,31,0.12)] text-[var(--accent-100)]">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <div className="text-sm sm:text-base font-medium text-[var(--fg-200)]">
                  Cryptographic Proof &amp; EU ESPR JSON-LD Payload
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-[var(--fg-300)] break-all">
                  {passport.proofHash}
                </div>
              </div>
            </div>
            <div className="inline-flex items-center gap-2 font-mono text-xs text-[var(--accent-100)]">
              <span>{drawerOpen ? "Hide JSON-LD" : "Inspect JSON-LD"}</span>
              {drawerOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </div>
          </button>

          {drawerOpen && (
            <div className="border-t border-dashed border-[var(--border-100)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="inline-flex items-center gap-2 font-mono text-[11px] text-[var(--fg-300)]">
                  <CloudLightning className="h-3.5 w-3.5 text-[var(--accent-100)]" />
                  Machine-readable payload ({passport.esprSchemaVersion})
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <CfButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => handleCopyHash(passport.proofHash)}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {copiedHash ? "Hash copied" : "Copy proofHash"}
                  </CfButton>
                  <CfButton type="button" variant="secondary" size="sm" onClick={handleCopyJson}>
                    <Copy className="h-3.5 w-3.5" />
                    {copiedJson ? "Copied JSON-LD" : "Copy JSON-LD"}
                  </CfButton>
                  <CfButton type="button" variant="primary" size="sm" onClick={handleDownloadJson}>
                    <Download className="h-3.5 w-3.5" />
                    Download .json
                  </CfButton>
                </div>
              </div>
              <pre className="max-h-[440px] overflow-auto rounded-sm border border-[var(--border-100)] bg-[var(--bg-content)] p-4 font-mono text-[12px] leading-relaxed text-[var(--fg-100)]">
                {jsonLdString}
              </pre>
            </div>
          )}
        </div>

        {/* Footer switch between seeded live passports */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--fg-300)] print:hidden">
          <span>
            Switch live demo passport:{" "}
            <Link
              href="/passport/TR-2027-DNM-884"
              className="font-mono text-[var(--accent-100)] hover:underline"
            >
              TR-2027-DNM-884
            </Link>{" "}
            ·{" "}
            <Link
              href="/passport/TR-2027-TEE-410"
              className="font-mono text-[var(--accent-100)] hover:underline"
            >
              TR-2027-TEE-410
            </Link>
          </span>
          <Link href="/dashboard" className="font-medium text-[var(--fg-100)] hover:text-[var(--accent-100)]">
            Mint passports in Control Tower →
          </Link>
        </div>
      </GuideRail>
    </div>
  );
}
