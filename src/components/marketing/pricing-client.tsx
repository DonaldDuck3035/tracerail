"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, ChevronDown, Minus } from "lucide-react";
import { CfButton, CfLinkButton, Eyebrow, PillTabs, StatusPill } from "@/components/cf/primitives";
import { cn, formatCurrency } from "@/lib/utils";

type PricingCategory = "exporters" | "buying_houses" | "enterprise";

interface TierDef {
  id: string;
  name: string;
  badge?: string;
  usd: Record<PricingCategory, number>;
  bdt: Record<PricingCategory, number>;
  desc: string;
  ctaLabel: string;
  href: string;
  highlighted?: boolean;
  bullets: string[];
}

const TIERS: TierDef[] = [
  {
    id: "pilot",
    name: "Pilot",
    usd: { exporters: 0, buying_houses: 0, enterprise: 0 },
    bdt: { exporters: 0, buying_houses: 0, enterprise: 0 },
    desc: "Validate 1 live EU buyer order and collect sample Tier-2 certificates over WhatsApp.",
    ctaLabel: "Start free pilot",
    href: "/auth?mode=demo",
    bullets: [
      "Up to 5 Tier-2 supplier links",
      "50 AI OCR certificate scans / mo",
      "1 public EU ESPR 2027 QR passport",
      "Bangla & English upload portal",
      "Community docs & email support",
    ],
  },
  {
    id: "factory",
    name: "Factory",
    badge: "Most Popular",
    usd: { exporters: 550, buying_houses: 690, enterprise: 850 },
    bdt: { exporters: 66000, buying_houses: 82800, enterprise: 102000 },
    desc: "Core compliance control tower for RMG factories supplying H&M, Inditex, or Nordic brands.",
    ctaLabel: "Start 14-day trial",
    href: "/auth?mode=demo",
    highlighted: true,
    bullets: [
      "Up to 50 linked Tier-2/3 mills",
      "1,000 AI OCR scans / month",
      "500 WhatsApp chase messages / mo",
      "Unlimited EU ESPR 2027 passports",
      "Expiry & chemical block radar",
      "Read-only EU auditor seats",
    ],
  },
  {
    id: "buying_house",
    name: "Buying House",
    usd: { exporters: 1200, buying_houses: 1200, enterprise: 1450 },
    bdt: { exporters: 144000, buying_houses: 144000, enterprise: 174000 },
    desc: "Coordinate multi-factory compliance desks across Banani, Gulshan, and Uttara.",
    ctaLabel: "Open console demo",
    href: "/auth?mode=demo",
    bullets: [
      "Up to 150 partner factories",
      "5,000 AI OCR scans / month",
      "Multi-buyer PO rulepacks",
      "HMAC-SHA256 webhook relay",
      "Co-branded DPP dossier exports",
      "Priority Dhaka WhatsApp support",
    ],
  },
  {
    id: "enterprise",
    name: "Enterprise Group",
    badge: "Custom SLA",
    usd: { exporters: 2400, buying_houses: 2800, enterprise: 3200 },
    bdt: { exporters: 288000, buying_houses: 336000, enterprise: 384000 },
    desc: "Vertically integrated spinning, dyeing & apparel groups with multi-entity governance.",
    ctaLabel: "Launch demo / contact",
    href: "/auth?mode=demo",
    bullets: [
      "Unlimited legal factory entities",
      "Unlimited OCR & WhatsApp chases",
      "Custom ERP / SAP / PLM API sync",
      "Dedicated compliance CSM in BD",
      "Annual USD export LC or BDT bank invoice",
      "99.9% uptime SLA & audit review",
    ],
  },
];

interface MatrixRow {
  label: string;
  values: (boolean | string)[];
}

interface MatrixGroup {
  id: string;
  title: string;
  rows: MatrixRow[];
}

const MATRIX_GROUPS: MatrixGroup[] = [
  {
    id: "capture",
    title: "Supplier Capture & WhatsApp Automation",
    rows: [
      { label: "Linked Tier-2 / Tier-3 factories", values: ["5", "50", "150", "Unlimited"] },
      { label: "Zero-login Bangla / English portal", values: [true, true, true, true] },
      { label: "Automated WhatsApp chase reminders", values: ["Manual", "500 / mo", "2,500 / mo", "Unlimited"] },
      { label: "AI OCR certificate & utility extraction", values: ["50 / mo", "1,000 / mo", "5,000 / mo", "Unlimited"] },
      { label: "Magic-byte & MIME file sanitization", values: [true, true, true, true] },
    ],
  },
  {
    id: "passports",
    title: "EU ESPR 2027 Passports & Buyer Proof",
    rows: [
      { label: "Public QR passport pages", values: ["1 active", "Unlimited", "Unlimited", "White-label"] },
      { label: "ESPR JSON-LD structured export", values: [true, true, true, true] },
      { label: "SHA-256 chain-of-custody proof hash", values: [true, true, true, true] },
      { label: "30-day expiry & chemical firewall", values: [true, true, true, true] },
      { label: "Custom buyer-specific rulepacks", values: [false, false, true, true] },
    ],
  },
  {
    id: "security",
    title: "Security, RBAC & Audit Readiness",
    rows: [
      { label: "Row-level tenant isolation (RLS)", values: [true, true, true, true] },
      { label: "Role-based access (Owner / Admin / Auditor)", values: [true, true, true, true] },
      { label: "Append-only compliance audit log", values: ["7 days", "1 year", "3 years", "7 years"] },
      { label: "1-click full JSON workspace export", values: [true, true, true, true] },
      { label: "HMAC-SHA256 webhook event delivery", values: [false, true, true, true] },
    ],
  },
  {
    id: "billing",
    title: "Billing, Support & Onboarding",
    rows: [
      { label: "Annual USD export invoice / LC", values: [false, true, true, true] },
      { label: "BDT bank transfer & VAT invoice", values: [false, true, true, true] },
      { label: "Test / Live webhook lab", values: [true, true, true, true] },
      { label: "Onboarding SLA", values: ["Self-serve", "3 days", "48 hours", "Dedicated CSM"] },
    ],
  },
];

const ADD_ONS = [
  {
    title: "Chattogram Demurrage Alerts",
    desc: "AIS vessel tracking plus 72/48/24-hour WhatsApp alerts before container free-days expire at Chattogram or Mongla port.",
    usd: 250,
    bdt: 30000,
    unit: "/mo",
    href: "/dashboard/billing",
  },
  {
    title: "Dedicated Audit Consultant",
    desc: "A Dhaka-based compliance specialist verifies your first 25 Tier-2 scope certificates and pre-clears buyer audit folders.",
    usd: 600,
    bdt: 72000,
    unit: "/mo",
    href: "/auth?mode=demo",
  },
  {
    title: "Extra 1,000 OCR Scans",
    desc: "Burst capacity for peak European autumn/winter sampling windows and bulk utility ledger ingestion.",
    usd: 45,
    bdt: 5400,
    unit: "/pack",
    href: "/dashboard/billing",
  },
  {
    title: "Boiler & Plant CMMS",
    desc: "Track boiler, ETP, and generator maintenance logs so energy-efficiency claims hold up under ESPR audits.",
    usd: 320,
    bdt: 38400,
    unit: "/mo",
    href: "/platform",
  },
  {
    title: "Multi-Buyer Audit Rooms",
    desc: "Dedicated, watermarked read-only views scoped to specific PO numbers for H&M, Inditex, or Bestseller teams.",
    usd: 190,
    bdt: 22800,
    unit: "/mo",
    href: "/dashboard/settings",
  },
  {
    title: "Custom ERP / PLM Sync",
    desc: "Bi-directional style master, PO quantity, and shipment-date sync with SAP, Oracle NetSuite, or legacy FoxPro exports.",
    usd: 480,
    bdt: 57600,
    unit: "/mo",
    href: "/platform",
  },
];

const CATEGORY_NOTES: Record<PricingCategory, string> = {
  exporters: "Pricing tailored for single-group RMG exporters in Gazipur, Savar, Narayanganj, and Chattogram.",
  buying_houses: "Multi-vendor compliance pricing for buying houses managing 20–200 partner factories.",
  enterprise: "Group-level licensing with annual USD export LC or BDT bank transfer invoicing.",
};

export function PricingClient() {
  const [category, setCategory] = useState<PricingCategory>("exporters");
  const [currency, setCurrency] = useState<"USD" | "BDT">("USD");
  const [openGroups, setOpenGroups] = useState<string[]>(["capture", "passports"]);

  const allExpanded = openGroups.length === MATRIX_GROUPS.length;

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    setOpenGroups(allExpanded ? [] : MATRIX_GROUPS.map((g) => g.id));
  };

  return (
    <div className="space-y-16">
      {/* Controls bar */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <PillTabs<PricingCategory>
            value={category}
            onChange={setCategory}
            tabs={[
              { id: "exporters", label: "Tier-1 Exporters" },
              { id: "buying_houses", label: "Buying Houses" },
              { id: "enterprise", label: "Enterprise Groups" },
            ]}
          />

          <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border-100)] bg-[var(--bg-100)] p-1">
            {(["USD", "BDT"] as const).map((curr) => (
              <button
                key={curr}
                type="button"
                onClick={() => setCurrency(curr)}
                className={cn(
                  "rounded-full px-4 py-1.5 font-mono text-xs font-medium transition-colors cursor-pointer",
                  currency === curr
                    ? "bg-[var(--bg-300)] text-[var(--fg-200)]"
                    : "text-[var(--fg-300)] hover:text-[var(--fg-100)]"
                )}
              >
                {curr === "USD" ? "USD ($)" : "BDT (৳)"}
              </button>
            ))}
          </div>
        </div>
        <p className="font-mono text-xs text-[var(--fg-300)]">{CATEGORY_NOTES[category]}</p>
      </div>

      {/* 4-column dashed-border pricing matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 border border-dashed border-[var(--border-100)] rounded-sm divide-y md:divide-y-0 lg:divide-x divide-dashed divide-[var(--border-100)] bg-[var(--bg-100)]">
        {TIERS.map((tier, idx) => {
          const amount = currency === "USD" ? tier.usd[category] : tier.bdt[category];
          return (
            <div
              key={tier.id}
              className={cn(
                "relative flex flex-col p-6 sm:p-7",
                idx === 1 && "md:border-l md:border-dashed md:border-[var(--border-100)] lg:border-l-0",
                idx >= 2 && "md:border-t md:border-dashed md:border-[var(--border-100)] lg:border-t-0",
                idx === 3 && "md:border-l md:border-dashed md:border-[var(--border-100)] lg:border-l-0",
                tier.highlighted && "bg-[var(--bg-200)]"
              )}
            >
              {tier.highlighted && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px] bg-[var(--accent-100)]"
                />
              )}
              <div className="flex items-center justify-between gap-2 min-h-[26px]">
                <h2 className="text-lg font-medium tracking-[-0.015em] text-[var(--fg-200)]">
                  {tier.name}
                </h2>
                {tier.badge && <StatusPill tone="accent">{tier.badge}</StatusPill>}
              </div>

              <div className="mt-4 flex items-baseline gap-1.5">
                <span className="text-4xl font-medium tracking-[-0.03em] text-[var(--fg-200)] tabular-nums">
                  {formatCurrency(amount, currency)}
                </span>
                <span className="text-xs text-[var(--fg-300)]">
                  {amount === 0 ? "forever" : "/mo billed yearly"}
                </span>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-[var(--fg-300)] min-h-[60px]">
                {tier.desc}
              </p>

              <CfLinkButton
                href={tier.href}
                variant={tier.highlighted ? "primary" : "secondary"}
                size="md"
                className="mt-6 w-full"
              >
                {tier.ctaLabel}
              </CfLinkButton>

              <ul className="mt-6 space-y-2.5 border-t border-dashed border-[var(--border-100)] pt-5">
                {tier.bullets.map((bullet) => (
                  <li
                    key={bullet}
                    className="flex items-start gap-2.5 text-sm text-[var(--fg-100)]"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-100)]" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      {/* Collapsible Comparison Matrix */}
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-dashed border-[var(--border-100)] pb-5">
          <div>
            <Eyebrow accent>Feature Breakdown</Eyebrow>
            <h2 className="mt-2 text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-[var(--fg-200)]">
              Compare all features
            </h2>
          </div>
          <CfButton variant="secondary" size="sm" onClick={toggleAll}>
            {allExpanded ? "Collapse all" : "Expand all"}
          </CfButton>
        </div>

        <div className="space-y-3">
          {MATRIX_GROUPS.map((group) => {
            const isOpen = openGroups.includes(group.id);
            return (
              <div
                key={group.id}
                className="rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between px-5 sm:px-6 py-4 text-left bg-[var(--bg-200)] hover:bg-[var(--bg-300)] transition-colors cursor-pointer"
                >
                  <span className="text-sm sm:text-[15px] font-medium text-[var(--fg-200)]">
                    {group.title}
                  </span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 text-[var(--fg-300)] transition-transform",
                      isOpen && "rotate-180 text-[var(--accent-100)]"
                    )}
                  />
                </button>

                {isOpen && (
                  <div className="overflow-x-auto border-t border-[var(--border-100)]">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-dashed border-[var(--border-100)] font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--fg-300)]">
                          <th className="px-6 py-3 font-medium w-[40%]">Capability</th>
                          <th className="px-4 py-3 font-medium text-center">Pilot</th>
                          <th className="px-4 py-3 font-medium text-center text-[var(--accent-100)]">
                            Factory
                          </th>
                          <th className="px-4 py-3 font-medium text-center">Buying House</th>
                          <th className="px-4 py-3 font-medium text-center">Enterprise</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-dashed divide-[var(--border-100)]">
                        {group.rows.map((row) => (
                          <tr key={row.label} className="hover:bg-[var(--bg-200)]/60">
                            <td className="px-6 py-3.5 text-[var(--fg-100)]">{row.label}</td>
                            {row.values.map((val, cIdx) => (
                              <td
                                key={`${row.label}-${cIdx}`}
                                className="px-4 py-3.5 text-center font-mono text-xs tabular-nums"
                              >
                                {typeof val === "boolean" ? (
                                  val ? (
                                    <Check className="mx-auto h-4 w-4 text-emerald-500" />
                                  ) : (
                                    <Minus className="mx-auto h-4 w-4 text-[var(--fg-300)]/60" />
                                  )
                                ) : (
                                  <span
                                    className={cn(
                                      cIdx === 1
                                        ? "text-[var(--fg-200)] font-medium"
                                        : "text-[var(--fg-300)]"
                                    )}
                                  >
                                    {val}
                                  </span>
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Flat 3-column divider-separated Add-Ons grid */}
      <div className="space-y-6">
        <div>
          <Eyebrow accent>Optional Modules</Eyebrow>
          <h2 className="mt-2 text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-[var(--fg-200)]">
            Add-ons built for Bangladesh export ops
          </h2>
          <p className="mt-2 text-sm text-[var(--fg-300)] max-w-2xl">
            Attach extra modules as your factory group expands across dyeing, washing, port
            logistics, and buyer audits.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border border-dashed border-[var(--border-100)] rounded-sm bg-[var(--bg-100)]">
          {ADD_ONS.map((addon, idx) => {
            const price = currency === "USD" ? addon.usd : addon.bdt;
            return (
              <div
                key={addon.title}
                className={cn(
                  "flex flex-col justify-between gap-8 p-7 border-b border-dashed border-[var(--border-100)]",
                  idx % 3 !== 0 && "lg:border-l lg:border-dashed lg:border-[var(--border-100)]",
                  idx % 2 === 1 && "md:border-l md:border-dashed md:border-[var(--border-100)] lg:border-l",
                  idx >= 3 && "lg:border-b-0",
                  idx >= 4 && "md:border-b-0"
                )}
              >
                <div>
                  <h3 className="text-base font-medium tracking-[-0.01em] text-[var(--fg-200)]">
                    {addon.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--fg-300)]">{addon.desc}</p>
                </div>

                <div className="flex items-center justify-between border-t border-dashed border-[var(--border-100)] pt-4">
                  <div className="font-mono text-sm font-medium text-[var(--fg-200)] tabular-nums">
                    {formatCurrency(price, currency)}
                    <span className="text-xs font-normal text-[var(--fg-300)]">{addon.unit}</span>
                  </div>
                  <Link
                    href={addon.href}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-100)] hover:underline"
                  >
                    Activate
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
