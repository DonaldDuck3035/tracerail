import React from "react";
import Link from "next/link";
import { ArrowLeft, Compass, FileCheck2, UploadCloud } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/cf/site-chrome";
import { CfLinkButton, Eyebrow, GuideRail, HalftoneBand } from "@/components/cf/primitives";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-100)] text-[var(--fg-100)]">
      <SiteHeader />
      <main className="flex-1 py-8 sm:py-12">
        <GuideRail topSeam bottomSeam innerClassName="px-6 py-16 sm:px-12 sm:py-24">
          <div className="mx-auto max-w-[680px] text-center">
            <Eyebrow accent className="justify-center">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-100)]" />
              HTTP 404 · Route Not Found
            </Eyebrow>
            <div className="mt-5 font-mono text-[64px] sm:text-[96px] font-medium leading-none tracking-[-0.04em] text-[var(--fg-200)] tabular-nums">
              404
            </div>
            <h1 className="mt-4 text-[28px] sm:text-[40px] font-medium leading-[1.05] tracking-[-0.025em] text-[var(--fg-200)]">
              This passport or upload rail does not exist.
            </h1>
            <p className="mx-auto mt-4 max-w-[520px] text-sm sm:text-base leading-relaxed text-[var(--fg-300)]">
              The link may have expired, been revoked by the exporter, or mistyped. Jump back into
              TraceRail using one of the verified entry points below.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <CfLinkButton href="/" variant="primary" size="lg">
                <ArrowLeft className="h-4 w-4" />
                Back to home
              </CfLinkButton>
              <CfLinkButton href="/dashboard" variant="secondary" size="lg">
                Open Control Tower
              </CfLinkButton>
            </div>
          </div>

          <div className="mx-auto mt-14 grid max-w-[880px] grid-cols-1 gap-px overflow-hidden rounded-sm border border-[var(--border-100)] bg-[var(--border-100)] sm:grid-cols-3">
            <Link
              href="/passport/TR-2027-DNM-884"
              className="group bg-[var(--bg-100)] p-5 transition-colors hover:bg-[var(--bg-200)]"
            >
              <FileCheck2 className="h-4 w-4 text-[var(--accent-100)]" />
              <div className="mt-3 text-sm font-medium text-[var(--fg-200)] group-hover:text-[var(--accent-100)]">
                Live EU Passport
              </div>
              <div className="mt-1 font-mono text-[11px] text-[var(--fg-300)]">
                /passport/TR-2027-DNM-884
              </div>
            </Link>
            <Link
              href="/upload/demo-gazipur-dyeing"
              className="group bg-[var(--bg-100)] p-5 transition-colors hover:bg-[var(--bg-200)]"
            >
              <UploadCloud className="h-4 w-4 text-[var(--accent-100)]" />
              <div className="mt-3 text-sm font-medium text-[var(--fg-200)] group-hover:text-[var(--accent-100)]">
                Tier-2 Supplier Portal
              </div>
              <div className="mt-1 font-mono text-[11px] text-[var(--fg-300)]">
                /upload/demo-gazipur-dyeing
              </div>
            </Link>
            <Link
              href="/status"
              className="group bg-[var(--bg-100)] p-5 transition-colors hover:bg-[var(--bg-200)]"
            >
              <Compass className="h-4 w-4 text-[var(--accent-100)]" />
              <div className="mt-3 text-sm font-medium text-[var(--fg-200)] group-hover:text-[var(--accent-100)]">
                System Status
              </div>
              <div className="mt-1 font-mono text-[11px] text-[var(--fg-300)]">/status</div>
            </Link>
          </div>
        </GuideRail>
        <HalftoneBand heightClass="h-10" />
      </main>
      <SiteFooter />
    </div>
  );
}
