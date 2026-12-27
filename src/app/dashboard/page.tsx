"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  Factory,
  FileCheck2,
  QrCode,
  RefreshCw,
  ScrollText,
  Shirt,
} from "lucide-react";
import { CfButton, CfLinkButton } from "@/components/cf/primitives";
import { useAuth } from "@/components/cf/auth-provider";
import {
  CfStatusBadge,
  EmptyState,
  extractErrorMessage,
  InlineBanner,
  KpiCard,
  PageHeader,
  SectionPanel,
  SkeletonBlock,
  styleStatusTone,
} from "@/components/dashboard/ui";
import { formatDate } from "@/lib/utils";
import type {
  AuditLogEntry,
  CertificateDoc,
  DigitalPassport,
  StyleOrder,
  Supplier,
} from "@/lib/types";

interface OverviewData {
  styles: StyleOrder[];
  suppliers: Supplier[];
  certificates: CertificateDoc[];
  passports: DigitalPassport[];
  auditLogs: AuditLogEntry[];
}

function unwrapArray<T>(payload: unknown, key: string): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (Array.isArray(record[key])) return record[key] as T[];
    if (Array.isArray(record.items)) return record.items as T[];
    if (Array.isArray(record.data)) return record.data as T[];
  }
  return [];
}

export default function DashboardOverviewPage() {
  const { user, org } = useAuth();
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const [stylesRes, suppliersRes, certsRes, passportsRes, logsRes] = await Promise.all([
        fetch("/api/styles", { cache: "no-store" }),
        fetch("/api/suppliers", { cache: "no-store" }),
        fetch("/api/certificates", { cache: "no-store" }),
        fetch("/api/passports", { cache: "no-store" }),
        fetch("/api/audit-logs", { cache: "no-store" }),
      ]);

      const responses = [stylesRes, suppliersRes, certsRes, passportsRes, logsRes];
      const bad = responses.find((r) => !r.ok);
      if (bad) {
        const body = await bad.json().catch(() => ({}));
        throw new Error(extractErrorMessage(body, `Request failed (${bad.status})`));
      }

      const [stylesJson, suppliersJson, certsJson, passportsJson, logsJson] = await Promise.all(
        responses.map((r) => r.json())
      );

      setData({
        styles: unwrapArray<StyleOrder>(stylesJson, "styles"),
        suppliers: unwrapArray<Supplier>(suppliersJson, "suppliers"),
        certificates: unwrapArray<CertificateDoc>(certsJson, "certificates"),
        passports: unwrapArray<DigitalPassport>(passportsJson, "passports"),
        auditLogs: unwrapArray<AuditLogEntry>(logsJson, "auditLogs"),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Control Tower overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-6">
        <SkeletonBlock className="h-20 w-full" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-28 w-full" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SkeletonBlock className="h-72 w-full lg:col-span-2" />
          <SkeletonBlock className="h-72 w-full" />
        </div>
      </div>
    );
  }

  const styles = data?.styles ?? [];
  const suppliers = data?.suppliers ?? [];
  const certificates = data?.certificates ?? [];
  const passports = data?.passports ?? [];
  const auditLogs = data?.auditLogs ?? [];

  const totalStyles = styles.length;
  const readyOrMinted = styles.filter((s) => s.status === "ready" || s.status === "minted").length;
  const readinessPct = totalStyles > 0 ? Math.round((readyOrMinted / totalStyles) * 100) : 0;

  const expiringOrBlockedDocs = certificates.filter(
    (c) => c.status === "expiring" || c.status === "expired" || c.status === "rejected"
  );
  const blockedStyles = styles.filter((s) => s.status === "blocked" || s.status === "at_risk");

  const compliantSuppliers = suppliers.filter((s) => s.status === "compliant").length;
  const warningSuppliers = suppliers.filter((s) => s.status === "warning").length;
  const blockedSuppliers = suppliers.filter((s) => s.status === "blocked").length;
  const invitedSuppliers = suppliers.filter((s) => s.status === "invited").length;
  const supplierTotal = Math.max(suppliers.length, 1);

  const primaryPassportId = passports[0]?.id || "TR-2027-DNM-884";
  const primarySupplierToken = suppliers[0]?.uploadToken || "demo-gazipur-dyeing";

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={`Control Tower · ${org?.city || "Gazipur"} → EU Ports`}
        title={`Welcome back, ${user?.name?.split(" ")[0] || "Operator"}`}
        description="Live readiness across Tier-2/3 textile certificates, shipment-block risks, and minted EU ESPR 2027 Digital Product Passports."
        actions={
          <>
            <CfButton variant="secondary" size="sm" onClick={load}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </CfButton>
            <CfLinkButton href="/dashboard/styles" size="sm">
              Manage Styles &amp; Mint
              <ArrowRight className="h-3.5 w-3.5" />
            </CfLinkButton>
          </>
        }
      />

      {error && (
        <InlineBanner
          tone="error"
          title="Unable to sync telemetry"
          message={error}
          onDismiss={() => setError(null)}
        />
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Active Styles"
          value={totalStyles}
          subtext={`${readyOrMinted} ready or minted for shipment`}
          icon={<Shirt className="h-4 w-4" />}
        />
        <KpiCard
          label="Readiness Rate"
          value={`${readinessPct}%`}
          subtext="Styles passing EU ESPR 2027 gate"
          tone={readinessPct >= 75 ? "success" : readinessPct >= 40 ? "warning" : "danger"}
          icon={<FileCheck2 className="h-4 w-4" />}
        />
        <KpiCard
          label="Expiring / Blocked Docs"
          value={expiringOrBlockedDocs.length}
          subtext={`${blockedStyles.length} style(s) currently flagged at risk`}
          tone={expiringOrBlockedDocs.length > 0 ? "danger" : "success"}
          icon={<AlertTriangle className="h-4 w-4" />}
        />
        <KpiCard
          label="Minted Passports"
          value={passports.length}
          subtext="SHA-256 signed JSON-LD + QR live"
          accent
          icon={<QrCode className="h-4 w-4" />}
        />
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Shipment-Block Risk Alerts */}
        <SectionPanel
          className="lg:col-span-7"
          eyebrow="Compliance Firewall"
          title="Shipment-Block Risk Alerts"
          description="Resolve expired or expiring Tier-2/3 documents before EU buyer lock dates."
          actions={
            <CfLinkButton href="/dashboard/certificates" variant="secondary" size="sm">
              Open Vault
            </CfLinkButton>
          }
        >
          {expiringOrBlockedDocs.length === 0 && blockedStyles.length === 0 ? (
            <EmptyState
              icon={<FileCheck2 className="h-5 w-5" />}
              title="All shipments cleared"
              description="No expired certificates or blocked EU buyer orders detected right now."
            />
          ) : (
            <div className="space-y-3">
              {blockedStyles.map((style) => (
                <div
                  key={style.id}
                  className="flex flex-col gap-3 rounded-sm border border-[var(--status-red)]/35 bg-[var(--status-red)]/6 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CfStatusBadge tone={styleStatusTone(style.status)} dot className="uppercase">
                        {style.status.replace("_", " ")}
                      </CfStatusBadge>
                      <span className="font-mono text-xs text-[var(--fg-200)]">
                        {style.buyerPo}
                      </span>
                      <span className="text-xs text-[var(--fg-300)]">· {style.buyerName}</span>
                    </div>
                    <p className="text-sm font-medium text-[var(--fg-200)] truncate">
                      {style.productName}
                    </p>
                    <p className="font-mono text-[11px] text-[var(--fg-300)]">
                      Required: {style.requiredStandards.join(", ")} · Ship date:{" "}
                      {formatDate(style.shipmentDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <CfLinkButton href="/dashboard/suppliers" variant="secondary" size="sm">
                      Chase Mill
                    </CfLinkButton>
                    <CfLinkButton href="/dashboard/styles" size="sm">
                      Inspect
                    </CfLinkButton>
                  </div>
                </div>
              ))}

              {expiringOrBlockedDocs.map((doc) => {
                const supplier = suppliers.find((s) => s.id === doc.supplierId);
                return (
                  <div
                    key={doc.id}
                    className="flex flex-col gap-2 rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <CfStatusBadge
                          tone={doc.status === "expiring" ? "warning" : "danger"}
                          className="uppercase"
                        >
                          {doc.status}
                        </CfStatusBadge>
                        <span className="font-mono text-xs font-medium text-[var(--fg-200)]">
                          {doc.standard} · {doc.certNumber}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--fg-300)] truncate">
                        {supplier?.name || doc.extracted.facilityName} · Valid until{" "}
                        {formatDate(doc.validUntil)}
                      </p>
                    </div>
                    <Link
                      href="/dashboard/certificates"
                      className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--accent-muted)] hover:underline shrink-0"
                    >
                      Review doc <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </SectionPanel>

        {/* Supplier Compliance Funnel + Quick Public Links */}
        <div className="lg:col-span-5 space-y-4">
          <SectionPanel
            eyebrow="Sub-Tier Funnel"
            title="Supplier Compliance"
            actions={
              <CfLinkButton href="/dashboard/suppliers" variant="secondary" size="sm">
                <Factory className="h-3.5 w-3.5" />
                Directory
              </CfLinkButton>
            }
          >
            {suppliers.length === 0 ? (
              <p className="text-xs text-[var(--fg-300)]">No suppliers registered yet.</p>
            ) : (
              <div className="space-y-4">
                {[
                  {
                    label: "Compliant Mills",
                    count: compliantSuppliers,
                    color: "bg-[var(--status-emerald)]",
                  },
                  {
                    label: "Expiring Soon (≤30d)",
                    count: warningSuppliers,
                    color: "bg-[var(--status-amber)]",
                  },
                  {
                    label: "Blocked / Expired",
                    count: blockedSuppliers,
                    color: "bg-[var(--status-red)]",
                  },
                  {
                    label: "Invited / Awaiting Drop",
                    count: invitedSuppliers,
                    color: "bg-[var(--status-blue)]",
                  },
                ].map((row) => {
                  const pct = Math.round((row.count / supplierTotal) * 100);
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--fg-100)]">{row.label}</span>
                        <span className="font-mono text-[var(--fg-300)] tabular-nums">
                          {row.count} / {suppliers.length} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-300)]">
                        <div
                          className={`h-full rounded-full transition-all ${row.color}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionPanel>

          <SectionPanel eyebrow="External Surfaces" title="Quick Public Previews">
            <div className="space-y-2.5">
              <Link
                href={`/passport/${primaryPassportId}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] px-4 py-3 hover:border-[var(--accent-100)] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--fg-200)]">
                    Live EU 2027 Passport
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--fg-300)]">
                    /passport/{primaryPassportId}
                  </p>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-[var(--accent-100)]" />
              </Link>
              <Link
                href={`/upload/${primarySupplierToken}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] px-4 py-3 hover:border-[var(--accent-100)] transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[var(--fg-200)]">
                    Zero-Login Supplier Portal (বাংলা / EN)
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--fg-300)]">
                    /upload/{primarySupplierToken}
                  </p>
                </div>
                <ExternalLink className="h-4 w-4 shrink-0 text-[var(--accent-100)]" />
              </Link>
            </div>
          </SectionPanel>
        </div>
      </div>

      {/* Recent Audit Log Stream */}
      <SectionPanel
        eyebrow="Append-Only Ledger"
        title="Recent Audit Activity"
        actions={
          <CfLinkButton href="/dashboard/audit-logs" variant="secondary" size="sm">
            <ScrollText className="h-3.5 w-3.5" />
            Full Log
          </CfLinkButton>
        }
        bodyClassName="p-0"
      >
        {auditLogs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              title="No audit events yet"
              description="Actions like certificate uploads, verifications, and passport mints appear here."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-dashed border-[var(--border-100)] bg-[var(--bg-200)] font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--fg-300)]">
                <tr>
                  <th className="px-5 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium">Summary</th>
                  <th className="px-5 py-3 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed divide-[var(--border-100)]">
                {auditLogs.slice(0, 6).map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--bg-200)]/60 transition-colors">
                    <td className="px-5 py-3 font-mono text-[var(--fg-100)] whitespace-nowrap">
                      {log.actorEmail}
                    </td>
                    <td className="px-4 py-3">
                      <CfStatusBadge tone="neutral" className="uppercase">
                        {log.actorRole}
                      </CfStatusBadge>
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--accent-muted)] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 text-[var(--fg-100)] min-w-[220px]">{log.summary}</td>
                    <td className="px-5 py-3 font-mono text-[var(--fg-300)] text-right whitespace-nowrap tabular-nums">
                      {formatDate(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionPanel>
    </div>
  );
}
