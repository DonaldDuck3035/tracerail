import type { Metadata } from "next";
import React from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/cf/site-chrome";
import { Eyebrow, GuideRail, HalftoneBand } from "@/components/cf/primitives";
import { StatusClient } from "@/components/marketing/status-client";

export const metadata: Metadata = {
  title: "System Status",
  description:
    "Live operational health, schema version, storage mode, and uptime telemetry for TraceRail API, OCR parser, supplier upload portal, and EU DPP registry.",
};

export default function StatusPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-100)] text-[var(--fg-100)]">
      <SiteHeader />

      <main className="flex-1">
        <GuideRail topSeam={false} bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-18">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="max-w-[740px]">
              <Eyebrow accent>Live Telemetry</Eyebrow>
              <h1 className="mt-3 text-[2.5rem] sm:text-[3.5rem] font-medium leading-[0.99] tracking-[-0.03em] text-[var(--fg-200)]">
                System status
              </h1>
              <p className="mt-4 text-base sm:text-[1.0625rem] leading-[1.45] text-[var(--fg-300)]">
                Real-time probe of <code className="font-mono text-sm">/api/health</code> covering
                ingestion, OCR extraction, public EU passports, and webhook delivery.
              </p>
            </div>
            <Link
              href="/api/health"
              className="inline-flex items-center gap-1.5 font-mono text-xs text-[var(--accent-100)] hover:underline whitespace-nowrap"
            >
              Raw JSON payload
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </GuideRail>

        <HalftoneBand heightClass="h-8" />

        <GuideRail topSeam bottomSeam innerClassName="px-6 sm:px-10 py-12 sm:py-16">
          <StatusClient />
        </GuideRail>
      </main>

      <SiteFooter />
    </div>
  );
}
