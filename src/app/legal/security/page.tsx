import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { ArrowRight, Lock, ShieldCheck } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/cf/site-chrome";
import { CfLinkButton, Eyebrow, GuideRail, StatusPill } from "@/components/cf/primitives";

export const metadata: Metadata = {
  title: "Security & Data Export",
  description:
    "Overview of TraceRail security architecture, 16 production hardening controls, upload sanitization, HMAC webhook verification, and GDPR data portability.",
};

const CONTROL_GROUPS = [
  {
    title: "Authentication, Sessions & RBAC",
    items: [
      { label: "Password Storage", value: "Per-user salted scrypt + timing-safe compare" },
      { label: "Session Cookies", value: "Signed JWT via jose (HttpOnly, SameSite=Lax)" },
      { label: "Password Reset", value: "SHA-256 hashed 15-minute single-use tokens" },
      { label: "Role Isolation", value: "owner / admin / member / read-only auditor" },
    ],
  },
  {
    title: "Tenant Isolation & Upload Safety",
    items: [
      { label: "Row-Level Isolation", value: "Mandatory withOrgScope(session.orgId)" },
      { label: "Supplier Drop Links", value: "Scoped public tokens; zero secret leakage" },
      { label: "File Validation", value: "MIME allow-list + magic-byte checks (5 MB max)" },
      { label: "Document Proof", value: "SHA-256 digest stored per certificate & passport" },
    ],
  },
  {
    title: "Transport, Abuse & Webhooks",
    items: [
      { label: "HTTP Security Headers", value: "CSP, X-Frame-Options: DENY, nosniff, Referrer-Policy" },
      { label: "CSRF Defense", value: "Same-origin validation on state-changing routes" },
      { label: "Rate Limiting", value: "Sliding-window buckets returning 429 + Retry-After" },
      { label: "Webhook Signatures", value: "HMAC-SHA256 + 10-min replay guard + Idempotency-Key" },
    ],
  },
];

export default function SecurityPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-100)] text-[var(--fg-100)]">
      <SiteHeader />

      <main className="flex-1">
        <GuideRail topSeam={false} bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-18">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-[760px]">
              <Eyebrow accent>Legal · Security &amp; Trust</Eyebrow>
              <h1 className="mt-3 text-[2.25rem] sm:text-[3.25rem] font-medium leading-[1.02] tracking-[-0.03em] text-[var(--fg-200)]">
                Security &amp; Data Portability
              </h1>
              <p className="mt-4 text-base sm:text-[1.0625rem] leading-[1.45] text-[var(--fg-300)]">
                TraceRail protects sensitive factory certificates, EU buyer PO numbers, and
                sub-tier supplier records with defense-in-depth controls enforced at the edge and
                API layer.
              </p>
            </div>
            <StatusPill tone="success">
              <ShieldCheck className="h-3.5 w-3.5" />
              16 Controls Active
            </StatusPill>
          </div>
        </GuideRail>

        <GuideRail topSeam={false} bottomSeam innerClassName="px-6 sm:px-10 py-12 sm:py-16 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {CONTROL_GROUPS.map((group) => (
              <div
                key={group.title}
                className="rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)] p-6 space-y-5"
              >
                <div className="inline-flex items-center gap-2">
                  <Lock className="h-4 w-4 text-[var(--accent-100)]" />
                  <h2 className="text-base font-medium text-[var(--fg-200)]">{group.title}</h2>
                </div>
                <dl className="space-y-3.5">
                  {group.items.map((item) => (
                    <div
                      key={item.label}
                      className="border-t border-dashed border-[var(--border-100)] pt-3"
                    >
                      <dt className="font-mono text-[10px] uppercase tracking-[0.08em] text-[var(--fg-300)]">
                        {item.label}
                      </dt>
                      <dd className="mt-1 text-sm text-[var(--fg-100)]">{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ))}
          </div>

          <div className="rounded-sm border border-dashed border-[var(--border-100)] bg-[var(--bg-200)] p-7 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div className="max-w-[620px]">
              <Eyebrow accent>Responsible Disclosure &amp; Data Export</Eyebrow>
              <h2 className="mt-2 text-2xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
                Export your entire workspace anytime.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--fg-300)]">
                Organization owners and admins can download a full JSON backup via{" "}
                <code className="font-mono text-xs text-[var(--fg-100)]">/api/account?export=json</code>
                . Report security findings directly to{" "}
                <span className="font-mono text-[var(--fg-100)]">security@tracerail.bd</span>.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <CfLinkButton href="/platform#security" variant="primary" size="md">
                Inspect Full Checklist
                <ArrowRight className="h-4 w-4" />
              </CfLinkButton>
              <Link
                href="/status"
                className="inline-flex h-[42px] items-center rounded-full border border-[var(--border-100)] px-5 text-sm font-medium text-[var(--fg-100)] hover:border-[var(--accent-100)] hover:text-[var(--accent-100)] transition-colors"
              >
                Live Status
              </Link>
            </div>
          </div>
        </GuideRail>
      </main>

      <SiteFooter />
    </div>
  );
}
