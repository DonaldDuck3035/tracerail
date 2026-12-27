"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  FileJson2,
  FileScan,
  MessageSquare,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { CfLinkButton, Eyebrow, PillTabs, StatusPill } from "@/components/cf/primitives";
import { cn, formatCurrency } from "@/lib/utils";

interface PipelineStage {
  id: string;
  step: string;
  title: string;
  shortLabel: string;
  subtitle: string;
  latency: string;
  tone: "accent" | "info" | "warning" | "success";
  summary: string;
  metrics: { label: string; value: string }[];
  payloadLabel: string;
  payload: string;
}

const PIPELINE_STAGES: PipelineStage[] = [
  {
    id: "whatsapp",
    step: "01",
    title: "Tier-2 WhatsApp Drop",
    shortLabel: "WhatsApp Drop",
    subtitle: "Zero-login Bangla & English link sent straight to dyeing & washing mills",
    latency: "No app install",
    tone: "accent",
    summary:
      "Most sub-tier mills run on WhatsApp, not enterprise portals. TraceRail sends a one-tap Bangla/English link straight to Padma Eco Dyeing Ltd. in Konabari so floor managers snap and upload certificates in 40 seconds.",
    metrics: [
      { label: "Facility", value: "Padma Eco Dyeing (Konabari)" },
      { label: "Portal", value: "/upload/demo-gazipur-dyeing" },
      { label: "Auth", value: "Scoped token (no password)" },
    ],
    payloadLabel: "outbound_whatsapp.txt",
    payload: `To: +880 1711-002233 (Kamrul Hasan · পদ্মা ইকো ডাইং লিঃ)
Message: আসসালামু আলাইকুম, EU 2027 DPP কমপ্লায়েন্সের জন্য
আপনার সর্বশেষ GOTS ও OEKO-TEX সার্টিফিকেট আপলোড করুন:
https://tracerail.bd/upload/demo-gazipur-dyeing
Status: Delivered · Link opens in Bangla or English`,
  },
  {
    id: "ocr",
    step: "02",
    title: "AI Cert OCR",
    shortLabel: "AI Cert OCR",
    subtitle: "Extracts cert numbers, scope, issuer & expiry from blurry phone photos",
    latency: "1.4s parse",
    tone: "info",
    summary:
      "Even angled WhatsApp photos or scanned PDFs are validated for magic bytes, hashed with SHA-256, and converted into structured fields—ready for buyer verification without manual Excel typing.",
    metrics: [
      { label: "Standard", value: "GOTS · GRS · OEKO-TEX · ZDHC" },
      { label: "Confidence", value: "96.4% field match" },
      { label: "Integrity", value: "SHA-256 file fingerprint" },
    ],
    payloadLabel: "ocr_extraction.json",
    payload: `{
  "standard": "GOTS",
  "certNumber": "CU-849201-GOTS-2026",
  "facility": "Padma Eco Dyeing Ltd.",
  "location": "Gazipur (Konabari), BD",
  "issuer": "Control Union Certifications",
  "validUntil": "2027-08-19",
  "confidence": 0.964,
  "sha256": "e3b0c442...98a4f1b2"
}`,
  },
  {
    id: "firewall",
    step: "03",
    title: "Expiry & Chemical Firewall",
    shortLabel: "Expiry Firewall",
    subtitle: "Catches expired ISO-14001 or missing ZDHC MRSL before ships leave",
    latency: "Real-time rule",
    tone: "warning",
    summary:
      "Think of it as a firewall for export paperwork. Before an H&M or Nordic Retail container heads to Chattogram, TraceRail checks every linked mill for expired certificates, missing chemical logs, or unverified lots.",
    metrics: [
      { label: "Order Flagged", value: "PO-NR-8841 (18,500 pcs)" },
      { label: "Risk Rule", value: "30-day expiry warning" },
      { label: "Decision", value: "HOLD until ISO renewed" },
    ],
    payloadLabel: "compliance_gate.log",
    payload: `[CHECK] PO-NR-8841 · Apex Knitwear -> Rotterdam
  PASS  GOTS      CU-849201   (expires in 234d)
  PASS  OEKO-TEX  24.HBD.9921 (expires in 189d)
  WARN  ZDHC-MRSL Level 3     (expires in 19d -> auto-chase queued)
  BLOCK ISO-14001 BV-BD-1140  (expired 12d ago · Narayanganj Wash)
Verdict: SHIPMENT_RISK_HIGH — WhatsApp chase sent automatically`,
  },
  {
    id: "passport",
    step: "04",
    title: "EU 2027 QR Passport",
    shortLabel: "EU QR Passport",
    subtitle: "Mints tamper-evident ESPR JSON-LD + scannable QR proof pack",
    latency: "1-click mint",
    tone: "success",
    summary:
      "Once every sub-tier node passes, TraceRail mints a public, buyer-ready Digital Product Passport with a permanent QR code, chain of custody, water/energy metrics, and verifiable SHA-256 proof digest.",
    metrics: [
      { label: "Passport ID", value: "TR-2027-DNM-884" },
      { label: "Schema", value: "EU ESPR v2027.1 JSON-LD" },
      { label: "Route", value: "Gazipur → Chattogram → Rotterdam" },
    ],
    payloadLabel: "TR-2027-DNM-884.jsonld",
    payload: `{
  "@context": "https://tracerail.bd/espr/v2027.1",
  "id": "TR-2027-DNM-884",
  "manufacturer": "Apex Knitwear Ltd. (BGMEA-4821)",
  "route": "Gazipur, BD -> Rotterdam, NL",
  "recycledContentPercent": 42,
  "waterLitersPerUnit": 38.4,
  "proofHash": "9f86d081884c7d659a2feaa0c55ad015",
  "status": "verified"
}`,
  },
];

export function PipelineShowcase() {
  const [activeId, setActiveId] = useState<string>("whatsapp");
  const activeStage = PIPELINE_STAGES.find((s) => s.id === activeId) ?? PIPELINE_STAGES[0];

  const getStageIcon = (id: string) => {
    switch (id) {
      case "whatsapp":
        return <MessageSquare className="h-4 w-4" />;
      case "ocr":
        return <FileScan className="h-4 w-4" />;
      case "firewall":
        return <ShieldAlert className="h-4 w-4" />;
      default:
        return <QrCode className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Horizontal 4-stage interactive node rail */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {PIPELINE_STAGES.map((stage, idx) => {
          const isActive = stage.id === activeId;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => setActiveId(stage.id)}
              className={cn(
                "group relative flex flex-col items-start text-left rounded-sm border p-5 transition-all duration-150 cursor-pointer",
                isActive
                  ? "border-[var(--accent-100)] bg-[var(--bg-200)]"
                  : "border-[var(--border-100)] bg-[var(--bg-100)] hover:border-[var(--border-200)]"
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px] bg-[var(--accent-100)]"
                />
              )}
              <div className="flex w-full items-center justify-between">
                <span
                  className={cn(
                    "inline-flex h-8 w-8 items-center justify-center rounded-sm border",
                    isActive
                      ? "border-[var(--accent-100)]/40 bg-[rgba(255,94,31,0.12)] text-[var(--accent-100)]"
                      : "border-[var(--border-100)] bg-[var(--bg-300)] text-[var(--fg-300)] group-hover:text-[var(--fg-100)]"
                  )}
                >
                  {getStageIcon(stage.id)}
                </span>
                <span className="font-mono text-[11px] text-[var(--fg-300)] tabular-nums">
                  STEP {stage.step}
                </span>
              </div>
              <div className="mt-4 text-[15px] font-medium tracking-[-0.01em] text-[var(--fg-200)]">
                {stage.title}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--fg-300)]">
                {stage.subtitle}
              </p>
              <div className="mt-4 flex w-full items-center justify-between border-t border-dashed border-[var(--border-100)] pt-3">
                <span className="font-mono text-[11px] text-[var(--fg-300)]">{stage.latency}</span>
                {idx < PIPELINE_STAGES.length - 1 ? (
                  <ArrowRight
                    className={cn(
                      "h-3.5 w-3.5 transition-transform",
                      isActive ? "text-[var(--accent-100)] translate-x-0.5" : "text-[var(--fg-300)]"
                    )}
                  />
                ) : (
                  <CheckCircle2
                    className={cn(
                      "h-3.5 w-3.5",
                      isActive ? "text-emerald-500" : "text-[var(--fg-300)]"
                    )}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active stage inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border border-dashed border-[var(--border-100)] rounded-sm bg-[var(--bg-200)]">
        <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6 border-b lg:border-b-0 lg:border-r border-dashed border-[var(--border-100)]">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <Eyebrow accent>Stage {activeStage.step}</Eyebrow>
              <StatusPill tone={activeStage.tone}>{activeStage.latency}</StatusPill>
            </div>
            <h3 className="mt-4 text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-[var(--fg-200)]">
              {activeStage.title}
            </h3>
            <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-[var(--fg-300)]">
              {activeStage.summary}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-dashed border-[var(--border-100)] pt-5">
            {activeStage.metrics.map((m) => (
              <div key={m.label}>
                <div className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-300)]">
                  {m.label}
                </div>
                <div className="mt-1 text-xs font-medium text-[var(--fg-100)] tabular-nums">
                  {m.value}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 p-6 sm:p-8 bg-[#151414] text-[#f0e3de] flex flex-col justify-center">
          <div className="rounded-sm border border-white/15 bg-[#1a1a1a] overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-2.5 bg-[#161515]">
              <span className="inline-flex items-center gap-2 font-mono text-[11px] text-[#a3a3a3]">
                <FileJson2 className="h-3.5 w-3.5 text-[#ff5e1f]" />
                {activeStage.payloadLabel}
              </span>
              <span className="font-mono text-[10px] text-emerald-400">LIVE EXAMPLE</span>
            </div>
            <pre className="overflow-x-auto p-4 font-mono text-[12px] leading-[1.6] text-[#f0e3de] whitespace-pre">
              {activeStage.payload}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}

type PricingCategory = "exporters" | "buying_houses" | "enterprise";

interface PreviewTier {
  name: string;
  badge?: string;
  monthlyUsd: number;
  monthlyBdt: number;
  desc: string;
  features: string[];
  highlighted?: boolean;
  ctaLabel: string;
  href: string;
}

const PREVIEW_PLANS: Record<PricingCategory, PreviewTier[]> = {
  exporters: [
    {
      name: "Pilot",
      monthlyUsd: 0,
      monthlyBdt: 0,
      desc: "Audit 1 live EU buyer PO and test WhatsApp supplier collection with zero risk.",
      features: ["Up to 5 Tier-2 suppliers", "50 AI certificate OCR scans", "1 public EU QR passport"],
      ctaLabel: "Start free pilot",
      href: "/auth?mode=demo",
    },
    {
      name: "Factory",
      badge: "Most Popular",
      monthlyUsd: 550,
      monthlyBdt: 66000,
      desc: "Built for single-group RMG exporters in Gazipur, Savar, or Narayanganj.",
      features: [
        "Up to 50 Tier-2/3 linked mills",
        "1,000 AI OCR scans / month",
        "Bangla & English WhatsApp chase bot",
        "Unlimited EU ESPR 2027 passports",
      ],
      highlighted: true,
      ctaLabel: "Start 14-day trial",
      href: "/auth?mode=demo",
    },
    {
      name: "Factory Plus",
      monthlyUsd: 950,
      monthlyBdt: 114000,
      desc: "Adds dedicated audit reviews, webhook relays, and priority onboarding.",
      features: [
        "Up to 120 linked sub-tier mills",
        "3,000 AI OCR scans / month",
        "HMAC-signed webhook & ERP sync",
        "Read-only EU buyer auditor seats",
      ],
      ctaLabel: "Compare Factory Plus",
      href: "/pricing",
    },
  ],
  buying_houses: [
    {
      name: "Boutique Desk",
      monthlyUsd: 690,
      monthlyBdt: 82800,
      desc: "Centralize vendor compliance for 20–40 partner factories across Dhaka.",
      features: ["Up to 40 Tier-1/2 factories", "1,500 OCR scans / month", "Shared buyer audit rooms"],
      ctaLabel: "Start desk pilot",
      href: "/auth?mode=demo",
    },
    {
      name: "Buying House",
      badge: "Recommended",
      monthlyUsd: 1200,
      monthlyBdt: 144000,
      desc: "For Banani, Gulshan, and Uttara buying houses shipping to EU retail brands.",
      features: [
        "Up to 150 vendor factories",
        "5,000 AI OCR scans / month",
        "Multi-buyer PO expiry firewall",
        "Co-branded DPP export dossiers",
      ],
      highlighted: true,
      ctaLabel: "Open console demo",
      href: "/auth?mode=demo",
    },
    {
      name: "Multi-Brand Hub",
      monthlyUsd: 1850,
      monthlyBdt: 222000,
      desc: "Manage parallel H&M, Inditex, and Nordic Retail audit standards cleanly.",
      features: [
        "Unlimited partner factories",
        "Custom rulepacks per EU buyer",
        "Dedicated Dhaka compliance CSM",
      ],
      ctaLabel: "View full matrix",
      href: "/pricing",
    },
  ],
  enterprise: [
    {
      name: "Group Core",
      monthlyUsd: 2400,
      monthlyBdt: 288000,
      desc: "Multi-entity workspace for vertically integrated spinning, dyeing & RMG groups.",
      features: ["Up to 8 legal factory entities", "12,000 OCR scans / month", "Row-level tenant isolation"],
      ctaLabel: "Contact sales",
      href: "/pricing",
    },
    {
      name: "Enterprise Group",
      badge: "Custom SLA",
      monthlyUsd: 3800,
      monthlyBdt: 456000,
      desc: "Full group-wide EU ESPR 2027 & CSDDD infrastructure with 99.9% uptime SLA.",
      features: [
        "Unlimited entities & sub-tiers",
        "Unlimited OCR & WhatsApp chases",
        "Custom SAP / Oracle / PLM API",
        "Annual USD export LC or BDT bank invoice",
      ],
      highlighted: true,
      ctaLabel: "See enterprise details",
      href: "/pricing",
    },
    {
      name: "Consortium",
      monthlyUsd: 5500,
      monthlyBdt: 660000,
      desc: "Built for trade associations, clusters, and international retail networks.",
      features: [
        "Dedicated data residency options",
        "White-label EU DPP registry domain",
        "On-site auditor training in BD",
      ],
      ctaLabel: "Compare all plans",
      href: "/pricing",
    },
  ],
};

export function PricingPreview() {
  const [category, setCategory] = useState<PricingCategory>("exporters");
  const [currency, setCurrency] = useState<"USD" | "BDT">("USD");
  const tiers = PREVIEW_PLANS[category];

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <PillTabs<PricingCategory>
          value={category}
          onChange={setCategory}
          tabs={[
            { id: "exporters", label: "Tier-1 Exporters" },
            { id: "buying_houses", label: "Buying Houses" },
            { id: "enterprise", label: "Enterprise Groups" },
          ]}
        />

        <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-100)] bg-[var(--bg-100)] p-1">
          {(["USD", "BDT"] as const).map((curr) => (
            <button
              key={curr}
              type="button"
              onClick={() => setCurrency(curr)}
              className={cn(
                "rounded-full px-3.5 py-1.5 font-mono text-xs font-medium transition-colors cursor-pointer",
                currency === curr
                  ? "bg-[var(--bg-300)] text-[var(--fg-200)]"
                  : "text-[var(--fg-300)] hover:text-[var(--fg-100)]"
              )}
            >
              {curr === "USD" ? "USD ($)" : "BDT (৳)"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 border border-dashed border-[var(--border-100)] rounded-sm divide-y md:divide-y-0 md:divide-x divide-dashed divide-[var(--border-100)] bg-[var(--bg-100)]">
        {tiers.map((tier) => {
          const amount = currency === "USD" ? tier.monthlyUsd : tier.monthlyBdt;
          return (
            <div
              key={tier.name}
              className={cn(
                "relative flex flex-col p-7",
                tier.highlighted && "bg-[var(--bg-200)]"
              )}
            >
              {tier.highlighted && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px] bg-[var(--accent-100)]"
                />
              )}
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-medium tracking-[-0.015em] text-[var(--fg-200)]">
                  {tier.name}
                </h3>
                {tier.badge && <StatusPill tone="accent">{tier.badge}</StatusPill>}
              </div>
              <div className="mt-4 flex items-baseline gap-1.5">
                <span className="text-4xl font-medium tracking-[-0.03em] text-[var(--fg-200)] tabular-nums">
                  {formatCurrency(amount, currency)}
                </span>
                <span className="text-sm text-[var(--fg-300)]">/mo billed annually</span>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[var(--fg-300)] min-h-[44px]">
                {tier.desc}
              </p>

              <CfLinkButton
                href={tier.href}
                variant={tier.highlighted ? "primary" : "secondary"}
                size="md"
                className="mt-6 w-full"
              >
                {tier.ctaLabel}
              </CfLinkButton>

              <ul className="mt-6 space-y-2.5 border-t border-dashed border-[var(--border-100)] pt-5">
                {tier.features.map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5 text-sm text-[var(--fg-100)]">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-100)]" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[var(--fg-300)]">
        <span className="font-mono">
          Pay via annual USD export invoice/LC or BDT bank transfer. Tier-2 suppliers always upload free.
        </span>
        <CfLinkButton href="/pricing" variant="ghost" size="sm" className="text-[var(--accent-100)]">
          Full 4-tier comparison &amp; add-ons
          <ArrowRight className="h-3.5 w-3.5" />
        </CfLinkButton>
      </div>
    </div>
  );
}

interface SampleCert {
  id: string;
  label: string;
  fileName: string;
  sourceNote: string;
  verdict: "PASS" | "EXPIRING" | "BLOCK";
  verdictTone: "success" | "warning" | "danger";
  verdictLabel: string;
  confidence: string;
  parsed: Record<string, string | number | boolean>;
  actionNote: string;
}

const SAMPLE_CERTS: SampleCert[] = [
  {
    id: "gots",
    label: "GOTS Scope",
    fileName: "padma_dyeing_gots_whatsapp_blur.jpg",
    sourceNote: "Crooked smartphone photo · 1.8 MB",
    verdict: "PASS",
    verdictTone: "success",
    verdictLabel: "Verified · Eligible to Mint",
    confidence: "96.4%",
    parsed: {
      standard: "GOTS",
      certNumber: "CU-849201-GOTS-2026",
      facility: "Padma Eco Dyeing Ltd.",
      issuer: "Control Union Certifications",
      validUntil: "2027-08-19",
      daysRemaining: 234,
      scope: "Organic cotton yarn dyeing (PR0008)",
      shipmentGate: "PASS",
    },
    actionNote: "Matched to Style TR-2027-DNM-884 and attached to SHA-256 proof chain.",
  },
  {
    id: "oeko",
    label: "OEKO-TEX 100",
    fileName: "oeko_tex_class2_scan.pdf",
    sourceNote: "2-page scanned PDF · 640 KB",
    verdict: "EXPIRING",
    verdictTone: "warning",
    verdictLabel: "Expiring Soon · Auto-Chase Queued",
    confidence: "94.1%",
    parsed: {
      standard: "OEKO-TEX",
      certNumber: "24.HBD.99214",
      facility: "Shitalakshya Finishing Mills",
      issuer: "Hohenstein Institute",
      validUntil: "2027-01-18",
      daysRemaining: 21,
      scope: "STANDARD 100 Class II — direct skin contact",
      shipmentGate: "WARN_RENEWAL",
    },
    actionNote: "30-day renewal reminder scheduled over WhatsApp in Bangla to mill compliance desk.",
  },
  {
    id: "iso_expired",
    label: "ISO-14001 Expired",
    fileName: "narayanganj_wash_iso14001.jpg",
    sourceNote: "Forwarded WhatsApp image · 910 KB",
    verdict: "BLOCK",
    verdictTone: "danger",
    verdictLabel: "Blocked · Expired 12 Days Ago",
    confidence: "97.2%",
    parsed: {
      standard: "ISO-14001",
      certNumber: "BV-BD-1140-ENV",
      facility: "Meghna Wash & Denim Care",
      issuer: "Bureau Veritas Bangladesh",
      validUntil: "2026-12-15",
      daysRemaining: -12,
      scope: "Environmental & ETP effluent management",
      shipmentGate: "BLOCK_EXPORT",
    },
    actionNote: "Minting paused automatically so buyer customs audit will not freeze the Rotterdam container.",
  },
];

export function OcrSandboxCard() {
  const [selectedId, setSelectedId] = useState<string>("gots");
  const cert = SAMPLE_CERTS.find((c) => c.id === selectedId) ?? SAMPLE_CERTS[0];

  return (
    <div className="flex flex-col h-full justify-between gap-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <Eyebrow accent>
            <Sparkles className="h-3.5 w-3.5" />
            Interactive OCR Sandbox
          </Eyebrow>
          <h3 className="mt-2.5 text-2xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
            Test blurry factory certificates in one click
          </h3>
          <p className="mt-1.5 text-sm text-[var(--fg-300)] max-w-xl">
            Click a sample supplier upload below to inspect the structured JSON output and automatic
            shipment risk verdict.
          </p>
        </div>
        <StatusPill tone={cert.verdictTone}>
          {cert.verdict === "PASS" && <ShieldCheck className="h-3.5 w-3.5" />}
          {cert.verdict === "EXPIRING" && <AlertTriangle className="h-3.5 w-3.5" />}
          {cert.verdict === "BLOCK" && <ShieldAlert className="h-3.5 w-3.5" />}
          {cert.verdictLabel}
        </StatusPill>
      </div>

      {/* Selector pills */}
      <div className="flex flex-wrap gap-2">
        {SAMPLE_CERTS.map((sample) => {
          const active = sample.id === selectedId;
          return (
            <button
              key={sample.id}
              type="button"
              onClick={() => setSelectedId(sample.id)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer",
                active
                  ? "border-[var(--accent-100)] bg-[var(--accent-100)] text-[#fffbf5]"
                  : "border-[var(--border-100)] bg-[var(--bg-100)] text-[var(--fg-300)] hover:border-[var(--border-200)] hover:text-[var(--fg-100)]"
              )}
            >
              <FileScan className="h-3.5 w-3.5" />
              {sample.label}
            </button>
          );
        })}
      </div>

      {/* Parsed JSON view */}
      <div className="rounded-sm border border-white/15 bg-[#151414] text-[#f0e3de] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#1a1a1a] px-4 py-2">
          <span className="font-mono text-[11px] text-[#a3a3a3]">{cert.fileName}</span>
          <span className="font-mono text-[11px] text-[#ff5e1f] tabular-nums">
            CONFIDENCE {cert.confidence} · {cert.sourceNote}
          </span>
        </div>
        <pre className="overflow-x-auto p-4 font-mono text-[12px] leading-[1.55] text-[#f0e3de]">
          {JSON.stringify(cert.parsed, null, 2)}
        </pre>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-dashed border-[var(--border-100)] pt-4">
        <p className="text-xs text-[var(--fg-300)]">{cert.actionNote}</p>
        <CfLinkButton href="/upload/demo-gazipur-dyeing" variant="secondary" size="sm">
          Try live upload portal
          <ArrowRight className="h-3.5 w-3.5" />
        </CfLinkButton>
      </div>
    </div>
  );
}
