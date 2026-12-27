"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Check,
  Copy,
  ExternalLink,
  Factory,
  MessageCircle,
  Plus,
} from "lucide-react";
import { CfButton } from "@/components/cf/primitives";
import { useAuth } from "@/components/cf/auth-provider";
import {
  CfStatusBadge,
  copyToClipboard,
  EmptyState,
  extractErrorMessage,
  FieldLabel,
  InlineBanner,
  inputClassName,
  Modal,
  PageHeader,
  ReadOnlyNotice,
  SectionPanel,
  selectClassName,
  SkeletonBlock,
} from "@/components/dashboard/ui";
import { buildWhatsAppChaseUrl, formatDate, formatTierLabel } from "@/lib/utils";
import type { Supplier, SupplierTier } from "@/lib/types";

interface SupplierRow extends Supplier {
  whatsappUrlBn?: string;
  whatsappUrlEn?: string;
}

function unwrapSuppliers(payload: unknown): SupplierRow[] {
  if (Array.isArray(payload)) return payload as SupplierRow[];
  if (payload && typeof payload === "object") {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec.suppliers)) return rec.suppliers as SupplierRow[];
    if (Array.isArray(rec.items)) return rec.items as SupplierRow[];
  }
  return [];
}

function supplierTone(status: Supplier["status"]): "success" | "warning" | "danger" | "info" {
  switch (status) {
    case "compliant":
      return "success";
    case "warning":
      return "warning";
    case "blocked":
      return "danger";
    default:
      return "info";
  }
}

export default function SuppliersPage() {
  const { user } = useAuth();
  const isReadOnly = user?.role === "auditor";

  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ tone: "success" | "error" | "info"; message: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Add modal
  const [modalOpen, setModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [banglaName, setBanglaName] = useState("");
  const [tier, setTier] = useState<SupplierTier>("tier_2_dyeing");
  const [city, setCity] = useState("Gazipur");
  const [contactName, setContactName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("+88017");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/suppliers", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(extractErrorMessage(data, "Failed to load suppliers."));
      }
      setSuppliers(unwrapSuppliers(data));
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not load supplier directory.",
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

  const getPortalUrl = (token: string) => {
    if (typeof window === "undefined") return `/upload/${token}`;
    return `${window.location.origin}/upload/${token}`;
  };

  const handleCopyLink = async (sup: SupplierRow) => {
    const url = getPortalUrl(sup.uploadToken);
    const ok = await copyToClipboard(url);
    if (ok) {
      setCopiedId(sup.id);
      setBanner({
        tone: "success",
        message: `Copied zero-login upload link for ${sup.name}.`,
      });
      setTimeout(() => setCopiedId(null), 2200);
    } else {
      setBanner({ tone: "info", message: `Copy manually: ${url}` });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setCreating(true);
    try {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          banglaName: banglaName.trim() || name.trim(),
          tier,
          city: city.trim(),
          contactName: contactName.trim(),
          whatsappNumber: whatsappNumber.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "error", message: extractErrorMessage(data, "Failed to add supplier.") });
        return;
      }
      setModalOpen(false);
      setName("");
      setBanglaName("");
      setContactName("");
      setWhatsappNumber("+88017");
      setBanner({
        tone: "success",
        message: `Added ${name} with a unique zero-login upload token and WhatsApp chase links.`,
      });
      await load();
    } catch {
      setBanner({ tone: "error", message: "Network error while creating supplier." });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Sub-Tier Mill Network"
        title="Tier-2 & Tier-3 Suppliers"
        description="Send frictionless WhatsApp upload links in বাংলা or English — mills submit certificates directly without creating an account."
        actions={
          !isReadOnly && (
            <CfButton size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Add Supplier Mill
            </CfButton>
          )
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
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <SkeletonBlock key={i} className="h-56 w-full" />
          ))}
        </div>
      ) : suppliers.length === 0 ? (
        <EmptyState
          icon={<Factory className="h-5 w-5" />}
          title="No suppliers registered"
          description="Add your dyeing, washing, trims, or spinning subcontractors to start collecting certificates over WhatsApp."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {suppliers.map((sup) => {
            const portalUrl = getPortalUrl(sup.uploadToken);
            const waBn =
              sup.whatsappUrlBn ||
              buildWhatsAppChaseUrl({
                phone: sup.whatsappNumber,
                supplierName: sup.banglaName || sup.name,
                uploadUrl: portalUrl,
                lang: "bn",
              });
            const waEn =
              sup.whatsappUrlEn ||
              buildWhatsAppChaseUrl({
                phone: sup.whatsappNumber,
                supplierName: sup.name,
                uploadUrl: portalUrl,
                lang: "en",
              });

            return (
              <SectionPanel key={sup.id} bodyClassName="p-5 flex h-full flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-medium tracking-[-0.015em] text-[var(--fg-200)] truncate">
                        {sup.name}
                      </h2>
                      <p className="mt-0.5 text-sm text-[var(--fg-300)] truncate">
                        {sup.banglaName}
                      </p>
                    </div>
                    <CfStatusBadge tone={supplierTone(sup.status)} dot className="uppercase">
                      {sup.status}
                    </CfStatusBadge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-sm border border-dashed border-[var(--border-100)] bg-[var(--bg-200)] p-3 text-xs">
                    <div>
                      <p className="font-mono text-[10px] uppercase text-[var(--fg-300)]">Tier</p>
                      <p className="mt-0.5 text-[var(--fg-100)]">{formatTierLabel(sup.tier)}</p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase text-[var(--fg-300)]">Cluster</p>
                      <p className="mt-0.5 text-[var(--fg-100)]">{sup.city}</p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase text-[var(--fg-300)]">Contact</p>
                      <p className="mt-0.5 text-[var(--fg-100)] truncate">{sup.contactName}</p>
                    </div>
                    <div>
                      <p className="font-mono text-[10px] uppercase text-[var(--fg-300)]">
                        Last Upload
                      </p>
                      <p className="mt-0.5 font-mono text-[var(--fg-100)] tabular-nums">
                        {formatDate(sup.lastUploadAt)}
                      </p>
                    </div>
                  </div>

                  {/* Zero-login portal link */}
                  <div className="flex items-center justify-between gap-2 rounded-sm border border-[var(--border-100)] bg-[var(--bg-content)] px-3 py-2">
                    <span className="truncate font-mono text-[11px] text-[var(--fg-300)]">
                      /upload/{sup.uploadToken}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyLink(sup)}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-100)] bg-[var(--bg-100)] px-2.5 py-1 text-[11px] font-medium text-[var(--fg-100)] hover:border-[var(--accent-100)] hover:text-[var(--accent-muted)] transition-colors cursor-pointer"
                      >
                        {copiedId === sup.id ? (
                          <>
                            <Check className="h-3 w-3 text-[var(--status-emerald)]" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy
                          </>
                        )}
                      </button>
                      <Link
                        href={`/upload/${sup.uploadToken}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border-100)] bg-[var(--bg-100)] px-2.5 py-1 text-[11px] font-medium text-[var(--fg-100)] hover:border-[var(--accent-100)] hover:text-[var(--accent-muted)] transition-colors"
                      >
                        Open
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                </div>

                {/* WhatsApp Chase buttons */}
                <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-[var(--border-100)] pt-3">
                  <a
                    href={waBn}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--status-emerald)]/40 bg-[var(--status-emerald)]/12 px-3 py-2 text-xs font-medium text-[var(--status-emerald)] hover:bg-[var(--status-emerald)]/20 transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp (বাংলা)
                  </a>
                  <a
                    href={waEn}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border-100)] bg-[var(--bg-200)] px-3 py-2 text-xs font-medium text-[var(--fg-100)] hover:border-[var(--accent-100)] hover:text-[var(--accent-muted)] transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp (English)
                  </a>
                </div>
              </SectionPanel>
            );
          })}
        </div>
      )}

      {/* Add Supplier Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        eyebrow="Sub-Tier Onboarding"
        title="Add Supplier Mill"
        description="Generates an unguessable zero-login /upload/[token] portal URL automatically."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="sup-name">Mill Name (English)</FieldLabel>
              <input
                id="sup-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Savar Eco Knit Dyeing"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="sup-bn" hint="optional">
                Mill Name (বাংলা)
              </FieldLabel>
              <input
                id="sup-bn"
                value={banglaName}
                onChange={(e) => setBanglaName(e.target.value)}
                placeholder="সাভার ইকো নিট ডাইং"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="sup-tier">Supply Chain Tier</FieldLabel>
              <select
                id="sup-tier"
                value={tier}
                onChange={(e) => setTier(e.target.value as SupplierTier)}
                className={selectClassName}
              >
                <option value="tier_2_dyeing">Tier-2 Dyeing &amp; Finishing</option>
                <option value="tier_2_washing">Tier-2 Washing Plant</option>
                <option value="tier_2_accessories">Tier-2 Trims &amp; Accessories</option>
                <option value="tier_3_spinning">Tier-3 Yarn &amp; Spinning</option>
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="sup-city">Cluster / City</FieldLabel>
              <input
                id="sup-city"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Narayanganj (Fatullah)"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="sup-contact">Contact Person</FieldLabel>
              <input
                id="sup-contact"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Rafiqul Islam"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="sup-wa">WhatsApp Number</FieldLabel>
              <input
                id="sup-wa"
                required
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="+8801711000000"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-dashed border-[var(--border-100)]">
            <CfButton type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </CfButton>
            <CfButton type="submit" disabled={creating}>
              {creating ? "Generating link..." : "Add Supplier"}
            </CfButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
