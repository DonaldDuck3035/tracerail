import type { Metadata } from "next";
import React from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/cf/site-chrome";
import {
  CfLinkButton,
  Eyebrow,
  GuideRail,
  HalftoneBand,
} from "@/components/cf/primitives";
import {
  ArchitectureHighlights,
  PlatformCodeWorkbench,
  PlatformComparison,
  SecurityControlsGrid,
} from "@/components/marketing/platform-client";

export const metadata: Metadata = {
  title: "Platform & Architecture",
  description:
    "How TraceRail turns zero-login WhatsApp supplier uploads into SHA-256 verified EU ESPR 2027 Digital Product Passports with 16 production hardening controls.",
};

export default function PlatformPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-100)] text-[var(--fg-100)]">
      <SiteHeader />

      <main className="flex-1">
        {/* DARK DOT-MATRIX TECHNICAL HERO (modeled on cloudflare.com/products/workers/) */}
        <GuideRail topSeam={false} bottomSeam innerClassName="p-4 sm:p-6 lg:p-8">
          <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#151414] text-[#f0e3de] px-6 sm:px-12 py-16 sm:py-22">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 cf-dots text-white/[0.08]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 left-1/2 h-72 w-[680px] -translate-x-1/2 rounded-full bg-[#ff5e1f]/20 blur-[110px]"
            />

            <div className="relative z-10 mx-auto max-w-[920px] text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#ff5e1f]/40 bg-[#ff5e1f]/10 px-3.5 py-1 font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-[#ff7038]">
                Architecture · TraceRail Engine
              </div>

              <h1 className="mt-6 text-[2.35rem] sm:text-[3.5rem] lg:text-[4rem] font-medium leading-[0.99] tracking-[-0.03em] text-[#fffbf5]">
                From supplier phone photo to verified EU passport.
              </h1>

              <p className="mx-auto mt-5 max-w-[660px] text-base sm:text-[1.125rem] leading-[1.45] text-[#a3a3a3]">
                An edge-style compliance pipeline built for Bangladesh apparel exports. Zero-login
                uploads enter a hardened ingestion route, pass AI OCR and row-level isolation, and
                mint tamper-evident EU ESPR 2027 passports.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                <CfLinkButton href="/auth?mode=demo" variant="primary" size="lg">
                  Launch Control Tower
                  <ArrowRight className="h-4 w-4" />
                </CfLinkButton>
                <CfLinkButton
                  href="/passport/TR-2027-DNM-884"
                  variant="secondary"
                  size="lg"
                  className="border-white/20 text-[#fffbf5] hover:border-[#ff5e1f] hover:text-[#ff7038]"
                >
                  Inspect Live JSON-LD
                  <ArrowUpRight className="h-4 w-4" />
                </CfLinkButton>
              </div>
            </div>

            {/* Clean SVG routing diagram */}
            <div className="relative z-10 mt-14 mx-auto max-w-[980px] rounded-sm border border-white/10 bg-[#1a1a1a]/90 p-5 sm:p-7 overflow-x-auto">
              <svg
                viewBox="0 0 880 148"
                className="w-full min-w-[680px] h-auto"
                role="img"
                aria-label="TraceRail pipeline diagram from POST /upload/token to OCR to RLS Vault to DPP Passport"
              >
                <defs>
                  <marker
                    id="trArrow"
                    viewBox="0 0 10 10"
                    refX="8"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill="#ff5e1f" />
                  </marker>
                </defs>

                {/* Connectors */}
                <line
                  x1="192"
                  y1="74"
                  x2="240"
                  y2="74"
                  stroke="#ff5e1f"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  markerEnd="url(#trArrow)"
                />
                <line
                  x1="412"
                  y1="74"
                  x2="460"
                  y2="74"
                  stroke="#ff5e1f"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  markerEnd="url(#trArrow)"
                />
                <line
                  x1="632"
                  y1="74"
                  x2="680"
                  y2="74"
                  stroke="#ff5e1f"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                  markerEnd="url(#trArrow)"
                />

                {/* Node 1 */}
                <rect x="12" y="24" width="180" height="100" rx="4" fill="#151414" stroke="#ff5e1f" strokeWidth="1.5" />
                <text x="28" y="50" fill="#ff5e1f" fontSize="10" fontFamily="monospace" letterSpacing="1">
                  01 · INGEST
                </text>
                <text x="28" y="76" fill="#fffbf5" fontSize="13" fontWeight="600" fontFamily="monospace">
                  POST /upload/token
                </text>
                <text x="28" y="98" fill="#a3a3a3" fontSize="11" fontFamily="sans-serif">
                  Magic bytes · 5 MB cap
                </text>

                {/* Node 2 */}
                <rect x="242" y="24" width="170" height="100" rx="4" fill="#151414" stroke="rgba(240,227,222,0.22)" strokeWidth="1" />
                <text x="258" y="50" fill="#60a5fa" fontSize="10" fontFamily="monospace" letterSpacing="1">
                  02 · PARSE
                </text>
                <text x="258" y="76" fill="#fffbf5" fontSize="14" fontWeight="600" fontFamily="sans-serif">
                  AI Cert OCR
                </text>
                <text x="258" y="98" fill="#a3a3a3" fontSize="11" fontFamily="sans-serif">
                  GOTS · GRS · OEKO-TEX
                </text>

                {/* Node 3 */}
                <rect x="462" y="24" width="170" height="100" rx="4" fill="#151414" stroke="rgba(240,227,222,0.22)" strokeWidth="1" />
                <text x="478" y="50" fill="#fbbf24" fontSize="10" fontFamily="monospace" letterSpacing="1">
                  03 · ISOLATE
                </text>
                <text x="478" y="76" fill="#fffbf5" fontSize="14" fontWeight="600" fontFamily="sans-serif">
                  RLS Vault
                </text>
                <text x="478" y="98" fill="#a3a3a3" fontSize="11" fontFamily="sans-serif">
                  SHA-256 · orgId scope
                </text>

                {/* Node 4 */}
                <rect x="682" y="24" width="186" height="100" rx="4" fill="#151414" stroke="#10b981" strokeWidth="1.5" />
                <text x="698" y="50" fill="#34d399" fontSize="10" fontFamily="monospace" letterSpacing="1">
                  04 · MINT
                </text>
                <text x="698" y="76" fill="#fffbf5" fontSize="14" fontWeight="600" fontFamily="sans-serif">
                  EU 2027 DPP
                </text>
                <text x="698" y="98" fill="#a3a3a3" fontSize="11" fontFamily="sans-serif">
                  QR + ESPR JSON-LD
                </text>
              </svg>
            </div>
          </div>
        </GuideRail>

        <GuideRail topSeam={false} bottomSeam innerClassName="px-6 sm:px-10 py-10">
          <ArchitectureHighlights />
        </GuideRail>

        <HalftoneBand heightClass="h-10" />

        {/* INTERACTIVE COMPARISON */}
        <GuideRail topSeam bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-18">
          <div className="max-w-[740px] mb-8">
            <Eyebrow accent>Workflow Comparison</Eyebrow>
            <h2 className="mt-2.5 text-3xl sm:text-4xl font-medium tracking-[-0.025em] text-[var(--fg-200)]">
              Why exporters leave Excel behind.
            </h2>
          </div>
          <PlatformComparison />
        </GuideRail>

        <HalftoneBand heightClass="h-10" />

        {/* ESPR JSON-LD CODE EDITOR + INTERACTIVE BINDING SELECTOR */}
        <GuideRail id="espr" topSeam bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-20">
          <div className="max-w-[760px] mb-10">
            <Eyebrow accent>EU ESPR 2027 Specification</Eyebrow>
            <h2 className="mt-2.5 text-3xl sm:text-[2.75rem] font-medium leading-[1.02] tracking-[-0.025em] text-[var(--fg-200)]">
              One structured passport, ready for customs &amp; auditors.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[var(--fg-300)]">
              In plain terms, the EU&apos;s Ecodesign for Sustainable Products Regulation (ESPR)
              asks clothing brands to attach digital proof—who dyed the fabric, which chemical
              rules passed, and how much water was used. Inspect the exact JSON-LD, schema, and
              webhook code powering TraceRail below.
            </p>
          </div>
          <PlatformCodeWorkbench />
        </GuideRail>

        <HalftoneBand heightClass="h-10" />

        {/* SECURITY HARDENING (8 + 8 = 16 CONTROLS) */}
        <GuideRail id="security" topSeam bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div className="max-w-[720px]">
              <Eyebrow accent>Production Hardening</Eyebrow>
              <h2 className="mt-2.5 text-3xl sm:text-4xl font-medium tracking-[-0.025em] text-[var(--fg-200)]">
                16 security controls built into every request.
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--fg-300)]">
                From magic-byte upload inspection to timing-safe HMAC webhook verification, every
                boundary protects factory trade secrets and buyer audit integrity.
              </p>
            </div>
            <CfLinkButton href="/legal/security" variant="secondary" size="sm">
              Read Security Policy
              <ArrowRight className="h-3.5 w-3.5" />
            </CfLinkButton>
          </div>
          <SecurityControlsGrid />
        </GuideRail>
      </main>

      <SiteFooter />
    </div>
  );
}
