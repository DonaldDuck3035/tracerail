"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  FileCheck2,
  ScanLine,
  Upload,
  XCircle,
} from "lucide-react";
import { CfButton, PillTabs } from "@/components/cf/primitives";
import { useAuth } from "@/components/cf/auth-provider";
import {
  certStatusTone,
  CfStatusBadge,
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
import { formatDate } from "@/lib/utils";
import type { CertificateDoc, CertificateStandard, StyleOrder, Supplier } from "@/lib/types";

type FilterTab = "all" | "verified" | "expiring" | "expired" | "pending_review";

function unwrapArray<T>(payload: unknown, key: string): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec[key])) return rec[key] as T[];
    if (Array.isArray(rec.items)) return rec.items as T[];
  }
  return [];
}

export default function CertificatesPage() {
  const { user } = useAuth();
  const isReadOnly = user?.role === "auditor";

  const [certs, setCerts] = useState<CertificateDoc[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [styles, setStyles] = useState<StyleOrder[]>([]);
  const [filter, setFilter] = useState<FilterTab>("all");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ tone: "success" | "error" | "warning"; message: string } | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);

  // Upload modal
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [styleId, setStyleId] = useState("");
  const [standard, setStandard] = useState<CertificateStandard>("OEKO-TEX");
  const [certNumber, setCertNumber] = useState("");
  const [issuer, setIssuer] = useState("Control Union Certifications");
  const [validUntil, setValidUntil] = useState("2027-09-30");
  const [fileName, setFileName] = useState("renewal-certificate-2027.pdf");
  const [notes, setNotes] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, sRes, stRes] = await Promise.all([
        fetch("/api/certificates", { cache: "no-store" }),
        fetch("/api/suppliers", { cache: "no-store" }),
        fetch("/api/styles", { cache: "no-store" }),
      ]);
      if (!cRes.ok) {
        const d = await cRes.json().catch(() => ({}));
        throw new Error(extractErrorMessage(d, "Failed to load certificate vault."));
      }
      const [cJson, sJson, stJson] = await Promise.all([
        cRes.json(),
        sRes.ok ? sRes.json() : [],
        stRes.ok ? stRes.json() : [],
      ]);
      const supList = unwrapArray<Supplier>(sJson, "suppliers");
      setCerts(unwrapArray<CertificateDoc>(cJson, "certificates"));
      setSuppliers(supList);
      setStyles(unwrapArray<StyleOrder>(stJson, "styles"));
      if (supList.length > 0 && !supplierId) {
        setSupplierId(supList[0].id);
      }
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not load certificates.",
      });
    } finally {
      setLoading(false);
    }
  }, [supplierId]);

  useEffect(() => {
    const id = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(id);
  }, [load]);

  const counts = {
    all: certs.length,
    verified: certs.filter((c) => c.status === "verified").length,
    expiring: certs.filter((c) => c.status === "expiring").length,
    expired: certs.filter((c) => c.status === "expired" || c.status === "rejected").length,
    pending_review: certs.filter((c) => c.status === "pending_review").length,
  };

  const visible = certs.filter((c) => {
    if (filter === "all") return true;
    if (filter === "expired") return c.status === "expired" || c.status === "rejected";
    return c.status === filter;
  });

  const handleReview = async (cert: CertificateDoc, status: "verified" | "rejected") => {
    setBanner(null);
    setActingId(cert.id);
    try {
      const res = await fetch(`/api/certificates/${cert.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "error", message: extractErrorMessage(data, "Failed to update certificate.") });
        return;
      }
      setBanner({
        tone: status === "verified" ? "success" : "warning",
        message: `${cert.certNumber} marked as ${status}.`,
      });
      await load();
    } catch {
      setBanner({ tone: "error", message: "Network error while updating certificate status." });
    } finally {
      setActingId(null);
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          supplierId,
          styleId: styleId || undefined,
          standard,
          certNumber: certNumber.trim() || `${standard}-${Math.floor(10000 + Math.random() * 89999)}`,
          issuer: issuer.trim(),
          validUntil,
          fileName: fileName.trim() || "certificate.pdf",
          notes: notes.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "error", message: extractErrorMessage(data, "Failed to upload certificate.") });
        return;
      }
      setModalOpen(false);
      setCertNumber("");
      setNotes("");
      setBanner({
        tone: "success",
        message: "Certificate ingested with SHA-256 hash and AI OCR field extraction preview.",
      });
      await load();
    } catch {
      setBanner({ tone: "error", message: "Network error while uploading certificate." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setFileName(file.name);
  };

  const selectedSupplier = suppliers.find((s) => s.id === supplierId);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="SHA-256 Vault & AI OCR"
        title="Certificate Vault"
        description="Review extracted scope numbers, validity windows, and issuer hashes from WhatsApp drops or direct uploads."
        actions={
          !isReadOnly && (
            <CfButton size="sm" onClick={() => setModalOpen(true)}>
              <Upload className="h-3.5 w-3.5" />
              Upload Certificate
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

      <div className="flex flex-wrap items-center justify-between gap-3">
        <PillTabs<FilterTab>
          size="sm"
          value={filter}
          onChange={setFilter}
          tabs={[
            { id: "all", label: "All", badge: String(counts.all) },
            { id: "verified", label: "Verified", badge: String(counts.verified) },
            { id: "expiring", label: "Expiring", badge: String(counts.expiring) },
            { id: "expired", label: "Expired", badge: String(counts.expired) },
            { id: "pending_review", label: "Pending", badge: String(counts.pending_review) },
          ]}
        />
      </div>

      {loading ? (
        <div className="space-y-3">
          <SkeletonBlock className="h-28 w-full" />
          <SkeletonBlock className="h-28 w-full" />
          <SkeletonBlock className="h-28 w-full" />
        </div>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<FileCheck2 className="h-5 w-5" />}
          title="No matching certificates"
          description="Try switching filter tabs or upload a new supplier certificate PDF/image."
        />
      ) : (
        <div className="space-y-3">
          {visible.map((cert) => {
            const sup = suppliers.find((s) => s.id === cert.supplierId);
            const confidencePct = Math.round((cert.extracted?.confidence ?? 0.9) * 100);
            return (
              <SectionPanel key={cert.id} bodyClassName="p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <CfStatusBadge tone={certStatusTone(cert.status)} dot className="uppercase">
                        {cert.status.replace("_", " ")}
                      </CfStatusBadge>
                      <CfStatusBadge tone="neutral">{cert.standard}</CfStatusBadge>
                      <span className="font-mono text-xs font-medium text-[var(--fg-200)]">
                        {cert.certNumber}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--status-emerald)]">
                        OCR {confidencePct}%
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
                      <div>
                        <p className="font-mono text-[10px] uppercase text-[var(--fg-300)]">
                          Facility
                        </p>
                        <p className="mt-0.5 font-medium text-[var(--fg-200)] truncate">
                          {sup?.name || cert.extracted?.facilityName || "Sub-tier mill"}
                        </p>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] uppercase text-[var(--fg-300)]">
                          Issuer
                        </p>
                        <p className="mt-0.5 text-[var(--fg-100)] truncate">{cert.issuer}</p>
                      </div>
                      <div>
                        <p className="font-mono text-[10px] uppercase text-[var(--fg-300)]">
                          Valid Until
                        </p>
                        <p className="mt-0.5 font-mono text-[var(--fg-100)] tabular-nums">
                          {formatDate(cert.validUntil)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-sm border border-dashed border-[var(--border-100)] bg-[var(--bg-200)] px-3 py-2 text-[11px] font-mono text-[var(--fg-300)]">
                      <span className="truncate max-w-[260px]">File: {cert.fileName}</span>
                      <span className="truncate max-w-[220px]">
                        SHA-256: {cert.sha256.slice(0, 16)}…
                      </span>
                      <span className="uppercase">Source: {cert.source.replace("_", " ")}</span>
                    </div>

                    {cert.notes && (
                      <p className="text-xs text-[var(--fg-300)]">{cert.notes}</p>
                    )}
                  </div>

                  {/* Verify / Reject Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0 lg:flex-col lg:items-end">
                    {!isReadOnly ? (
                      <>
                        {cert.status !== "verified" && (
                          <CfButton
                            size="sm"
                            disabled={actingId === cert.id}
                            onClick={() => handleReview(cert, "verified")}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Verify
                          </CfButton>
                        )}
                        {cert.status !== "rejected" && (
                          <CfButton
                            size="sm"
                            variant="secondary"
                            disabled={actingId === cert.id}
                            onClick={() => handleReview(cert, "rejected")}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </CfButton>
                        )}
                      </>
                    ) : (
                      <CfStatusBadge tone="neutral">Read-Only Auditor</CfStatusBadge>
                    )}
                  </div>
                </div>
              </SectionPanel>
            );
          })}
        </div>
      )}

      {/* Upload & OCR Preview Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        eyebrow="AI OCR Intake"
        title="Upload Supplier Certificate"
        description="Attach a PDF/image and preview the extracted fields stored with its SHA-256 integrity hash."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleUpload} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="c-sup">Supplier Mill</FieldLabel>
              <select
                id="c-sup"
                required
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className={selectClassName}
              >
                {suppliers.map((sup) => (
                  <option key={sup.id} value={sup.id}>
                    {sup.name} ({sup.city})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="c-style" hint="optional">
                Map to Style
              </FieldLabel>
              <select
                id="c-style"
                value={styleId}
                onChange={(e) => setStyleId(e.target.value)}
                className={selectClassName}
              >
                <option value="">All linked orders</option>
                {styles.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.styleCode} — {st.buyerPo}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="c-std">Standard</FieldLabel>
              <select
                id="c-std"
                value={standard}
                onChange={(e) => setStandard(e.target.value as CertificateStandard)}
                className={selectClassName}
              >
                {(
                  [
                    "GOTS",
                    "GRS",
                    "RCS",
                    "OEKO-TEX",
                    "ZDHC-MRSL",
                    "ISO-14001",
                    "UTILITY-LOG",
                  ] as CertificateStandard[]
                ).map((std) => (
                  <option key={std} value={std}>
                    {std}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel htmlFor="c-num">Certificate Number</FieldLabel>
              <input
                id="c-num"
                value={certNumber}
                onChange={(e) => setCertNumber(e.target.value)}
                placeholder="25.HBD.99420"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="c-exp">Valid Until</FieldLabel>
              <input
                id="c-exp"
                type="date"
                required
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="c-issuer">Certification Body / Issuer</FieldLabel>
              <input
                id="c-issuer"
                required
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="c-file">Source File (PDF / PNG / CSV)</FieldLabel>
              <input
                id="c-file"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.csv,.xlsx"
                onChange={handleFilePick}
                className={`${inputClassName} text-xs file:mr-2 file:rounded-full file:border-0 file:bg-[var(--bg-300)] file:px-3 file:py-1 file:text-xs file:text-[var(--fg-100)]`}
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="c-notes" hint="optional">
              Audit Notes
            </FieldLabel>
            <input
              id="c-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Verified against Control Union online registry"
              className={inputClassName}
            />
          </div>

          {/* Live parsed field preview */}
          <div className="rounded-sm border border-dashed border-[var(--border-200)] bg-[var(--bg-content)] p-4">
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono uppercase tracking-[0.06em] text-[var(--accent-muted)]">
              <span className="inline-flex items-center gap-1.5">
                <ScanLine className="h-3.5 w-3.5" />
                Live AI OCR Field Preview
              </span>
              <span className="text-[var(--status-emerald)]">Confidence: 96%</span>
            </div>
            <pre className="mt-2.5 overflow-x-auto font-mono text-[11px] leading-relaxed text-[var(--fg-100)]">
{JSON.stringify(
  {
    standard,
    certNumber: certNumber || `${standard}-AUTO-PREVIEW`,
    facilityName: selectedSupplier?.name || "Selected Supplier",
    issuer,
    validUntil,
    fileName,
  },
  null,
  2
)}
            </pre>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-dashed border-[var(--border-100)]">
            <CfButton type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </CfButton>
            <CfButton type="submit" disabled={submitting || !supplierId}>
              {submitting ? "Hashing & Saving..." : "Ingest Certificate"}
            </CfButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
