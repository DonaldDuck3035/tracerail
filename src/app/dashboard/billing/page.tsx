"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CreditCard,
  FileText,
  FlaskConical,
  ShieldCheck,
} from "lucide-react";
import { CfButton } from "@/components/cf/primitives";
import { useAuth } from "@/components/cf/auth-provider";
import {
  CfStatusBadge,
  EmptyState,
  extractErrorMessage,
  FieldLabel,
  InlineBanner,
  PageHeader,
  ReadOnlyNotice,
  SectionPanel,
  selectClassName,
  SkeletonBlock,
} from "@/components/dashboard/ui";
import { formatCurrency, formatDate, formatPlanLabel } from "@/lib/utils";
import type { BillingMode, Invoice, Organization, PlanTier, WebhookEvent } from "@/lib/types";

interface BillingPayload {
  org?: Organization;
  invoices: Invoice[];
  webhookEvents: WebhookEvent[];
  supplierCount?: number;
}

const WEBHOOK_TYPES: {
  id: "trial.started" | "subscription.upgraded" | "payment.failed" | "payment.refunded";
  label: string;
  desc: string;
}[] = [
  { id: "trial.started", label: "trial.started", desc: "Provision 14-day Pilot quota" },
  { id: "subscription.upgraded", label: "subscription.upgraded", desc: "Promote plan limits" },
  { id: "payment.failed", label: "payment.failed", desc: "Set grace period & alert" },
  { id: "payment.refunded", label: "payment.refunded", desc: "Mark ledger refunded" },
];

export default function BillingPage() {
  const { user, org: authOrg, refresh } = useAuth();
  const isReadOnly = user?.role === "auditor";

  const [billing, setBilling] = useState<BillingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ tone: "success" | "error" | "warning"; message: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Invoice form
  const [plan, setPlan] = useState<PlanTier>("factory");
  const [currency, setCurrency] = useState<"BDT" | "USD">("BDT");
  const [method, setMethod] = useState<"bank_transfer" | "export_lc" | "sslcommerz_card">(
    "bank_transfer"
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/billing", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, "Failed to load billing state."));
      }
      setBilling({
        org: data?.org ?? authOrg ?? undefined,
        invoices: Array.isArray(data?.invoices) ? data.invoices : [],
        webhookEvents: Array.isArray(data?.webhookEvents)
          ? data.webhookEvents
          : Array.isArray(data?.webhooks)
            ? data.webhooks
            : [],
        supplierCount: typeof data?.supplierCount === "number" ? data.supplierCount : undefined,
      });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not load billing ledger.",
      });
    } finally {
      setLoading(false);
    }
  }, [authOrg]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  const activeOrg = billing?.org ?? authOrg;
  const billingMode: BillingMode = activeOrg?.billingMode ?? "test";

  const postBilling = async (body: Record<string, unknown>, key: string, okMsg: string) => {
    setBanner(null);
    setBusyAction(key);
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "error", message: extractErrorMessage(data, "Billing action failed.") });
        return;
      }
      setBanner({ tone: "success", message: okMsg });
      await Promise.all([load(), refresh()]);
    } catch {
      setBanner({ tone: "error", message: "Network error while contacting billing API." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleMode = (mode: BillingMode) => {
    postBilling({ action: "toggle_mode", mode }, `mode:${mode}`, `Billing environment switched to ${mode.toUpperCase()} mode.`);
  };

  const handleCreateInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    postBilling(
      { action: "create_invoice", plan, currency, method },
      "create_invoice",
      `Generated ${currency} ${method.replace("_", " ")} invoice for ${formatPlanLabel(plan)} plan.`
    );
  };

  const handleSimulateWebhook = (eventType: string) => {
    postBilling(
      { action: "simulate_webhook", eventType },
      `wh:${eventType}`,
      `Simulated HMAC-SHA256 webhook event: ${eventType}.`
    );
  };

  const quotas = activeOrg?.quotas ?? {
    ocrScansUsed: 142,
    ocrScansLimit: 1000,
    whatsappChasesUsed: 68,
    whatsappChasesLimit: 500,
    supplierLimit: 50,
  };
  const supplierUsed = billing?.supplierCount ?? 4;

  const meters = [
    {
      label: "AI OCR Scans",
      used: quotas.ocrScansUsed,
      limit: quotas.ocrScansLimit,
      unit: "pages",
    },
    {
      label: "WhatsApp Chases",
      used: quotas.whatsappChasesUsed,
      limit: quotas.whatsappChasesLimit,
      unit: "messages",
    },
    {
      label: "Active Suppliers",
      used: supplierUsed,
      limit: quotas.supplierLimit,
      unit: "mills",
    },
  ];

  const invoiceTone = (status: Invoice["status"]) => {
    switch (status) {
      case "paid":
        return "success";
      case "pending_transfer":
        return "warning";
      case "failed":
        return "danger";
      case "refunded":
        return "info";
      default:
        return "neutral";
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Revenue Rails & HMAC Lab"
        title="Billing & Webhook Console"
        description="Switch safely between Test and Live billing modes, generate BDT Bank Transfer or USD Export LC invoices, and stress-test signed webhook events."
        actions={
          <div className="inline-flex items-center rounded-full border border-[var(--border-100)] bg-[var(--bg-200)] p-1">
            {(["test", "live"] as BillingMode[]).map((mode) => {
              const active = billingMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={isReadOnly || busyAction !== null}
                  onClick={() => handleToggleMode(mode)}
                  className={`rounded-full px-4 py-1.5 font-mono text-xs font-medium uppercase transition-colors cursor-pointer disabled:opacity-60 ${
                    active
                      ? mode === "live"
                        ? "bg-[var(--status-emerald)] text-[#151414]"
                        : "bg-[var(--accent-100)] text-[#fffbf5]"
                      : "text-[var(--fg-300)] hover:text-[var(--fg-100)]"
                  }`}
                >
                  {mode} Mode
                </button>
              );
            })}
          </div>
        }
      />

      {isReadOnly && <ReadOnlyNotice />}

      {banner && (
        <InlineBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <SkeletonBlock className="h-28 w-full" />
            <SkeletonBlock className="h-28 w-full" />
            <SkeletonBlock className="h-28 w-full" />
          </div>
          <SkeletonBlock className="h-64 w-full" />
        </div>
      ) : (
        <>
          {/* Quota Usage Meters */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {meters.map((m) => {
              const pct = Math.min(100, Math.round((m.used / Math.max(m.limit, 1)) * 100));
              const barColor =
                pct >= 90
                  ? "bg-[var(--status-red)]"
                  : pct >= 70
                    ? "bg-[var(--status-amber)]"
                    : "bg-[var(--accent-100)]";
              return (
                <SectionPanel key={m.label} bodyClassName="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[var(--fg-300)]">
                      {m.label}
                    </span>
                    <span className="font-mono text-xs text-[var(--fg-200)] tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <p className="text-2xl font-medium tracking-[-0.025em] text-[var(--fg-200)] tabular-nums">
                    {m.used.toLocaleString("en-US")}{" "}
                    <span className="text-sm font-normal text-[var(--fg-300)]">
                      / {m.limit.toLocaleString("en-US")} {m.unit}
                    </span>
                  </p>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-300)]">
                    <div
                      className={`h-full rounded-full transition-all ${barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </SectionPanel>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            {/* Invoice Generator */}
            <SectionPanel
              className="xl:col-span-5"
              eyebrow="BDT & USD Rails"
              title="Generate Invoice"
              description={`Issued under ${billingMode.toUpperCase()} mode with annual Bangladesh RTGS/LC reference.`}
            >
              <form onSubmit={handleCreateInvoice} className="space-y-4">
                <div>
                  <FieldLabel htmlFor="inv-plan">Subscription Plan</FieldLabel>
                  <select
                    id="inv-plan"
                    disabled={isReadOnly}
                    value={plan}
                    onChange={(e) => setPlan(e.target.value as PlanTier)}
                    className={selectClassName}
                  >
                    <option value="factory">Factory (৳60,000 / $500 mo)</option>
                    <option value="buying_house">Buying House (৳180,000 / $1,500 mo)</option>
                    <option value="enterprise">Enterprise Group (৳480,000 / $4,000 mo)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FieldLabel htmlFor="inv-currency">Currency</FieldLabel>
                    <select
                      id="inv-currency"
                      disabled={isReadOnly}
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value as "BDT" | "USD")}
                      className={selectClassName}
                    >
                      <option value="BDT">BDT (৳)</option>
                      <option value="USD">USD ($)</option>
                    </select>
                  </div>
                  <div>
                    <FieldLabel htmlFor="inv-method">Settlement Rail</FieldLabel>
                    <select
                      id="inv-method"
                      disabled={isReadOnly}
                      value={method}
                      onChange={(e) =>
                        setMethod(
                          e.target.value as "bank_transfer" | "export_lc" | "sslcommerz_card"
                        )
                      }
                      className={selectClassName}
                    >
                      <option value="bank_transfer">BDT Bank Transfer</option>
                      <option value="export_lc">USD Export LC</option>
                      <option value="sslcommerz_card">SSLCommerz / Card</option>
                    </select>
                  </div>
                </div>

                <CfButton
                  type="submit"
                  disabled={isReadOnly || busyAction !== null}
                  className="w-full"
                >
                  <FileText className="h-4 w-4" />
                  {busyAction === "create_invoice"
                    ? "Issuing invoice..."
                    : "Issue Pro-Forma Invoice"}
                </CfButton>
              </form>
            </SectionPanel>

            {/* Interactive HMAC-SHA256 Webhook Lab */}
            <SectionPanel
              className="xl:col-span-7"
              eyebrow="HMAC-SHA256 Verification"
              title="Interactive Webhook Lab"
              description="Simulate signed billing webhooks and verify idempotency + state transitions in real time."
              actions={
                <CfStatusBadge tone="success">
                  <ShieldCheck className="h-3 w-3" />
                  HMAC-SHA256
                </CfStatusBadge>
              }
            >
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {WEBHOOK_TYPES.map((ev) => (
                  <button
                    key={ev.id}
                    type="button"
                    disabled={isReadOnly || busyAction !== null}
                    onClick={() => handleSimulateWebhook(ev.id)}
                    className="flex flex-col items-start rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] p-3.5 text-left transition-colors hover:border-[var(--accent-100)] hover:bg-[rgba(255,94,31,0.05)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-[var(--accent-muted)]">
                      <FlaskConical className="h-3.5 w-3.5" />
                      {busyAction === `wh:${ev.id}` ? "Dispatching..." : ev.label}
                    </span>
                    <span className="mt-1 text-xs text-[var(--fg-300)]">{ev.desc}</span>
                  </button>
                ))}
              </div>

              <div className="mt-5 space-y-2">
                <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--fg-300)]">
                  Live Webhook Delivery Log
                </p>
                {!billing || billing.webhookEvents.length === 0 ? (
                  <div className="rounded-sm border border-dashed border-[var(--border-100)] bg-[var(--bg-200)] p-4 text-xs text-[var(--fg-300)]">
                    No webhook deliveries recorded yet. Trigger an event above to test signature
                    verification.
                  </div>
                ) : (
                  <div className="divide-y divide-dashed divide-[var(--border-100)] rounded-sm border border-[var(--border-100)] bg-[var(--bg-content)]">
                    {billing.webhookEvents.slice(0, 8).map((ev) => (
                      <div
                        key={ev.id}
                        className="flex flex-col gap-1.5 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Activity className="h-3.5 w-3.5 text-[var(--accent-100)]" />
                            <span className="font-mono font-medium text-[var(--fg-200)]">
                              {ev.eventType}
                            </span>
                            <CfStatusBadge
                              tone={ev.signatureVerified ? "success" : "danger"}
                            >
                              {ev.signatureVerified ? "SIG VALID" : "SIG INVALID"}
                            </CfStatusBadge>
                            <CfStatusBadge tone="neutral" className="uppercase">
                              {ev.status.replace("_", " ")}
                            </CfStatusBadge>
                          </div>
                          <p className="truncate font-mono text-[11px] text-[var(--fg-300)]">
                            {ev.payloadSummary} · key: {ev.idempotencyKey.slice(0, 14)}…
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-[var(--fg-300)] shrink-0 tabular-nums">
                          {formatDate(ev.receivedAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </SectionPanel>
          </div>

          {/* Invoice Ledger */}
          <SectionPanel
            eyebrow="Ledger"
            title="Invoice History"
            bodyClassName="p-0"
          >
            {!billing || billing.invoices.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<CreditCard className="h-5 w-5" />}
                  title="No invoices issued"
                  description="Generate your first BDT Bank Transfer or USD Export LC invoice above."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-dashed border-[var(--border-100)] bg-[var(--bg-200)] font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--fg-300)]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Invoice #</th>
                      <th className="px-4 py-3 font-medium">Plan</th>
                      <th className="px-4 py-3 font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">Method</th>
                      <th className="px-4 py-3 font-medium">Mode</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium text-right">Issued</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-dashed divide-[var(--border-100)]">
                    {billing.invoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-[var(--bg-200)]/60">
                        <td className="px-5 py-3 font-mono font-medium text-[var(--fg-200)] whitespace-nowrap">
                          {inv.invoiceNumber}
                        </td>
                        <td className="px-4 py-3 text-[var(--fg-100)]">
                          {formatPlanLabel(inv.plan)}
                        </td>
                        <td className="px-4 py-3 font-mono text-[var(--fg-200)] tabular-nums whitespace-nowrap">
                          {formatCurrency(inv.amount, inv.currency)}
                        </td>
                        <td className="px-4 py-3 font-mono text-[var(--fg-300)] uppercase">
                          {inv.method.replace("_", " ")}
                        </td>
                        <td className="px-4 py-3">
                          <CfStatusBadge
                            tone={inv.mode === "live" ? "success" : "warning"}
                            className="uppercase"
                          >
                            {inv.mode}
                          </CfStatusBadge>
                        </td>
                        <td className="px-4 py-3">
                          <CfStatusBadge tone={invoiceTone(inv.status)} className="uppercase">
                            {inv.status.replace("_", " ")}
                          </CfStatusBadge>
                        </td>
                        <td className="px-5 py-3 font-mono text-[var(--fg-300)] text-right whitespace-nowrap tabular-nums">
                          {formatDate(inv.issuedAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionPanel>
        </>
      )}
    </div>
  );
}
