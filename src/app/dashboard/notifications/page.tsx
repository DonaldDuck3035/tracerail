"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCheck,
  MailCheck,
  MessageCircle,
  ShieldCheck,
} from "lucide-react";
import { CfButton } from "@/components/cf/primitives";
import { useAuth } from "@/components/cf/auth-provider";
import {
  CfStatusBadge,
  EmptyState,
  extractErrorMessage,
  InlineBanner,
  PageHeader,
  ReadOnlyNotice,
  SectionPanel,
  SkeletonBlock,
} from "@/components/dashboard/ui";
import { formatDate } from "@/lib/utils";
import type { NotificationItem } from "@/lib/types";

function unwrapNotifications(payload: unknown): NotificationItem[] {
  if (Array.isArray(payload)) return payload as NotificationItem[];
  if (payload && typeof payload === "object") {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.notifications)) return rec.notifications as NotificationItem[];
    if (Array.isArray(rec.items)) return rec.items as NotificationItem[];
  }
  return [];
}

const DELIVERABILITY_MATRIX = [
  {
    record: "SPF",
    host: "mail.tracerail.bd",
    value: "v=spf1 include:_spf.resend.com ~all",
    status: "pass",
  },
  {
    record: "DKIM",
    host: "tr2027._domainkey.tracerail.bd",
    value: "2048-bit RSA signature active (rotated 90d)",
    status: "pass",
  },
  {
    record: "DMARC",
    host: "_dmarc.tracerail.bd",
    value: "v=DMARC1; p=quarantine; rua=mailto:dmarc@tracerail.bd",
    status: "enforced",
  },
  {
    record: "Return-Path",
    host: "bounces.tracerail.bd",
    value: "Aligned CNAME bounce tracking (0.14% bounce rate)",
    status: "pass",
  },
];

const EMAIL_TEMPLATES = [
  {
    id: "expiry_30d",
    label: "30-Day Cert Expiry Reminder",
    subject: "[Action Required] OEKO-TEX renewal needed for PO-HM-2027-88412",
    body: "Assalamu Alaikum Padma Eco Dyeing Ltd., your STANDARD 100 certificate (24.HBD.91204) expires in 18 days. Upload the renewed PDF via your zero-login TraceRail portal before shipment lock date.",
  },
  {
    id: "passport_minted",
    label: "EU DPP Minted Notice",
    subject: "Verified EU ESPR 2027 Passport Ready — TR-2027-DNM-884",
    body: "Your buyer dossier for Heavyweight Recycled Indigo Overshirt (45,000 pcs) is signed with SHA-256 integrity proof and ready for Rotterdam customs inspection.",
  },
  {
    id: "password_reset",
    label: "Single-Use Password Reset",
    subject: "Reset your TraceRail Control Tower password",
    body: "A single-use reset token valid for 30 minutes was requested for your account. If you did not initiate this request, contact security@tracerail.bd immediately.",
  },
];

export default function NotificationsPage() {
  const { user } = useAuth();
  const isAuditor = user?.role === "auditor";
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [activeTemplate, setActiveTemplate] = useState(EMAIL_TEMPLATES[0].id);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, "Failed to load notifications."));
      }
      setItems(unwrapNotifications(data));
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not load notification feed.",
      });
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

  const markRead = async (id?: string) => {
    setBanner(null);
    setBusyId(id || "all");
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id, read: true } : { markAllRead: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "error", message: extractErrorMessage(data, "Failed to update notification.") });
        return;
      }
      await load();
      window.dispatchEvent(new Event("tracerail:notifications-updated"));
      setBanner({
        tone: "success",
        message: id ? "Notification marked as read." : "All notifications marked as read.",
      });
    } catch {
      setBanner({ tone: "error", message: "Network error while updating notifications." });
    } finally {
      setBusyId(null);
    }
  };

  const unread = items.filter((i) => !i.read).length;
  const tpl = EMAIL_TEMPLATES.find((t) => t.id === activeTemplate) || EMAIL_TEMPLATES[0];

  const severityTone = (s: NotificationItem["severity"]) => {
    switch (s) {
      case "critical":
        return "danger";
      case "warning":
        return "warning";
      case "success":
        return "success";
      default:
        return "info";
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Alerts & Deliverability"
        title="Notifications & Email Matrix"
        description="Track shipment-block alerts, WhatsApp chase receipts, and live SPF/DKIM/DMARC deliverability status."
        actions={
          !isAuditor &&
          unread > 0 && (
            <CfButton
              variant="secondary"
              size="sm"
              disabled={busyId !== null}
              onClick={() => markRead()}
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read ({unread})
            </CfButton>
          )
        }
      />

      {isAuditor && <ReadOnlyNotice />}

      {banner && (
        <InlineBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* In-App Notifications */}
      <SectionPanel
        eyebrow="Activity Feed"
        title="In-App & Channel Alerts"
        description={`${unread} unread notification(s) across WhatsApp, email, and dashboard triggers.`}
      >
        {loading ? (
          <div className="space-y-3">
            <SkeletonBlock className="h-20 w-full" />
            <SkeletonBlock className="h-20 w-full" />
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<Bell className="h-5 w-5" />}
            title="All caught up"
            description="No pending compliance alerts or delivery notices right now."
          />
        ) : (
          <div className="space-y-2.5">
            {items.map((item) => (
              <div
                key={item.id}
                className={`flex flex-col gap-3 rounded-sm border p-4 sm:flex-row sm:items-start sm:justify-between ${
                  item.read
                    ? "border-[var(--border-100)] bg-[var(--bg-200)]/60 opacity-85"
                    : "border-[var(--accent-100)]/45 bg-[var(--bg-200)]"
                }`}
              >
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <CfStatusBadge tone={severityTone(item.severity)} dot className="uppercase">
                      {item.severity}
                    </CfStatusBadge>
                    <CfStatusBadge tone="neutral" className="uppercase">
                      {item.channel === "whatsapp" ? (
                        <MessageCircle className="h-3 w-3" />
                      ) : (
                        <MailCheck className="h-3 w-3" />
                      )}
                      {item.channel.replace("_", " ")}
                    </CfStatusBadge>
                    <span className="font-mono text-[11px] text-[var(--fg-300)] tabular-nums">
                      {formatDate(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-[var(--fg-200)]">{item.title}</p>
                  <p className="text-xs leading-relaxed text-[var(--fg-300)]">{item.body}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.href && (
                    <Link
                      href={item.href}
                      className="rounded-full border border-[var(--border-100)] px-3 py-1.5 text-xs font-medium text-[var(--fg-100)] hover:border-[var(--accent-100)] hover:text-[var(--accent-muted)] transition-colors"
                    >
                      Open
                    </Link>
                  )}
                  {!isAuditor && !item.read && (
                    <CfButton
                      size="sm"
                      variant="secondary"
                      disabled={busyId !== null}
                      onClick={() => markRead(item.id)}
                    >
                      Mark read
                    </CfButton>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionPanel>

      {/* Deliverability Matrix + Template Preview */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SectionPanel
          className="lg:col-span-7"
          eyebrow="Transactional Email Trust"
          title="SPF / DKIM / DMARC Deliverability Matrix"
          actions={
            <CfStatusBadge tone="success">
              <ShieldCheck className="h-3 w-3" />
              Verified Domain
            </CfStatusBadge>
          }
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-dashed border-[var(--border-100)] bg-[var(--bg-200)] font-mono text-[10px] uppercase tracking-[0.06em] text-[var(--fg-300)]">
                <tr>
                  <th className="px-5 py-3 font-medium">Check</th>
                  <th className="px-4 py-3 font-medium">DNS Host</th>
                  <th className="px-4 py-3 font-medium">Record Summary</th>
                  <th className="px-5 py-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed divide-[var(--border-100)]">
                {DELIVERABILITY_MATRIX.map((row) => (
                  <tr key={row.record}>
                    <td className="px-5 py-3 font-mono font-medium text-[var(--fg-200)]">
                      {row.record}
                    </td>
                    <td className="px-4 py-3 font-mono text-[var(--fg-300)] whitespace-nowrap">
                      {row.host}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--fg-100)]">
                      {row.value}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <CfStatusBadge tone="success" className="uppercase">
                        {row.status}
                      </CfStatusBadge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionPanel>

        <SectionPanel
          className="lg:col-span-5"
          eyebrow="Preview Templates"
          title="Outbound Email Previews"
        >
          <div className="flex flex-wrap gap-1.5 mb-4">
            {EMAIL_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTemplate(t.id)}
                className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  activeTemplate === t.id
                    ? "border-[var(--accent-100)] bg-[var(--accent-100)] text-[#fffbf5]"
                    : "border-[var(--border-100)] bg-[var(--bg-200)] text-[var(--fg-300)] hover:text-[var(--fg-100)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="rounded-sm border border-dashed border-[var(--border-200)] bg-[var(--bg-content)] p-4 space-y-2.5 text-xs">
            <p className="font-mono text-[10px] uppercase text-[var(--fg-300)]">
              From: compliance@tracerail.bd
            </p>
            <p className="font-medium text-[var(--fg-200)]">Subject: {tpl.subject}</p>
            <div className="border-t border-dashed border-[var(--border-100)] pt-2.5 leading-relaxed text-[var(--fg-100)]">
              {tpl.body}
            </div>
          </div>
        </SectionPanel>
      </div>
    </div>
  );
}
