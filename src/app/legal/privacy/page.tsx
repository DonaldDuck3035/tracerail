import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { SiteFooter, SiteHeader } from "@/components/cf/site-chrome";
import { Eyebrow, GuideRail } from "@/components/cf/primitives";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "How TraceRail collects, isolates, and protects factory compliance data for Bangladesh RMG exporters and European Union GDPR requirements.",
};

const SECTIONS = [
  {
    num: "01",
    title: "Scope & Roles (BD Exporters + EU GDPR)",
    body: "TraceRail acts as a Data Processor on behalf of Tier-1 apparel exporters, buying houses, and enterprise groups (Data Controllers) operating in Bangladesh and exporting to the European Union. Public Digital Product Passport pages expose only shipment-level compliance proofs explicitly published by the exporter—never private supplier phone numbers, invoices, or internal audit remarks.",
  },
  {
    num: "02",
    title: "Information We Collect",
    bullets: [
      "Account metadata: operator name, work email, role, organization name, city, and BGMEA identifier.",
      "Sub-tier supplier contact info: mill name (English & Bangla), contact person, and WhatsApp number used strictly for certificate upload reminders.",
      "Uploaded compliance artifacts: GOTS, GRS, RCS, OEKO-TEX, ZDHC MRSL, ISO-14001 certificates, utility logs, and extracted OCR metadata.",
      "Operational logs: append-only audit trail events (actor, role, action, timestamp, IP) and webhook delivery records.",
    ],
  },
  {
    num: "03",
    title: "Legal Basis & Purpose Limitation",
    body: "Processing is conducted strictly to fulfill contractual compliance workflows (EU ESPR 2027 Digital Product Passports, buyer due-diligence audits, and expiry monitoring) and legal obligations under GDPR Article 6(1)(b) and 6(1)(f). We never sell, rent, or train public advertising models on factory pricing, buyer PO volumes, or certificate documents.",
  },
  {
    num: "04",
    title: "Cross-Border Transfers & Retention",
    body: "Data collected from Gazipur, Savar, Narayanganj, and Chattogram facilities is transmitted securely to support EU retail verification (e.g., Rotterdam customs and buyer audit desks). Compliance records are retained for the active contract term plus applicable EU audit archival requirements, unless deleted or exported earlier by the organization owner.",
  },
  {
    num: "05",
    title: "Your Rights: Export & Soft Deletion",
    body: "Under GDPR Articles 15–20, organization owners and admins may download a complete JSON copy of their workspace at any time from Settings. Organization owners may trigger account soft-deletion from the Danger Zone, revoking active sessions while preserving tamper-evident integrity logs only as required by law.",
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-100)] text-[var(--fg-100)]">
      <SiteHeader />

      <main className="flex-1">
        <GuideRail topSeam={false} bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-18">
          <div className="max-w-[780px]">
            <Eyebrow accent>Legal · Privacy Policy</Eyebrow>
            <h1 className="mt-3 text-[2.25rem] sm:text-[3.25rem] font-medium leading-[1.02] tracking-[-0.03em] text-[var(--fg-200)]">
              Privacy Policy
            </h1>
            <p className="mt-4 font-mono text-xs text-[var(--fg-300)]">
              Effective Date: 1 January 2026 · Aligned with EU GDPR &amp; Bangladesh Export Ops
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
              Questions regarding GDPR data requests or supplier privacy? Email{" "}
              <span className="font-mono text-[var(--fg-100)]">privacy@tracerail.bd</span> or review
              our{" "}
              <Link href="/legal/security" className="text-[var(--accent-100)] hover:underline">
                Security Policy
              </Link>{" "}
              and{" "}
              <Link href="/legal/terms" className="text-[var(--accent-100)] hover:underline">
                Terms of Service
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
