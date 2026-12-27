import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/cf/site-chrome";
import { Eyebrow, GuideRail } from "@/components/cf/primitives";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Commercial and platform terms governing TraceRail compliance workspaces, zero-login supplier uploads, EU DPP minting, and BDT/USD annual billing.",
};

const SECTIONS = [
  {
    num: "01",
    title: "Service Description & No Legal Certification Guarantee",
    body: "TraceRail provides software infrastructure to collect sub-tier compliance documents, extract structured metadata via OCR, monitor expiry rules, and format EU ESPR 2027 Digital Product Passports. TraceRail is not an accredited testing lab or certifying body (such as Control Union, Intertek, SGS, or Bureau Veritas). Customers remain responsible for verifying the authenticity of underlying supplier certificates.",
  },
  {
    num: "02",
    title: "Zero-Login Supplier Upload Links",
    body: "Each Tier-2 supplier portal link carries a scoped upload token. Customers agree to share those links exclusively with authorized representatives of the corresponding mill or factory. TraceRail may rate-limit or suspend any upload token exhibiting abuse, malformed payloads, or non-compliant file types.",
  },
  {
    num: "03",
    title: "Billing, Currency & Annual Contracts",
    bullets: [
      "Paid tiers (Factory, Buying House, Enterprise Group) are billed annually upfront in USD (export invoice / LC) or BDT (local bank transfer).",
      "Tier-2/3 sub-tier suppliers are never billed by TraceRail to upload certificates to a customer workspace.",
      "OCR scan and WhatsApp chase quotas reset per billing cycle; burst add-on packs may be activated separately.",
      "Test/sandbox webhook events simulated in the Billing Lab carry no real financial charge or credit.",
    ],
  },
  {
    num: "04",
    title: "Acceptable Use & Security Testing",
    body: "Users may not upload malicious executables, attempt cross-tenant access, bypass RBAC read-only auditor locks, or probe rate limits without written authorization. Suspected vulnerabilities should be reported responsibly to our security team.",
  },
  {
    num: "05",
    title: "Data Ownership & Termination",
    body: "You retain 100% ownership of your uploaded certificates, style records, supplier directories, and minted passport data. Upon cancellation or workspace soft-deletion, owners may export their complete dataset in JSON format prior to archival.",
  },
];

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-100)] text-[var(--fg-100)]">
      <SiteHeader />

      <main className="flex-1">
        <GuideRail topSeam={false} bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-18">
          <div className="max-w-[780px]">
            <Eyebrow accent>Legal · Terms of Service</Eyebrow>
            <h1 className="mt-3 text-[2.25rem] sm:text-[3.25rem] font-medium leading-[1.02] tracking-[-0.03em] text-[var(--fg-200)]">
              Terms of Service
            </h1>
            <p className="mt-4 font-mono text-xs text-[var(--fg-300)]">
              Effective Date: 1 January 2026 · Governing Jurisdiction: Dhaka, Bangladesh &amp; EU Contract Terms
            </p>
          </div>
        </GuideRail>

        <GuideRail topSeam={false} bottomSeam innerClassName="px-6 sm:px-10 py-12 sm:py-16">
          <div className="max-w-[780px] space-y-10">
            {SECTIONS.map((sec) => (
              <section
                key={sec.num}
                className="border-t border-dashed border-[var(--border-100)] pt-6 first:border-t-0 first:pt-0"
              >
                <div className="font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--accent-100)] tabular-nums">
                  Section {sec.num}
                </div>
                <h2 className="mt-2 text-xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
                  {sec.title}
                </h2>
                {sec.body && (
                  <p className="mt-3 text-sm sm:text-[15px] leading-relaxed text-[var(--fg-300)]">
                    {sec.body}
                  </p>
                )}
                {sec.bullets && (
                  <ul className="mt-3 space-y-2.5 text-sm sm:text-[15px] leading-relaxed text-[var(--fg-300)] list-disc pl-5">
                    {sec.bullets.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}
              </section>
            ))}

            <div className="rounded-sm border border-dashed border-[var(--border-100)] bg-[var(--bg-200)] p-6 text-sm text-[var(--fg-300)]">
              See also our{" "}
              <Link href="/legal/privacy" className="text-[var(--accent-100)] hover:underline">
                Privacy Policy
              </Link>
              ,{" "}
              <Link href="/legal/security" className="text-[var(--accent-100)] hover:underline">
                Security Policy
              </Link>
              , and{" "}
              <Link href="/pricing" className="text-[var(--accent-100)] hover:underline">
                Pricing Terms
              </Link>
              .
            </div>
          </div>
        </GuideRail>
      </main>

      <SiteFooter />
    </div>
  );
}
