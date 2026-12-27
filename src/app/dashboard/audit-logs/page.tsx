"use client";

import React, { useCallback, useEffect, useState } from "react";
import { RefreshCw, ScrollText, Search } from "lucide-react";
import { CfButton } from "@/components/cf/primitives";
import {
  CfStatusBadge,
  EmptyState,
  extractErrorMessage,
  InlineBanner,
  inputClassName,
  PageHeader,
  SectionPanel,
  SkeletonBlock,
} from "@/components/dashboard/ui";
import { formatDate } from "@/lib/utils";
import type { AuditLogEntry } from "@/lib/types";

function unwrapLogs(payload: unknown): AuditLogEntry[] {
  if (Array.isArray(payload)) return payload as AuditLogEntry[];
  if (payload && typeof payload === "object") {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.logs)) return rec.logs as AuditLogEntry[];
    if (Array.isArray(rec.auditLogs)) return rec.auditLogs as AuditLogEntry[];
    if (Array.isArray(rec.items)) return rec.items as AuditLogEntry[];
  }
  return [];
}

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (q: string) => {
    setLoading(true);
    setError(null);
    try {
      const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
      const res = await fetch(`/api/audit-logs${qs}`, { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, "Failed to load audit logs."));
      }
      setLogs(unwrapLogs(data));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load audit stream.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      load(query);
    }, 200);
    return () => clearTimeout(timer);
  }, [query, load]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Append-Only Evidence Trail"
        title="Audit Logs"
        description="Immutable record of authentication, supplier drops, OCR verifications, passport mints, billing webhooks, and RBAC changes."
        actions={
          <CfButton variant="secondary" size="sm" onClick={() => load(query)}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </CfButton>
        }
      />

      {error && (
        <InlineBanner tone="error" message={error} onDismiss={() => setError(null)} />
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-md flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--fg-300)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by actor, action, target, or summary..."
            className={`${inputClassName} pl-9`}
          />
        </div>
        <span className="font-mono text-xs text-[var(--fg-300)] tabular-nums">
          {logs.length} event(s)
        </span>
      </div>

      <SectionPanel bodyClassName="p-0">
        {loading ? (
          <div className="p-5 space-y-3">
            <SkeletonBlock className="h-10 w-full" />
            <SkeletonBlock className="h-10 w-full" />
            <SkeletonBlock className="h-10 w-full" />
            <SkeletonBlock className="h-10 w-full" />
          </div>
        ) : logs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<ScrollText className="h-5 w-5" />}
              title="No matching audit entries"
              description="Adjust your search filter or perform an action inside the Control Tower."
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
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-4 py-3 font-medium">Summary</th>
                  <th className="px-5 py-3 font-medium text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed divide-[var(--border-100)]">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[var(--bg-200)]/60">
                    <td className="px-5 py-3 font-mono text-[var(--fg-200)] whitespace-nowrap">
                      {entry.actorEmail}
                    </td>
                    <td className="px-4 py-3">
                      <CfStatusBadge tone="neutral" className="uppercase">
                        {entry.actorRole}
                      </CfStatusBadge>
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--accent-muted)] whitespace-nowrap">
                      {entry.action}
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--fg-300)] whitespace-nowrap">
                      {entry.targetType}:{entry.targetId}
                    </td>
                    <td className="px-4 py-3 text-[var(--fg-100)] min-w-[240px]">
                      {entry.summary}
                    </td>
                    <td className="px-5 py-3 font-mono text-[var(--fg-300)] text-right whitespace-nowrap tabular-nums">
                      {formatDate(entry.createdAt)}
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
