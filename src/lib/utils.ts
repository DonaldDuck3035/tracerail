import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { CertificateStatus, PlanTier, SupplierTier } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(iso?: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function daysUntil(iso: string): number {
  const target = new Date(iso).getTime();
  if (Number.isNaN(target)) return 0;
  return Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
}

export function computeCertStatus(validUntil: string, current?: CertificateStatus): CertificateStatus {
  if (current === "rejected" || current === "pending_review") return current;
  const remaining = daysUntil(validUntil);
  if (remaining < 0) return "expired";
  if (remaining <= 30) return "expiring";
  return "verified";
}

export function formatCurrency(amount: number, currency: "BDT" | "USD"): string {
  if (currency === "BDT") {
    return `৳${amount.toLocaleString("en-US")}`;
  }
  return `$${amount.toLocaleString("en-US")}`;
}

export function formatTierLabel(tier: SupplierTier): string {
  switch (tier) {
    case "tier_2_dyeing":
      return "Tier-2 Dyeing & Finishing";
    case "tier_2_washing":
      return "Tier-2 Washing Plant";
    case "tier_2_accessories":
      return "Tier-2 Trims & Accessories";
    case "tier_3_spinning":
      return "Tier-3 Yarn & Spinning";
  }
}

export function formatPlanLabel(plan: PlanTier): string {
  switch (plan) {
    case "pilot":
      return "Pilot";
    case "factory":
      return "Factory";
    case "buying_house":
      return "Buying House";
    case "enterprise":
      return "Enterprise Group";
  }
}

export function buildWhatsAppChaseUrl(params: {
  phone: string;
  supplierName: string;
  uploadUrl: string;
  lang?: "bn" | "en";
}): string {
  const digits = params.phone.replace(/[^\d]/g, "");
  const message =
    params.lang === "en"
      ? `Assalamu Alaikum ${params.supplierName}, please upload your latest GOTS/GRS/OEKO-TEX certificates for EU 2027 DPP compliance (no login needed): ${params.uploadUrl}`
      : `আসসালামু আলাইকুম ${params.supplierName}, EU 2027 DPP কমপ্লায়েন্সের জন্য আপনার সর্বশেষ GOTS/GRS/OEKO-TEX সার্টিফিকেট নিচের লিংকে আপলোড করুন (কোনো লগইন লাগবে না): ${params.uploadUrl}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function getAppUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return "http://localhost:3000";
}
