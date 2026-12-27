"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ExternalLink,
  Plus,
  QrCode,
  Shirt,
  Sparkles,
  Trash2,
} from "lucide-react";
import { CfButton } from "@/components/cf/primitives";
import { useAuth } from "@/components/cf/auth-provider";
import {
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
  SkeletonBlock,
  styleStatusTone,
} from "@/components/dashboard/ui";
import { formatDate } from "@/lib/utils";
import type { CertificateDoc, CertificateStandard, StyleOrder, Supplier } from "@/lib/types";

const ALL_STANDARDS: CertificateStandard[] = [
  "GOTS",
  "GRS",
  "RCS",
  "OEKO-TEX",
  "ZDHC-MRSL",
  "ISO-14001",
  "UTILITY-LOG",
];

function unwrapArray<T>(payload: unknown, key: string): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    const rec = payload as Record<string, unknown>;
    if (Array.isArray(rec[key])) return rec[key] as T[];
    if (Array.isArray(rec.items)) return rec.items as T[];
  }
  return [];
}

export default function StylesPage() {
  const { user } = useAuth();
  const isReadOnly = user?.role === "auditor";

  const [styles, setStyles] = useState<StyleOrder[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [certificates, setCertificates] = useState<CertificateDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ tone: "success" | "error" | "warning"; message: string } | null>(null);
  const [mintingId, setMintingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [styleCode, setStyleCode] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [buyerPo, setBuyerPo] = useState("");
  const [productName, setProductName] = useState("");
  const [destinationPort, setDestinationPort] = useState("Rotterdam (NL)");
  const [quantity, setQuantity] = useState("35000");
  const [shipmentDate, setShipmentDate] = useState("2027-02-20");
  const [fabricComposition, setFabricComposition] = useState("80% Organic Cotton · 20% Recycled Poly");
  const [recycledPercent, setRecycledPercent] = useState("20");
  const [selectedSuppliers, setSelectedSuppliers] = useState<string[]>([]);
  const [selectedStandards, setSelectedStandards] = useState<CertificateStandard[]>([
    "GOTS",
    "OEKO-TEX",
  ]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, supRes, cRes] = await Promise.all([
        fetch("/api/styles", { cache: "no-store" }),
        fetch("/api/suppliers", { cache: "no-store" }),
        fetch("/api/certificates", { cache: "no-store" }),
      ]);
      if (!sRes.ok) {
        const d = await sRes.json().catch(() => ({}));
        throw new Error(extractErrorMessage(d, "Failed to load styles."));
      }
      const [sJson, supJson, cJson] = await Promise.all([
        sRes.json(),
        supRes.ok ? supRes.json() : [],
        cRes.ok ? cRes.json() : [],
      ]);
      setStyles(unwrapArray<StyleOrder>(sJson, "styles"));
      setSuppliers(unwrapArray<Supplier>(supJson, "suppliers"));
      setCertificates(unwrapArray<CertificateDoc>(cJson, "certificates"));
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not load EU buyer styles.",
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

  const toggleStandard = (std: CertificateStandard) => {
    setSelectedStandards((prev) =>
      prev.includes(std) ? prev.filter((item) => item !== std) : [...prev, std]
    );
  };

  const toggleSupplier = (id: string) => {
    setSelectedSuppliers((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBanner(null);
    if (selectedStandards.length === 0) {
      setBanner({ tone: "warning", message: "Select at least one required certificate standard." });
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/styles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          styleCode: styleCode.trim(),
          buyerName: buyerName.trim(),
          buyerPo: buyerPo.trim(),
          productName: productName.trim(),
          destinationPort: destinationPort.trim(),
          quantity: Number(quantity) || 10000,
          shipmentDate,
          fabricComposition: fabricComposition.trim(),
          recycledPercent: Number(recycledPercent) || 0,
          supplierIds: selectedSuppliers,
          requiredStandards: selectedStandards,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "error", message: extractErrorMessage(data, "Failed to create style.") });
        return;
      }
      setModalOpen(false);
      setStyleCode("");
      setBuyerName("");
      setBuyerPo("");
      setProductName("");
      setSelectedSuppliers([]);
      setBanner({ tone: "success", message: `Style ${styleCode.toUpperCase()} added to control tower.` });
      await load();
    } catch {
      setBanner({ tone: "error", message: "Network error while creating style." });
    } finally {
      setCreating(false);
    }
  };

  const handleMint = async (style: StyleOrder) => {
    setBanner(null);
    setMintingId(style.id);
    try {
      const res = await fetch("/api/passports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ styleId: style.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg = extractErrorMessage(data, "Cannot mint passport yet — missing or expired certificates.");
        setBanner({ tone: "warning", message: `${style.styleCode}: ${msg}` });
        return;
      }
      const passportId =
        data?.passport?.id || data?.id || style.passportId || "new passport";
      setBanner({
        tone: "success",
        message: `EU DPP 2027 minted for ${style.styleCode} (${passportId}). Ready for buyer QR scan.`,
      });
      await load();
    } catch {
      setBanner({ tone: "error", message: "Network error while minting passport." });
    } finally {
      setMintingId(null);
    }
  };

  const handleDelete = async (style: StyleOrder) => {
    setBanner(null);
    setDeletingId(style.id);
    try {
      const res = await fetch(`/api/styles/${style.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ tone: "error", message: extractErrorMessage(data, "Could not delete style.") });
        return;
      }
      setBanner({ tone: "success", message: `Archived ${style.styleCode}.` });
      await load();
    } catch {
      setBanner({ tone: "error", message: "Network error while deleting style." });
    } finally {
      setDeletingId(null);
    }
  };

  const computeCompliance = (style: StyleOrder) => {
    const req = style.requiredStandards;
    if (req.length === 0) return { met: 0, total: 0, pct: 100, missing: [] as CertificateStandard[] };
    const missing: CertificateStandard[] = [];
    let met = 0;
    for (const std of req) {
      const validDoc = certificates.find(
        (c) =>
          c.standard === std &&
          (c.status === "verified" || c.status === "expiring") &&
          (!c.styleId || c.styleId === style.id || style.supplierIds.includes(c.supplierId))
      );
      if (validDoc) {
        met += 1;
      } else {
        missing.push(std);
      }
    }
    return { met, total: req.length, pct: Math.round((met / req.length) * 100), missing };
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="EU Buyer Orders"
        title="Styles & Purchase Orders"
        description="Track fabric composition, required sub-tier certificates, and mint verifiable EU ESPR 2027 Digital Product Passports in one click."
        actions={
          !isReadOnly && (
            <CfButton size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              New Style / PO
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
        <div className="space-y-4">
          <SkeletonBlock className="h-44 w-full" />
          <SkeletonBlock className="h-44 w-full" />
        </div>
      ) : styles.length === 0 ? (
        <EmptyState
          icon={<Shirt className="h-5 w-5" />}
          title="No styles or POs yet"
          description="Add your first EU buyer purchase order to map Tier-2 suppliers and required certifications."
          action={
            !isReadOnly && (
              <CfButton size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" />
                Create first style
              </CfButton>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {styles.map((style) => {
            const comp = computeCompliance(style);
            const barColor =
              comp.pct === 100
                ? "bg-[var(--status-emerald)]"
                : comp.pct >= 50
                  ? "bg-[var(--status-amber)]"
                  : "bg-[var(--status-red)]";

            return (
              <SectionPanel key={style.id} bodyClassName="p-5 sm:p-6">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <CfStatusBadge tone={styleStatusTone(style.status)} dot className="uppercase">
                        {style.status.replace("_", " ")}
                      </CfStatusBadge>
                      <span className="font-mono text-xs font-medium text-[var(--fg-200)]">
                        {style.styleCode}
                      </span>
                      <span className="font-mono text-xs text-[var(--fg-300)]">
                        {style.buyerPo}
                      </span>
                      <span className="text-xs text-[var(--fg-300)]">· {style.buyerName}</span>
                    </div>

                    <div>
                      <h2 className="text-lg font-medium tracking-[-0.02em] text-[var(--fg-200)]">
                        {style.productName}
                      </h2>
                      <p className="mt-1 text-xs text-[var(--fg-300)]">
                        {style.fabricComposition} ·{" "}
                        <span className="font-mono tabular-nums text-[var(--fg-100)]">
                          {style.recycledPercent}% recycled
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono text-[var(--fg-300)]">
                      <span>Port: {style.destinationPort}</span>
                      <span className="tabular-nums">
                        Qty: {style.quantity.toLocaleString("en-US")} pcs
                      </span>
                      <span className="tabular-nums">Ship: {formatDate(style.shipmentDate)}</span>
                    </div>

                    {/* Required Standards */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {style.requiredStandards.map((std) => {
                        const missing = comp.missing.includes(std);
                        return (
                          <CfStatusBadge key={std} tone={missing ? "danger" : "success"}>
                            {std} {missing ? "✗" : "✓"}
                          </CfStatusBadge>
                        );
                      })}
                    </div>

                    {/* Compliance progress bar */}
                    <div className="max-w-md space-y-1.5 pt-1">
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <span className="text-[var(--fg-300)]">Evidence Readiness</span>
                        <span className="text-[var(--fg-100)] tabular-nums">
                          {comp.met}/{comp.total} standards ({comp.pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-300)]">
                        <div
                          className={`h-full rounded-full transition-all ${barColor}`}
                          style={{ width: `${comp.pct}%` }}
                        />
                      </div>
                      {comp.missing.length > 0 && (
                        <p className="flex items-center gap-1.5 text-[11px] text-[var(--status-amber)]">
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          Missing/expired valid proof for: {comp.missing.join(", ")}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Right actions */}
                  <div className="flex flex-wrap items-center gap-2 lg:flex-col lg:items-end lg:min-w-[200px]">
                    {style.passportId ? (
                      <Link
                        href={`/passport/${style.passportId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-[40px] items-center justify-center gap-2 rounded-full border border-[var(--accent-100)] bg-[rgba(255,94,31,0.1)] px-4 text-xs font-medium text-[var(--accent-muted)] hover:bg-[rgba(255,94,31,0.18)] transition-colors"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        <span>{style.passportId}</span>
                        <ExternalLink className="h-3 w-3" />
                      </Link>
                    ) : null}

                    {!isReadOnly && (
                      <CfButton
                        size="sm"
                        disabled={mintingId === style.id}
                        onClick={() => handleMint(style)}
                        className="w-auto lg:w-full"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {mintingId === style.id
                          ? "Minting..."
                          : style.passportId
                            ? "Re-Mint EU DPP 2027"
                            : "Mint EU DPP 2027"}
                      </CfButton>
                    )}

                    {!isReadOnly && user?.role === "owner" && (
                      <button
                        type="button"
                        disabled={deletingId === style.id}
                        onClick={() => handleDelete(style)}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-[var(--fg-300)] hover:text-[var(--status-red)] hover:bg-[var(--status-red)]/10 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        {deletingId === style.id ? "Archiving..." : "Archive"}
                      </button>
                    )}
                  </div>
                </div>
              </SectionPanel>
            );
          })}
        </div>
      )}

      {/* New Style Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        eyebrow="Create Order"
        title="New EU Buyer Style / PO"
        description="Define style specs, required compliance standards, and linked Tier-2/3 mills."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="st-code">Style Code</FieldLabel>
              <input
                id="st-code"
                required
                value={styleCode}
                onChange={(e) => setStyleCode(e.target.value)}
                placeholder="FLC-509-RCY"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="st-po">Buyer PO Number</FieldLabel>
              <input
                id="st-po"
                required
                value={buyerPo}
                onChange={(e) => setBuyerPo(e.target.value)}
                placeholder="PO-HM-2027-90512"
                className={inputClassName}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel htmlFor="st-buyer">Buyer Name</FieldLabel>
              <input
                id="st-buyer"
                required
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Nordic Retail AB"
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="st-port">EU Destination Port</FieldLabel>
              <input
                id="st-port"
                required
                value={destinationPort}
                onChange={(e) => setDestinationPort(e.target.value)}
                placeholder="Rotterdam (NL)"
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="st-name">Product Name</FieldLabel>
            <input
              id="st-name"
              required
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="Brushed Organic Fleece Hoodie (320 GSM)"
              className={inputClassName}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <FieldLabel htmlFor="st-qty">Quantity (pcs)</FieldLabel>
              <input
                id="st-qty"
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="st-recycled">Recycled %</FieldLabel>
              <input
                id="st-recycled"
                type="number"
                min={0}
                max={100}
                required
                value={recycledPercent}
                onChange={(e) => setRecycledPercent(e.target.value)}
                className={inputClassName}
              />
            </div>
            <div>
              <FieldLabel htmlFor="st-date">Shipment Date</FieldLabel>
              <input
                id="st-date"
                type="date"
                required
                value={shipmentDate}
                onChange={(e) => setShipmentDate(e.target.value)}
                className={inputClassName}
              />
            </div>
          </div>

          <div>
            <FieldLabel htmlFor="st-comp">Fabric Composition</FieldLabel>
            <input
              id="st-comp"
              required
              value={fabricComposition}
              onChange={(e) => setFabricComposition(e.target.value)}
              className={inputClassName}
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-[var(--fg-100)]">Required Standards</p>
            <div className="flex flex-wrap gap-2">
              {ALL_STANDARDS.map((std) => {
                const active = selectedStandards.includes(std);
                return (
                  <button
                    key={std}
                    type="button"
                    onClick={() => toggleStandard(std)}
                    className={`rounded-full border px-3 py-1 font-mono text-[11px] font-medium transition-colors cursor-pointer ${
                      active
                        ? "border-[var(--accent-100)] bg-[var(--accent-100)] text-[#fffbf5]"
                        : "border-[var(--border-100)] bg-[var(--bg-200)] text-[var(--fg-300)] hover:text-[var(--fg-100)]"
                    }`}
                  >
                    {std}
                  </button>
                );
              })}
            </div>
          </div>

          {suppliers.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-medium text-[var(--fg-100)]">Linked Suppliers</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {suppliers.map((sup) => {
                  const active = selectedSuppliers.includes(sup.id);
                  return (
                    <button
                      key={sup.id}
                      type="button"
                      onClick={() => toggleSupplier(sup.id)}
                      className={`rounded-sm border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                        active
                          ? "border-[var(--accent-100)] bg-[rgba(255,94,31,0.08)] text-[var(--fg-200)]"
                          : "border-[var(--border-100)] bg-[var(--bg-200)] text-[var(--fg-300)] hover:text-[var(--fg-100)]"
                      }`}
                    >
                      <p className="font-medium truncate">{sup.name}</p>
                      <p className="font-mono text-[10px] opacity-80">{sup.city}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-dashed border-[var(--border-100)]">
            <CfButton type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </CfButton>
            <CfButton type="submit" disabled={creating}>
              {creating ? "Creating..." : "Save Style / PO"}
            </CfButton>
          </div>
        </form>
      </Modal>
    </div>
  );
}
