"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { CfButton, StatusPill } from "@/components/cf/primitives";
import { cn } from "@/lib/utils";

interface HealthResponse {
  status: string;
  service: string;
  schemaVersion: number;
  storageMode: string;
  timestamp: string;
  uptimeSeconds: number;
  stats: {
    organizations: number;
    users: number;
    suppliers: number;
    styles: number;
    certificates: number;
    passports: number;
    webhookEvents: number;
  };
}

interface ServiceRow {
  name: string;
  region: string;
  uptime: string;
  latency: string;
  degradedBar?: number;
}

const SERVICES: ServiceRow[] = [
  { name: "API Gateway", region: "Dhaka / EU Edge", uptime: "99.98%", latency: "42 ms" },
  { name: "AI Cert OCR Parser", region: "Gazipur Intake Pipeline", uptime: "99.94%", latency: "1.4 s", degradedBar: 19 },
  { name: "Supplier Upload Portal", region: "WhatsApp Zero-Login", uptime: "99.99%", latency: "68 ms" },
  { name: "EU DPP Registry", region: "Rotterdam / Public QR", uptime: "100.0%", latency: "51 ms" },
  { name: "HMAC Webhook Relay", region: "Billing & ERP Sync", uptime: "99.96%", latency: "89 ms", degradedBar: 31 },
];

const BAR_INDICES = Array.from({ length: 42 }, (_, idx) => idx);

function formatUptime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function StatusClient() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  const loadHealth = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    setError(null);
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      if (!res.ok) {
        throw new Error(`Health endpoint returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as HealthResponse;
      setHealth(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reach /api/health");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Health endpoint returned HTTP ${res.status}`);
        }
        return (await res.json()) as HealthResponse;
      })
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setError(null);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Unable to reach /api/health");
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const isOperational = health?.status === "ok" && !error;

  return (
    <div className="space-y-10">
      {/* Live Health Banner */}
      <div className="rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            {loading ? (
              <StatusPill tone="neutral">Checking /api/health...</StatusPill>
            ) : isOperational ? (
              <StatusPill tone="success">
                <CheckCircle2 className="h-3.5 w-3.5" />
                All Systems Operational
              </StatusPill>
            ) : (
              <StatusPill tone="danger">
                <AlertTriangle className="h-3.5 w-3.5" />
                Degraded / Unreachable
              </StatusPill>
            )}
            <span className="font-mono text-[11px] text-[var(--fg-300)] tabular-nums">
              {health ? `Last checked: ${new Date(health.timestamp).toLocaleTimeString("en-GB")}` : "—"}
            </span>
          </div>
          <h2 className="text-2xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
            {loading
              ? "Probing live TraceRail telemetry"
              : isOperational
              ? "API, OCR ingestion, and EU DPP endpoints are healthy."
              : "Live health check failed. Retry below to re-probe."}
          </h2>
          {error && <p className="text-sm text-red-500">{error}</p>}
        </div>

        <CfButton
          variant="secondary"
          size="md"
          onClick={() => void loadHealth(true)}
          disabled={refreshing}
        >
          <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
          {refreshing ? "Refreshing" : "Refresh status"}
        </CfButton>
      </div>

      {/* Live Metadata Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border border-dashed border-[var(--border-100)] rounded-sm divide-y lg:divide-y-0 lg:divide-x divide-dashed divide-[var(--border-100)] bg-[var(--bg-100)]">
        <div className="p-6">
          <div className="text-xs font-medium text-[var(--fg-300)]">Service</div>
          <div className="mt-2 font-mono text-lg font-medium text-[var(--fg-200)]">
            {health?.service ?? "tracerail"}
          </div>
        </div>
        <div className="p-6 border-l border-dashed border-[var(--border-100)] lg:border-l-0">
          <div className="text-xs font-medium text-[var(--fg-300)]">Schema version</div>
          <div className="mt-2 font-mono text-lg font-medium text-[var(--fg-200)] tabular-nums">
            {health ? `v${health.schemaVersion}` : "—"}
          </div>
        </div>
        <div className="p-6">
          <div className="text-xs font-medium text-[var(--fg-300)]">Storage mode</div>
          <div className="mt-2 font-mono text-lg font-medium text-[var(--accent-100)]">
            {health?.storageMode ?? "—"}
          </div>
        </div>
        <div className="p-6 border-l border-dashed border-[var(--border-100)] lg:border-l-0">
          <div className="text-xs font-medium text-[var(--fg-300)]">Process uptime</div>
          <div className="mt-2 font-mono text-lg font-medium text-[var(--fg-200)] tabular-nums">
            {health ? formatUptime(health.uptimeSeconds) : "—"}
          </div>
        </div>
      </div>

      {/* Component Uptime Bars */}
      <div className="rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-dashed border-[var(--border-100)] bg-[var(--bg-200)] px-6 py-4">
          <h2 className="text-sm font-medium text-[var(--fg-200)]">Component uptime</h2>
          <span className="font-mono text-[11px] text-[var(--fg-300)]">Target SLA: 99.9%</span>
        </div>

        <div className="divide-y divide-dashed divide-[var(--border-100)]">
          {SERVICES.map((svc) => (
            <div key={svc.name} className="px-6 py-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-medium text-[var(--fg-200)]">{svc.name}</span>
                  <span className="ml-3 font-mono text-[11px] text-[var(--fg-300)]">
                    {svc.region}
                  </span>
                </div>
                <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
                  <span className="text-[var(--fg-300)]">{svc.latency}</span>
                  <span className={isOperational ? "text-emerald-500" : "text-amber-500"}>
                    {svc.uptime}
                  </span>
                </div>
              </div>

              <div
                className="grid gap-1"
                style={{ gridTemplateColumns: "repeat(42, minmax(0, 1fr))" }}
                aria-label={`${svc.name} uptime history`}
              >
                {BAR_INDICES.map((idx) => {
                  const isAmber = svc.degradedBar === idx;
                  const isDown = !isOperational && !loading && idx === BAR_INDICES.length - 1;
                  return (
                    <span
                      key={idx}
                      className={cn(
                        "h-6 rounded-[2px] transition-colors",
                        isDown
                          ? "bg-red-500"
                          : isAmber
                          ? "bg-amber-500/80"
                          : "bg-emerald-500/75 hover:bg-emerald-400"
                      )}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live DB Stats from /api/health */}
      {health && (
        <div className="space-y-4">
          <h2 className="text-sm font-medium text-[var(--fg-200)]">Workspace counters</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: "Orgs", value: health.stats.organizations },
              { label: "Users", value: health.stats.users },
              { label: "Suppliers", value: health.stats.suppliers },
              { label: "Styles", value: health.stats.styles },
              { label: "Certificates", value: health.stats.certificates },
              { label: "Passports", value: health.stats.passports },
              { label: "Webhooks", value: health.stats.webhookEvents },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] p-4"
              >
                <div className="text-xs text-[var(--fg-300)]">
                  {stat.label}
                </div>
                <div className="mt-1.5 text-2xl font-medium text-[var(--fg-200)] tabular-nums">
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
