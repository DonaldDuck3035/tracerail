import type { Metadata } from "next";
import React from "react";
import { ArrowRight } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/cf/site-chrome";
import { CfLinkButton, Eyebrow, GuideRail, HalftoneBand } from "@/components/cf/primitives";
import { PricingClient } from "@/components/marketing/pricing-client";

export const metadata: Metadata = {
  title: "Pricing",
  description:
    "Transparent BDT and USD pricing for Bangladesh RMG exporters, buying houses, and vertically integrated enterprise groups preparing for EU ESPR 2027.",
};

export default function PricingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-100)] text-[var(--fg-100)]">
      <SiteHeader />

      <main className="flex-1">
        <GuideRail topSeam={false} bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-20">
          <div className="max-w-[780px]">
            <Eyebrow accent>Pricing · USD &amp; BDT</Eyebrow>
            <h1 className="mt-3 text-[2.5rem] sm:text-[3.75rem] font-medium leading-[0.99] tracking-[-0.03em] text-[var(--fg-200)]">
              Scale predictably
            </h1>
            <p className="mt-4 text-base sm:text-[1.125rem] leading-[1.45] text-[var(--fg-300)]">
              Simple annual plans billed to the Tier-1 exporter or buying house—never your small
              dyeing or washing suppliers. Pay via USD export LC or BDT bank transfer with zero
              surprise per-seat fees.
            </p>
          </div>
        </GuideRail>

        <HalftoneBand heightClass="h-8" />

        <GuideRail topSeam bottomSeam innerClassName="px-6 sm:px-10 py-14 sm:py-16">
          <PricingClient />
        </GuideRail>

        <HalftoneBand heightClass="h-8" />

        <GuideRail topSeam bottomSeam innerClassName="px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <div className="cf-orange-banner rounded-2xl px-6 sm:px-12 py-14 text-center">
            <div className="relative z-10 max-w-[680px] mx-auto">
              <h2 className="text-3xl sm:text-4xl font-medium tracking-[-0.025em] text-[#fffbf5]">
                Run a free gap audit on one live EU order.
              </h2>
              <p className="mt-3 text-base text-[#fffbf5]/90">
                Test the full workflow with seeded Gazipur supplier data before signing an annual
                contract.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                <CfLinkButton href="/auth?mode=demo" variant="inverted" size="lg">
                  Start Instant Demo
                  <ArrowRight className="h-4 w-4" />
                </CfLinkButton>
                <CfLinkButton
                  href="/platform"
                  variant="secondary"
                  size="lg"
                  className="border-[#fffbf5]/45 bg-[#151414]/20 text-[#fffbf5] hover:border-[#fffbf5] hover:bg-[#151414]/35 hover:text-[#fffbf5]"
                >
                  Inspect Architecture
                </CfLinkButton>
              </div>
            </div>
          </div>
        </GuideRail>
      </main>

      <SiteFooter />
    </div>
  );
}
