"use client";

import React, { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  Lock,
  ShieldCheck,
  Webhook,
  Zap,
} from "lucide-react";
import { Eyebrow, PillTabs, StatusPill } from "@/components/cf/primitives";
import { cn } from "@/lib/utils";

type CompareMode = "manual" | "tracerail";

const COMPARISON_ROWS: Record<
  CompareMode,
  { metric: string; detail: string; badge: string; tone: "danger" | "warning" | "success" }[]
> = {
  manual: [
    {
      metric: "28 days per buyer audit",
      detail: "Chasing PDFs across 40 WhatsApp groups and re-typing expiry dates into Excel.",
      badge: "Slow",
      tone: "danger",
    },
    {
      metric: "Zero expiry radar",
      detail: "Expired ISO-14001 or ZDHC MRSL certs only surface when an EU buyer blocks payment.",
      badge: "High Risk",
      tone: "danger",
    },
    {
      metric: "Forged / mismatched scans",
      detail: "No magic-byte verification, no SHA-256 fingerprint, and no append-only audit trail.",
      badge: "Unverified",
      tone: "warning",
    },
    {
      metric: "Portal password friction",
      detail: "Tier-2 dyeing managers ignore foreign English portals that demand 10-field logins.",
      badge: "Low Adoption",
      tone: "warning",
    },
  ],
  tracerail: [
    {
      metric: "3 days per buyer audit",
      detail: "Bangla/English drop links collect files straight from phones and parse them in 1.4s.",
      badge: "9x Faster",
      tone: "success",
    },
    {
      metric: "30-day expiry firewall",
      detail: "Automatic rules catch expiring certs and dispatch WhatsApp chases before shipment.",
      badge: "Protected",
      tone: "success",
    },
    {
      metric: "SHA-256 proof chain",
      detail: "Every certificate and minted passport carries a verifiable hash and actor log.",
      badge: "Tamper-Evident",
      tone: "success",
    },
    {
      metric: "Zero-login supplier uploads",
      detail: "Scoped upload tokens let floor managers submit paperwork in under 40 seconds.",
      badge: "92% Response",
      tone: "success",
    },
  ],
};

type CodeTabId = "passport" | "schema" | "webhook";

interface CodeBinding {
  id: CodeTabId;
  fileName: string;
  title: string;
  eyebrow: string;
  desc: string;
  meta: string;
  code: string;
}

const CODE_BINDINGS: CodeBinding[] = [
  {
    id: "passport",
    fileName: "passport.jsonld",
    title: "EU ESPR 2027 JSON-LD Output",
    eyebrow: "Public Passport Binding",
    desc: "Machine-readable passport linked to every garment QR code so EU retail customs systems can verify origin and certs automatically.",
    meta: "Schema v2027.1 · W3C Verifiable JSON-LD",
    code: `{
  "@context": [
    "https://www.w3.org/ns/did/v1",
    "https://tracerail.bd/espr/v2027.1"
  ],
  "id": "urn:tracerail:dpp:TR-2027-DNM-884",
  "type": ["DigitalProductPassport", "TextileApparel"],
  "manufacturer": {
    "name": "Apex Knitwear Ltd.",
    "city": "Gazipur, Bangladesh",
    "bgmeaId": "BGMEA-4821"
  },
  "shipment": {
    "destinationPort": "Rotterdam, NL",
    "buyerPo": "PO-NR-8841",
    "recycledContentPercent": 42,
    "waterLitersPerUnit": 38.4
  },
  "proof": {
    "algorithm": "SHA-256",
    "digest": "9f86d081884c7d659a2feaa0c55ad015a3bf4f1b",
    "status": "verified"
  }
}`,
  },
  {
    id: "schema",
    fileName: "schema.ts",
    title: "Strict Tenant & Cert Types",
    eyebrow: "RLS Vault Binding",
    desc: "Every supplier, style order, certificate, and audit event is typed strictly and filtered by orgId inside the row-level database wrapper.",
    meta: "TypeScript Strict · Zero any",
    code: `export interface CertificateDoc {
  id: string;
  orgId: string;           // Enforced by withOrgScope()
  supplierId: string;
  standard:
    | "GOTS" | "GRS" | "RCS"
    | "OEKO-TEX" | "ZDHC-MRSL"
    | "ISO-14001" | "UTILITY-LOG";
  certNumber: string;
  validUntil: string;      // Triggers 30-day firewall
  status: "verified" | "expiring" | "expired" | "pending_review";
  sha256: string;          // Magic-byte checked digest
  source: "dashboard" | "whatsapp_portal" | "demo_seed";
}`,
  },
  {
    id: "webhook",
    fileName: "webhook.ts",
    title: "HMAC-SHA256 Webhook Verification",
    eyebrow: "Billing & ERP Relay",
    desc: "Payment events and ERP sync triggers are signed with timestamped HMAC-SHA256 headers, protected against replay and duplicate retries.",
    meta: "Timing-Safe Compare · 10-Min Replay Window",
    code: `import crypto from "crypto";

export function verifyWebhookSignature(
  rawBody: string,
  header: string | null,
  secret: string
): boolean {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((kv) => kv.trim().split("="))
  );
  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(parts.t));
  if (!Number.isFinite(age) || age > 600) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(\`\${parts.t}.\${rawBody}\`)
    .digest("hex");

  return crypto.timingSafeEqual(
    Buffer.from(parts.v1 ?? "", "utf8"),
    Buffer.from(expected, "utf8")
  );
}`,
  },
];

const APP_HARDENING = [
  "Next.js 16 proxy.ts CSP, X-Frame-Options: DENY & nosniff headers",
  "Same-origin CSRF verification on all state-changing API routes",
  "Sliding-window rate limiting with 429 + Retry-After headers",
  "Timing-safe scrypt password hashing with per-user salts",
  "SHA-256 hashed 15-minute single-use password reset tokens",
  "HttpOnly, SameSite=Lax JWT session cookies via jose",
  "Strict RBAC matrix (owner, admin, member, read-only auditor)",
  "Input sanitization & strict TypeScript validation across endpoints",
];

const DATA_HARDENING = [
  "Row-level tenant isolation via withOrgScope(session.orgId)",
  "Scoped zero-login supplier upload tokens with no cross-tenant leak",
  "MIME allow-list + binary magic-byte inspection (5 MB cap)",
  "SHA-256 fingerprinting on every uploaded certificate file",
  "HMAC-SHA256 webhook verification with 10-minute replay guard",
  "Idempotency-Key deduplication for uploads & payment webhooks",
  "Append-only audit logs capturing actor, role, action & IP",
  "1-click full JSON workspace export & soft-delete recovery safety",
];

export function PlatformComparison() {
  const [mode, setMode] = useState<CompareMode>("tracerail");
  const rows = COMPARISON_ROWS[mode];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <PillTabs<CompareMode>
          value={mode}
          onChange={setMode}
          tabs={[
            { id: "manual", label: "Manual Excel & WhatsApp" },
            { id: "tracerail", label: "Automated TraceRail" },
          ]}
        />
        <span className="font-mono text-xs text-[var(--fg-300)]">
          {mode === "manual"
            ? "Legacy export workflow before TraceRail"
            : "Automated pipeline running Gazipur → Rotterdam"}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-dashed border-[var(--border-100)] rounded-sm divide-y sm:divide-y-0 sm:divide-x divide-dashed divide-[var(--border-100)] bg-[var(--bg-100)]">
        {rows.map((row) => (
          <div key={row.metric} className="p-6 flex flex-col justify-between gap-4">
            <div>
              <StatusPill tone={row.tone}>{row.badge}</StatusPill>
              <h3 className="mt-4 text-xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
                {row.metric}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--fg-300)]">{row.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PlatformCodeWorkbench() {
  const [activeId, setActiveId] = useState<CodeTabId>("passport");
  const [copied, setCopied] = useState(false);

  const active = CODE_BINDINGS.find((b) => b.id === activeId) ?? CODE_BINDINGS[0];
  const lines = active.code.split("\n");

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Dark #1a1a1a code editor */}
      <div className="lg:col-span-7 rounded-sm border border-white/15 bg-[#1a1a1a] text-[#f0e3de] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#151414] px-3 py-2">
          <div className="flex items-center gap-1 overflow-x-auto">
            {CODE_BINDINGS.map((binding) => {
              const isSelected = binding.id === activeId;
              return (
                <button
                  key={binding.id}
                  type="button"
                  onClick={() => setActiveId(binding.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer whitespace-nowrap",
                    isSelected
                      ? "bg-[#2a2927] text-[#fffbf5] border border-white/15"
                      : "text-[#a3a3a3] hover:text-[#f0e3de] border border-transparent"
                  )}
                >
                  <FileCode2
                    className={cn("h-3.5 w-3.5", isSelected ? "text-[#ff5e1f]" : "text-[#a3a3a3]")}
                  />
                  {binding.fileName}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1 font-mono text-[11px] text-[#f0e3de] hover:border-[#ff5e1f] hover:text-[#ff5e1f] transition-colors cursor-pointer"
          >
            {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        <div className="overflow-x-auto p-4 sm:p-5">
          <table className="w-full border-collapse font-mono text-[12px] sm:text-[13px] leading-[1.6]">
            <tbody>
              {lines.map((line, idx) => (
                <tr key={`${active.id}-${idx}`}>
                  <td className="select-none pr-4 text-right text-[#a3a3a3]/60 tabular-nums align-top w-8">
                    {idx + 1}
                  </td>
                  <td className="whitespace-pre text-[#f0e3de]">{line || " "}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 bg-[#151414] px-4 py-2 font-mono text-[11px] text-[#a3a3a3]">
          <span>{active.meta}</span>
          <span className="text-emerald-400">READ-ONLY PREVIEW</span>
        </div>
      </div>

      {/* Right: Stacked interactive binding cards with crisp 3px #ff5e1f left bar */}
      <div className="lg:col-span-5 space-y-3">
        {CODE_BINDINGS.map((binding) => {
          const isActive = binding.id === activeId;
          return (
            <button
              key={binding.id}
              type="button"
              onClick={() => setActiveId(binding.id)}
              className={cn(
                "relative w-full text-left rounded-sm border p-5 sm:p-6 transition-all cursor-pointer",
                isActive
                  ? "border-[var(--border-200)] bg-[var(--bg-200)]"
                  : "border-[var(--border-100)] bg-[var(--bg-100)] hover:border-[var(--border-200)]"
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-[3px] bg-[var(--accent-100)]"
                />
              )}
              <div className="flex items-center justify-between gap-2">
                <Eyebrow accent={isActive}>{binding.eyebrow}</Eyebrow>
                <span className="font-mono text-[11px] text-[var(--fg-300)]">
                  {binding.fileName}
                </span>
              </div>
              <h3 className="mt-2.5 text-lg font-medium tracking-[-0.015em] text-[var(--fg-200)]">
                {binding.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--fg-300)]">
                {binding.desc}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function SecurityControlsGrid() {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 border border-dashed border-[var(--border-100)] rounded-sm divide-y lg:divide-y-0 lg:divide-x divide-dashed divide-[var(--border-100)] bg-[var(--bg-100)]">
      <div className="p-7 sm:p-9">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2">
            <Lock className="h-4 w-4 text-[var(--accent-100)]" />
            <Eyebrow accent>8 Controls · Application &amp; Auth</Eyebrow>
          </div>
          <StatusPill tone="success">Enforced</StatusPill>
        </div>
        <h3 className="mt-3 text-xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
          Edge headers, session integrity &amp; RBAC
        </h3>
        <ul className="mt-6 space-y-3">
          {APP_HARDENING.map((item, idx) => (
            <li
              key={item}
              className="flex items-start gap-3 border-t border-dashed border-[var(--border-100)] pt-3 text-sm text-[var(--fg-100)]"
            >
              <span className="font-mono text-[11px] text-[var(--accent-100)] tabular-nums mt-0.5">
                0{idx + 1}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="p-7 sm:p-9">
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[var(--accent-100)]" />
            <Eyebrow accent>8 Controls · Data &amp; Webhooks</Eyebrow>
          </div>
          <StatusPill tone="success">Enforced</StatusPill>
        </div>
        <h3 className="mt-3 text-xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
          Vault isolation, file validation &amp; replay protection
        </h3>
        <ul className="mt-6 space-y-3">
          {DATA_HARDENING.map((item, idx) => (
            <li
              key={item}
              className="flex items-start gap-3 border-t border-dashed border-[var(--border-100)] pt-3 text-sm text-[var(--fg-100)]"
            >
              <span className="font-mono text-[11px] text-[var(--accent-100)] tabular-nums mt-0.5">
                {idx + 9}
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function ArchitectureHighlights() {
  const items = [
    {
      icon: Zap,
      label: "Zero-Login Tokens",
      text: "Suppliers authenticate via single-purpose scoped URLs sent over WhatsApp—no shared credentials.",
    },
    {
      icon: CheckCircle2,
      label: "Deterministic Gate",
      text: "Passports only mint cleanly when required GOTS, GRS, OEKO-TEX, or ISO docs pass validity checks.",
    },
    {
      icon: Webhook,
      label: "Signed Relays",
      text: "HMAC-SHA256 webhooks notify your billing ledger and buyer ERP with automatic idempotency.",
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 border border-dashed border-[var(--border-100)] rounded-sm divide-y md:divide-y-0 md:divide-x divide-dashed divide-[var(--border-100)] bg-[var(--bg-200)]">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.label} className="p-6">
            <Icon className="h-4 w-4 text-[var(--accent-100)]" />
            <div className="mt-3 text-base font-medium text-[var(--fg-200)]">{item.label}</div>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--fg-300)]">{item.text}</p>
          </div>
        );
      })}
    </div>
  );
}
