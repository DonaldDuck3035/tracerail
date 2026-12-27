import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  FileCheck2,
  Globe,
  Lock,
  MessageSquare,
  QrCode,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/cf/site-chrome";
import {
  CfLinkButton,
  Eyebrow,
  GuideRail,
  HalftoneBand,
  StatusPill,
} from "@/components/cf/primitives";
import {
  OcrSandboxCard,
  PipelineShowcase,
  PricingPreview,
} from "@/components/marketing/home-interactive";

const STANDARDS_MARQUEE = [
  "GOTS",
  "GRS",
  "RCS",
  "OEKO-TEX",
  "ZDHC MRSL",
  "ISO 14001",
  "EU ESPR 2027",
];

const FEATURE_STRIP = [
  {
    icon: Smartphone,
    eyebrow: "Sub-Tier Capture",
    title: "Zero-login supplier upload",
    body: "Dyeing, washing, and trim units open a Bangla or English link straight from WhatsApp—no passwords, no training, no app downloads.",
    meta: "Avg upload time: 40 sec",
  },
  {
    icon: ShieldCheck,
    eyebrow: "Shipment Firewall",
    title: "Instant expiry & block radar",
    body: "Every GOTS, GRS, and ISO-14001 certificate is tracked automatically so expired paperwork never freezes your container in Rotterdam.",
    meta: "30-day WhatsApp auto-chase",
  },
  {
    icon: QrCode,
    eyebrow: "Customs & Buyer Proof",
    title: "EU ESPR 2027 ready",
    body: "Turn scattered factory PDFs into one tamper-evident QR passport and ESPR JSON-LD dossier that H&M and EU auditors verify in seconds.",
    meta: "SHA-256 chain of custody",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-100)] text-[var(--fg-100)]">
      <SiteHeader />

      <main className="flex-1">
        {/* HERO: Signature Cloudflare vermilion-orange rounded banner inside dashed GuideRail */}
        <GuideRail topSeam={false} bottomSeam innerClassName="px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <div className="cf-orange-banner rounded-2xl px-6 sm:px-12 py-16 sm:py-24 text-center">
            <div className="relative z-10 mx-auto max-w-[1040px]">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#fffbf5]/35 bg-[#151414]/20 px-3.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#fffbf5] backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-[#fffbf5]" />
                EU ESPR 2027 Ready · Built for Bangladesh RMG
              </div>

              <h1 className="mt-7 text-[2.5rem] sm:text-[3.5rem] lg:text-[4.15rem] font-medium leading-[0.99] tracking-[-0.03em] text-[#fffbf5]">
                Every EU Digital Product Passport your factory needs—collected over WhatsApp.
              </h1>

              <p className="mx-auto mt-6 max-w-[680px] text-base sm:text-[1.125rem] leading-[1.45] text-[#fffbf5]/90">
                Starting in 2027, European buyers require digital paperwork and proof for every
                garment shipment. TraceRail collects those certificates from your Tier-2 suppliers
                over WhatsApp so EU buyers never freeze your containers.
              </p>

              <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                <CfLinkButton href="/auth?mode=demo" variant="inverted" size="lg">
                  Start building — Instant Demo
                  <ArrowRight className="h-4 w-4" />
                </CfLinkButton>
                <CfLinkButton
                  href="/passport/TR-2027-DNM-884"
                  variant="secondary"
                  size="lg"
                  className="border-[#fffbf5]/45 bg-[#151414]/20 text-[#fffbf5] hover:border-[#fffbf5] hover:bg-[#151414]/35 hover:text-[#fffbf5]"
                >
                  Inspect Live Passport
                  <ArrowUpRight className="h-4 w-4" />
                </CfLinkButton>
              </div>

              <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 font-mono text-[11px] uppercase tracking-[0.08em] text-[#fffbf5]/80">
                <span>No credit card</span>
                <span>·</span>
                <span>1-click demo workspace</span>
                <span>·</span>
                <span>Bangla &amp; English supplier portal</span>
              </div>
            </div>
          </div>
        </GuideRail>

        {/* REGION FEATURE STRIP: Hairline-divided 3 columns */}
        <GuideRail topSeam={false} bottomSeam>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-[var(--border-100)] px-6 sm:px-10 py-4 bg-[var(--bg-200)]">
            <Eyebrow accent>
              <Globe className="h-3.5 w-3.5" />
              Region: Gazipur → Rotterdam
            </Eyebrow>
            <div className="flex items-center gap-3 font-mono text-[11px] text-[var(--fg-300)] tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-emerald-500">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live EU DPP Pipeline
              </span>
              <span className="hidden sm:inline">·</span>
              <span className="hidden sm:inline">Chattogram Port Clearance Ready</span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-dashed divide-[var(--border-100)]">
            {FEATURE_STRIP.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="p-6 sm:p-8 flex flex-col justify-between gap-6">
                  <div>
                    <div className="flex items-center justify-between">
                      <Eyebrow>{feat.eyebrow}</Eyebrow>
                      <Icon className="h-4 w-4 text-[var(--accent-100)]" />
                    </div>
                    <h2 className="mt-4 text-xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
                      {feat.title}
                    </h2>
                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--fg-300)]">
                      {feat.body}
                    </p>
                  </div>
                  <div className="font-mono text-[11px] text-[var(--fg-300)] border-t border-dashed border-[var(--border-100)] pt-3">
                    {feat.meta}
                  </div>
                </div>
              );
            })}
          </div>
        </GuideRail>

        <HalftoneBand heightClass="h-10" />

        {/* CUSTOMER PROOF: Centerpiece .cf-beam-frame animated conic-gradient quote browser */}
        <GuideRail topSeam bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-20">
          <div className="mx-auto max-w-[980px]">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <Eyebrow accent>Customer Proof</Eyebrow>
                <h2 className="mt-2 text-3xl sm:text-4xl font-medium tracking-[-0.025em] text-[var(--fg-200)]">
                  Built for compliance teams chasing 40+ mills.
                </h2>
              </div>
              <Link
                href="/passport/TR-2027-DNM-884"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-100)] hover:underline whitespace-nowrap"
              >
                View sample EU passport
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="cf-beam-frame shadow-sm">
              <div className="relative z-10 rounded-[7px] bg-[var(--bg-100)] overflow-hidden">
                {/* Browser chrome bar */}
                <div className="flex items-center justify-between border-b border-[var(--border-100)] bg-[var(--bg-200)] px-4 py-2.5">
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    <span className="h-2.5 w-2.5 rounded-full bg-red-500/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
                  </div>
                  <div className="rounded-full border border-[var(--border-100)] bg-[var(--bg-100)] px-3 py-0.5 font-mono text-[11px] text-[var(--fg-300)]">
                    tracerail.bd/passport/TR-2027-DNM-884
                  </div>
                  <StatusPill tone="success">Verified</StatusPill>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12">
                  <div className="lg:col-span-8 p-7 sm:p-10 flex flex-col justify-between gap-8 border-b lg:border-b-0 lg:border-r border-dashed border-[var(--border-100)]">
                    <blockquote className="text-2xl sm:text-[2rem] font-medium leading-[1.15] tracking-[-0.025em] text-[var(--fg-200)]">
                      &ldquo;We cut Tier-2 audit prep from 4 weeks of WhatsApp chasing to 3 days.&rdquo;
                    </blockquote>
                    <div className="flex flex-wrap items-center justify-between gap-4 border-t border-dashed border-[var(--border-100)] pt-5">
                      <div>
                        <div className="text-sm font-medium text-[var(--fg-200)]">
                          Director of Compliance
                        </div>
                        <div className="text-xs text-[var(--fg-300)]">
                          Gazipur Knitwear Group · BGMEA Member
                        </div>
                      </div>
                      <StatusPill tone="accent">EU Retail Audit Passed</StatusPill>
                    </div>
                  </div>

                  <div className="lg:col-span-4 p-7 sm:p-8 bg-[var(--bg-200)] flex flex-col justify-center space-y-6">
                    <div>
                      <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--fg-300)]">
                        Audit Prep Time
                      </div>
                      <div className="mt-1 text-4xl font-medium tracking-[-0.03em] text-[var(--fg-200)] tabular-nums">
                        3 days
                      </div>
                      <div className="text-xs text-[var(--fg-300)]">Down from 28 days manual</div>
                    </div>
                    <div className="border-t border-dashed border-[var(--border-100)] pt-5">
                      <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--fg-300)]">
                        Sub-Tier Response Rate
                      </div>
                      <div className="mt-1 text-4xl font-medium tracking-[-0.03em] text-[var(--accent-100)] tabular-nums">
                        92%
                      </div>
                      <div className="text-xs text-[var(--fg-300)]">Via Bangla WhatsApp link</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </GuideRail>

        <HalftoneBand heightClass="h-10" />

        {/* INTERACTIVE 4-STAGE PIPELINE */}
        <GuideRail topSeam bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-20">
          <div className="max-w-[760px] mb-10">
            <Eyebrow accent>How It Works</Eyebrow>
            <h2 className="mt-2.5 text-3xl sm:text-[2.75rem] font-medium leading-[1.02] tracking-[-0.025em] text-[var(--fg-200)]">
              From a blurry WhatsApp photo to a verified EU passport.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--fg-300)]">
              Select any stage below to inspect the exact data passing from Konabari dyeing mills
              through AI verification into a customs-ready QR passport.
            </p>
          </div>
          <PipelineShowcase />
        </GuideRail>

        <HalftoneBand heightClass="h-10" />

        {/* ASYMMETRIC 2x2 BENTO GRID */}
        <GuideRail topSeam bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <Eyebrow accent>Operational Modules</Eyebrow>
              <h2 className="mt-2 text-3xl sm:text-4xl font-medium tracking-[-0.025em] text-[var(--fg-200)]">
                Built like infrastructure, usable by any floor manager.
              </h2>
            </div>
            <CfLinkButton href="/platform" variant="secondary" size="sm">
              Explore full architecture
              <ArrowRight className="h-3.5 w-3.5" />
            </CfLinkButton>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Row 1 Left (2/3): Orange Accent Bento Card */}
            <Link
              href="/upload/demo-gazipur-dyeing"
              className="group lg:col-span-2 rounded-sm bg-[var(--accent-100)] text-[#fffbf5] p-8 flex flex-col justify-between gap-10 transition-transform duration-150 hover:bg-[var(--accent-200)]"
            >
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border border-[#fffbf5]/35 bg-[#151414]/15 px-3 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.08em]">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Live Bangla / English Drop Link
                </span>
                <h3 className="mt-5 text-3xl sm:text-[2.25rem] font-medium leading-[1.04] tracking-[-0.025em] max-w-[560px]">
                  See what your Tier-2 dyeing supplier sees on their phone.
                </h3>
                <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#fffbf5]/90 max-w-[560px]">
                  Zero login, zero forgotten passwords. Suppliers open the link straight from
                  WhatsApp, pick their certificate type, and upload directly into your verified
                  vault.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#fffbf5]/25 pt-5">
                <span className="font-mono text-xs text-[#fffbf5]/85">
                  /upload/demo-gazipur-dyeing · পদ্মা ইকো ডাইং লিঃ
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fffbf5] px-4 py-2 text-sm font-medium text-[#151414] group-hover:translate-x-0.5 transition-transform">
                  Open Supplier Portal
                  <ArrowUpRight className="h-4 w-4" />
                </span>
              </div>
            </Link>

            {/* Row 1 Right (1/3): Flat Bordered Stats Card */}
            <div className="lg:col-span-1 rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)] p-8 flex flex-col justify-between gap-8">
              <div>
                <Eyebrow>Operational Metrics</Eyebrow>
                <h3 className="mt-2.5 text-xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
                  Catch risks weeks before port cutoff
                </h3>
              </div>
              <div className="space-y-5">
                <div className="border-t border-dashed border-[var(--border-100)] pt-4">
                  <div className="text-3xl font-medium tracking-[-0.03em] text-[var(--fg-200)] tabular-nums">
                    $19B+
                  </div>
                  <div className="text-xs text-[var(--fg-300)] mt-0.5">
                    Annual BD apparel exports exposed to EU ESPR 2027
                  </div>
                </div>
                <div className="border-t border-dashed border-[var(--border-100)] pt-4">
                  <div className="text-3xl font-medium tracking-[-0.03em] text-[var(--accent-100)] tabular-nums">
                    1.4s
                  </div>
                  <div className="text-xs text-[var(--fg-300)] mt-0.5">
                    Average AI OCR parsing time per supplier certificate
                  </div>
                </div>
                <div className="border-t border-dashed border-[var(--border-100)] pt-4">
                  <div className="text-3xl font-medium tracking-[-0.03em] text-[var(--fg-200)] tabular-nums">
                    7 Standards
                  </div>
                  <div className="text-xs text-[var(--fg-300)] mt-0.5">
                    GOTS, GRS, RCS, OEKO-TEX, ZDHC, ISO-14001 &amp; Utility logs
                  </div>
                </div>
              </div>
            </div>

            {/* Row 2 Left (1/3): Security & Audit Trail Card */}
            <div className="lg:col-span-1 rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)] p-8 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-center justify-between">
                  <Eyebrow>Security &amp; Audit Trail</Eyebrow>
                  <Lock className="h-4 w-4 text-[var(--accent-100)]" />
                </div>
                <h3 className="mt-3 text-xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
                  Tamper-evident by default
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--fg-300)]">
                  Every uploaded PDF is verified by magic bytes, fingerprinted with SHA-256, and
                  recorded in an append-only audit log isolated per factory tenant.
                </p>
                <ul className="mt-5 space-y-2.5 text-xs text-[var(--fg-100)]">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    Read-only EU buyer auditor RBAC
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    HMAC-SHA256 signed billing webhooks
                  </li>
                  <li className="flex items-center gap-2">
                    <FileCheck2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                    1-click full JSON workspace export
                  </li>
                </ul>
              </div>
              <CfLinkButton href="/platform#security" variant="secondary" size="sm" className="w-fit">
                Inspect 16 hardening controls
                <ArrowRight className="h-3.5 w-3.5" />
              </CfLinkButton>
            </div>

            {/* Row 2 Right (2/3): Interactive OCR Sandbox Card */}
            <div className="lg:col-span-2 rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)] p-8">
              <OcrSandboxCard />
            </div>
          </div>
        </GuideRail>

        <HalftoneBand heightClass="h-10" />

        {/* INTERACTIVE PRICING PREVIEW */}
        <GuideRail topSeam bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-20">
          <div className="max-w-[720px] mb-8">
            <Eyebrow accent>Transparent Pricing</Eyebrow>
            <h2 className="mt-2.5 text-3xl sm:text-[2.75rem] font-medium leading-[1.02] tracking-[-0.025em] text-[var(--fg-200)]">
              Scale predictably in USD or BDT.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--fg-300)]">
              Bill your Tier-1 exporter or buying house once annually. Sub-tier factories always
              upload certificates for free.
            </p>
          </div>
          <PricingPreview />
        </GuideRail>

        <HalftoneBand heightClass="h-10" />

        {/* BOTTOM ORANGE CTA BANNER + MARQUEE */}
        <GuideRail topSeam bottomSeam innerClassName="px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <div className="cf-orange-banner rounded-2xl pt-16 sm:pt-20 pb-8 text-center">
            <div className="relative z-10 px-6 max-w-[780px] mx-auto">
              <h2 className="text-3xl sm:text-5xl font-medium leading-[1.01] tracking-[-0.025em] text-[#fffbf5]">
                Audit one live EU order in 10 minutes.
              </h2>
              <p className="mt-4 text-base sm:text-[1.0625rem] leading-relaxed text-[#fffbf5]/90">
                Launch the pre-seeded Apex Knitwear workspace, chase a demo Gazipur mill over
                WhatsApp, and mint your first EU ESPR 2027 passport today.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3">
                <CfLinkButton href="/auth?mode=demo" variant="inverted" size="lg">
                  Start Instant Demo
                  <ArrowRight className="h-4 w-4" />
                </CfLinkButton>
                <CfLinkButton
                  href="/pricing"
                  variant="secondary"
                  size="lg"
                  className="border-[#fffbf5]/45 bg-[#151414]/20 text-[#fffbf5] hover:border-[#fffbf5] hover:bg-[#151414]/35 hover:text-[#fffbf5]"
                >
                  View Pricing
                </CfLinkButton>
              </div>
            </div>

            {/* Scrolling marquee strip */}
            <div className="relative z-10 mt-14 border-t border-[#fffbf5]/25 pt-5 overflow-hidden">
              <div className="cf-marquee-track font-mono text-xs sm:text-sm font-medium uppercase tracking-[0.14em] text-[#fffbf5]/90">
                {[0, 1].map((dup) => (
                  <div key={dup} className="flex items-center shrink-0">
                    {STANDARDS_MARQUEE.map((item) => (
                      <span key={`${dup}-${item}`} className="inline-flex items-center">
                        <span className="px-6">{item}</span>
                        <span aria-hidden="true" className="text-[#fffbf5]/50">
                          ·
                        </span>
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </GuideRail>
      </main>

      <SiteFooter />
    </div>
  );
}
