"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, Globe, Menu, X } from "lucide-react";
import { BrandLogo, CfLinkButton } from "./primitives";
import { ThemeSwitcher } from "./theme-provider";
import { useAuth } from "./auth-provider";
import { cn } from "@/lib/utils";

const MEGA_COLUMNS = [
  {
    header: "Passport Engine",
    items: [
      { title: "EU DPP 2027 Minting", desc: "One-click ESPR JSON-LD + QR packs", href: "/platform" },
      { title: "Public Passport Viewer", desc: "Live demo: TR-2027-DNM-884", href: "/passport/TR-2027-DNM-884" },
      { title: "SHA-256 Proof Chain", desc: "Tamper-evident audit digest", href: "/platform#security" },
    ],
  },
  {
    header: "Sub-Tier Capture",
    items: [
      { title: "Zero-Login Supplier Portal", desc: "Live Bangla/English drop link", href: "/upload/demo-gazipur-dyeing" },
      { title: "WhatsApp Chase Bot", desc: "Auto-remind expiring factories", href: "/dashboard/suppliers" },
      { title: "AI Certificate OCR", desc: "GOTS, GRS, OEKO-TEX, ZDHC", href: "/dashboard/certificates" },
    ],
  },
  {
    header: "Buyer Workflows",
    items: [
      { title: "Tier-1 Control Tower", desc: "Shipment-block risk radar", href: "/dashboard" },
      { title: "Style & PO Compliance", desc: "Map H&M / Inditex orders", href: "/dashboard/styles" },
      { title: "Read-Only Auditor View", desc: "Role-locked EU buyer review", href: "/auth" },
    ],
  },
  {
    header: "Trust & Operations",
    items: [
      { title: "Billing & Webhook Lab", desc: "Test HMAC-SHA256 edge cases", href: "/dashboard/billing" },
      { title: "Audit Log Stream", desc: "Append-only actor history", href: "/dashboard/audit-logs" },
      { title: "System Status", desc: "Live /api/health & uptime", href: "/status" },
    ],
  },
];

export function SiteHeader() {
  const { user } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [megaOpen, setMegaOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 120);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="sticky top-0 z-50 w-full">
      <div
        className={cn(
          "transition-all duration-200 border-b",
          scrolled
            ? "bg-[var(--bg-100)]/90 backdrop-blur-md border-[var(--border-100)]"
            : "bg-[var(--bg-100)] border-[var(--border-100)]"
        )}
      >
        <div className="mx-auto flex h-[72px] max-w-[1265px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center" onClick={() => setMegaOpen(false)}>
            <BrandLogo />
          </Link>

          {/* Center nav collapses subtly on scroll like Cloudflare */}
          <nav
            aria-label="Primary"
            className={cn(
              "hidden md:flex items-center gap-1 transition-opacity duration-200",
              scrolled ? "opacity-0 pointer-events-none lg:opacity-100 lg:pointer-events-auto" : "opacity-100"
            )}
          >
            <button
              type="button"
              onClick={() => setMegaOpen((o) => !o)}
              aria-expanded={megaOpen}
              className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-sm font-medium text-[var(--fg-100)] hover:bg-[var(--bg-300)] transition-colors cursor-pointer"
            >
              Platform
              <ChevronDown
                className={cn("h-3.5 w-3.5 transition-transform", megaOpen && "rotate-180")}
              />
            </button>
            <Link
              href="/passport/TR-2027-DNM-884"
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-[var(--fg-100)] hover:bg-[var(--bg-300)] transition-colors"
            >
              Live Passport
            </Link>
            <Link
              href="/upload/demo-gazipur-dyeing"
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-[var(--fg-100)] hover:bg-[var(--bg-300)] transition-colors"
            >
              Supplier Portal
            </Link>
            <Link
              href="/pricing"
              className="rounded-full px-3.5 py-1.5 text-sm font-medium text-[var(--fg-100)] hover:bg-[var(--bg-300)] transition-colors"
            >
              Pricing
            </Link>
          </nav>

          {/* Right utility cluster */}
          <div className="flex items-center gap-2.5">
            {!scrolled && (
              <Link
                href="/status"
                className="hidden xl:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-mono text-[var(--fg-300)] hover:text-[var(--fg-100)] transition-colors"
              >
                <Globe className="h-3.5 w-3.5 text-emerald-500" />
                BD / EU
              </Link>
            )}
            {user ? (
              <CfLinkButton href="/dashboard" variant="primary" size="sm" className="h-[38px] px-4 text-sm">
                Open Console
                <ArrowRight className="h-3.5 w-3.5" />
              </CfLinkButton>
            ) : (
              <>
                <Link
                  href="/auth"
                  className={cn(
                    "hidden sm:inline-flex rounded-full px-3 py-1.5 text-sm font-medium text-[var(--fg-100)] hover:bg-[var(--bg-300)] transition-colors",
                    scrolled && "hidden md:inline-flex"
                  )}
                >
                  Login
                </Link>
                <CfLinkButton href="/auth?mode=demo" variant="primary" size="sm" className="h-[38px] px-4 text-sm">
                  Start building
                </CfLinkButton>
              </>
            )}

            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileOpen((o) => !o)}
              className="inline-flex md:hidden h-9 w-9 items-center justify-center rounded-full border border-[var(--border-100)] text-[var(--fg-100)]"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Desktop 4-column Mega Menu */}
      {megaOpen && (
        <div
          onMouseLeave={() => setMegaOpen(false)}
          className="hidden md:block absolute left-0 right-0 border-b border-[var(--border-100)] bg-[var(--bg-100)]/98 backdrop-blur-xl shadow-2xl"
        >
          <div className="mx-auto max-w-[1265px] px-8 py-8">
            <div className="grid grid-cols-4 divide-x divide-[var(--border-100)]">
              {MEGA_COLUMNS.map((col) => (
                <div key={col.header} className="px-6 first:pl-0 last:pr-0">
                  <div className="mb-3.5 text-xs font-medium text-[var(--fg-300)]">
                    {col.header}
                  </div>
                  <ul className="space-y-4">
                    {col.items.map((item) => (
                      <li key={item.href + item.title}>
                        <Link
                          href={item.href}
                          onClick={() => setMegaOpen(false)}
                          className="group block"
                        >
                          <div className="text-sm font-medium text-[var(--fg-200)] group-hover:text-[var(--accent-100)] transition-colors">
                            {item.title}
                          </div>
                          <div className="mt-0.5 text-xs text-[var(--fg-300)]">{item.desc}</div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="mt-7 flex items-center justify-between border-t border-dashed border-[var(--border-100)] pt-5">
              <span className="font-mono text-xs text-[var(--fg-300)]">
                Built for Bangladesh RMG exporters preparing for EU ESPR 2027 mandates
              </span>
              <Link
                href="/platform"
                onClick={() => setMegaOpen(false)}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--accent-100)] hover:underline"
              >
                Explore full architecture
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-b border-[var(--border-100)] bg-[var(--bg-100)] px-4 py-5 space-y-3">
          {[
            { label: "Platform & Architecture", href: "/platform" },
            { label: "Pricing (BDT / USD)", href: "/pricing" },
            { label: "Live Passport Demo", href: "/passport/TR-2027-DNM-884" },
            { label: "Tier-2 Supplier Portal (বাংলা)", href: "/upload/demo-gazipur-dyeing" },
            { label: "System Status", href: "/status" },
            { label: "Login / Instant Demo", href: "/auth" },
          ].map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setMobileOpen(false)}
              className="block rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] px-4 py-2.5 text-sm font-medium text-[var(--fg-100)]"
            >
              {link.label}
            </Link>
          ))}
        </div>
      )}
    </header>
  );
}

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Overview", href: "/" },
      { label: "Platform & Architecture", href: "/platform" },
      { label: "Pricing (BDT / USD)", href: "/pricing" },
      { label: "Live EU Passport", href: "/passport/TR-2027-DNM-884" },
    ],
  },
  {
    title: "Workflows",
    links: [
      { label: "Tier-2 Supplier Portal", href: "/upload/demo-gazipur-dyeing" },
      { label: "Control Tower Console", href: "/dashboard" },
      { label: "Billing & Webhook Lab", href: "/dashboard/billing" },
      { label: "Audit Log Stream", href: "/dashboard/audit-logs" },
    ],
  },
  {
    title: "Operations",
    links: [
      { label: "System Status", href: "/status" },
      { label: "API Health Check", href: "/api/health" },
      { label: "Sign In / Demo Access", href: "/auth" },
      { label: "Security Architecture", href: "/legal/security" },
    ],
  },
  {
    title: "Legal & Compliance",
    links: [
      { label: "Privacy Policy", href: "/legal/privacy" },
      { label: "Terms of Service", href: "/legal/terms" },
      { label: "Security & Data Export", href: "/legal/security" },
      { label: "EU ESPR 2027 Guide", href: "/platform#espr" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="w-full px-3 sm:px-5 lg:px-8 mt-8">
      <div className="mx-auto max-w-[1265px] border-x border-t border-dashed border-[var(--border-100)] px-6 sm:px-10 py-14">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-10">
          <div className="col-span-2 md:col-span-1 space-y-4">
            <Link href="/">
              <BrandLogo />
            </Link>
            <p className="text-xs leading-relaxed text-[var(--fg-300)]">
              EU Digital Product Passport &amp; sub-tier compliance infrastructure built for
              Bangladesh apparel exporters.
            </p>
            <div className="font-mono text-[11px] text-[var(--fg-300)]">
              Dhaka · Gazipur · Rotterdam
            </div>
          </div>

          {FOOTER_COLUMNS.map((col) => (
            <div key={col.title}>
              <div className="mb-3.5 text-xs font-medium text-[var(--fg-300)]">
                {col.title}
              </div>
              <ul className="space-y-2.5">
                {col.links.map((link) => (
                  <li key={link.href + link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-[var(--fg-300)] hover:text-[var(--fg-100)] transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border-t border-dashed border-[var(--border-100)] pt-6">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--fg-300)]">
            <span>© {new Date().getFullYear()} TraceRail BD</span>
            <Link href="/legal/privacy" className="hover:text-[var(--fg-100)]">
              Privacy
            </Link>
            <Link href="/legal/terms" className="hover:text-[var(--fg-100)]">
              Terms
            </Link>
            <Link href="/legal/security" className="hover:text-[var(--fg-100)]">
              Security
            </Link>
            <Link href="/status" className="hover:text-[var(--fg-100)]">
              Status
            </Link>
          </div>
          <ThemeSwitcher />
        </div>
      </div>
    </footer>
  );
}
