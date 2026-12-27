"use client";

import React, { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { SiteFooter, SiteHeader } from "@/components/cf/site-chrome";
import {
  CfButton,
  CfLinkButton,
  Eyebrow,
  GuideRail,
} from "@/components/cf/primitives";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("TraceRail route error:", error);
  }, [error]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-100)] text-[var(--fg-100)]">
      <SiteHeader />
      <main className="flex-1 py-10 sm:py-16">
        <GuideRail topSeam bottomSeam innerClassName="px-6 py-16 sm:px-12 sm:py-24">
          <div className="mx-auto max-w-[640px] text-center">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-sm border border-red-500/35 bg-red-500/10 text-red-500">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="mt-5">
              <Eyebrow className="justify-center text-red-500">
                HTTP 500 · Runtime Exception
              </Eyebrow>
            </div>
            <h1 className="mt-3 text-[28px] sm:text-[40px] font-medium leading-[1.05] tracking-[-0.025em] text-[var(--fg-200)]">
              Something interrupted this request.
            </h1>
            <p className="mx-auto mt-4 max-w-[500px] text-sm sm:text-base leading-relaxed text-[var(--fg-300)]">
              Your certificates and passport proofs are unaffected. Try reloading this route or
              return to the main overview.
            </p>
            {error?.digest && (
              <div className="mt-5 inline-flex items-center gap-2 rounded-sm border border-[var(--border-100)] bg-[var(--bg-content)] px-3 py-1.5 font-mono text-[11px] text-[var(--fg-300)]">
                Digest: <span className="text-[var(--fg-100)]">{error.digest}</span>
              </div>
            )}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <CfButton type="button" variant="primary" size="lg" onClick={() => reset()}>
                <RotateCcw className="h-4 w-4" />
                Try again
              </CfButton>
              <CfLinkButton href="/" variant="secondary" size="lg">
                Return home
              </CfLinkButton>
            </div>
          </div>
        </GuideRail>
      </main>
      <SiteFooter />
    </div>
  );
}
