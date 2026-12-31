"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Copy,
  Download,
  FileCheck2,
  FileText,
  Globe2,
  Loader2,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import {
  CfButton,
  CfLinkButton,
  GuideRail,
  HalftoneBand,
  StatusPill,
} from "@/components/cf/primitives";
import type { CertificateStandard, ExtractedCertData, SupplierTier } from "@/lib/types";
import { cn, formatDate, formatTierLabel } from "@/lib/utils";

type Lang = "en" | "bn";

interface SupplierPortalInfo {
  name: string;
  banglaName?: string;
  tier: SupplierTier | string;
  city: string;
  orgName: string;
  status?: string;
  recentUploadsCount: number;
  lastUploadAt?: string;
}

interface UploadReceipt {
  id: string;
  standard: CertificateStandard;
  certNumber: string;
  issuer: string;
  validUntil: string;
  fileName: string;
  fileSizeBytes: number;
  sha256: string;
  status: string;
  extracted: ExtractedCertData;
  fileUrl?: string;
  extractionEngine?: string;
  duplicate?: boolean;
}

const STANDARDS: {
  id: CertificateStandard;
  labelEn: string;
  labelBn: string;
  hintEn: string;
  hintBn: string;
}[] = [
  { id: "GOTS", labelEn: "GOTS", labelBn: "GOTS (অর্গানিক)", hintEn: "Organic Textile", hintBn: "অর্গানিক টেক্সটাইল" },
  { id: "GRS", labelEn: "GRS", labelBn: "GRS (রিসাইকেলড)", hintEn: "Global Recycled", hintBn: "গ্লোবাল রিসাইকেলড" },
  { id: "RCS", labelEn: "RCS", labelBn: "RCS", hintEn: "Recycled Claim", hintBn: "রিসাইকেলড ক্লেইম" },
  { id: "OEKO-TEX", labelEn: "OEKO-TEX", labelBn: "OEKO-TEX ১০০", hintEn: "Standard 100", hintBn: "স্ট্যান্ডার্ড ১০০" },
  { id: "ZDHC-MRSL", labelEn: "ZDHC-MRSL", labelBn: "ZDHC কেমিক্যাল", hintEn: "Chemical Safety", hintBn: "কেমিক্যাল ও পানি" },
  { id: "ISO-14001", labelEn: "ISO-14001", labelBn: "ISO-14001", hintEn: "Env. Management", hintBn: "পরিবেশ ব্যবস্থাপনা" },
  { id: "UTILITY-LOG", labelEn: "UTILITY-LOG", labelBn: "বিদ্যুৎ/পানি লগ", hintEn: "Water & Energy", hintBn: "গ্যাস, বিদ্যুৎ ও পানি" },
];

const TIER_BN: Record<string, string> = {
  tier_2_dyeing: "টিয়ার-২ ডাইং ও ফিনিশিং",
  tier_2_washing: "টিয়ার-২ ওয়াশিং প্ল্যান্ট",
  tier_2_accessories: "টিয়ার-২ ট্রিমস ও এক্সেসরিজ",
  tier_3_spinning: "টিয়ার-৩ ইয়ার্ন ও স্পিনিং",
};

const COPY = {
  en: {
    eyebrow: "Zero-Login Supplier Portal · No Password Needed",
    headline: "Upload your compliance certificate",
    subhead:
      "Requested by your buyer factory for EU Digital Product Passport (ESPR 2027) verification. Files are SHA-256 hashed and parsed automatically.",
    requestedBy: "Requested by Tier-1 Factory",
    supplierFacility: "Supplier Facility",
    recentUploads: "Recent uploads",
    location: "Location",
    standardLabel: "1. Select certificate standard",
    certNumberLabel: "2. Certificate number",
    optional: "optional",
    certNumberPlaceholder: "e.g. CU-GOTS-BD-849201 (auto-detected if blank)",
    expiryLabel: "3. Valid until (expiry date)",
    notesLabel: "4. Notes or lot reference",
    notesPlaceholder: "Optional batch/PO reference or renewal comment",
    fileLabel: "5. Attach certificate file",
    fileTypes: "PDF, PNG, JPEG, CSV, or XLSX · Max 5 MB",
    dropTitle: "Tap to upload or drag file here",
    dropSub: "Mobile camera photo of paper certificate or PDF scan accepted",
    demoBtn: "Use Quick Demo PDF Payload",
    demoBadge: "Instant test file attached",
    removeFile: "Remove",
    extractingNote: "Reading document fields automatically...",
    extractedPreviewLabel: "Auto-detected preview",
    extractUnavailable: "Auto-detection unavailable — you can still enter fields manually and submit.",
    submitBtn: "Verify & Submit Certificate",
    submitting: "Hashing & extracting...",
    errNoFile: "Please attach a certificate file or click 'Use Quick Demo PDF Payload'.",
    errTooBig: "File exceeds the 5 MB upload limit. Please compress and try again.",
    errUnsupported: "Unsupported file format. Upload PDF, PNG, JPEG, CSV, or XLSX.",
    errGeneric: "Upload failed. Please check your connection and try again.",
    invalidTitle: "Upload link expired or not found",
    invalidBody:
      "This supplier drop link is no longer active or was entered incorrectly. Ask your Tier-1 merchandiser on WhatsApp to send a fresh link.",
    invalidDemoCta: "Try live Gazipur demo link",
    backHome: "Back to overview",
    loadingText: "Verifying supplier link...",
    receiptEyebrow: "Submission Verified · SHA-256 Sealed",
    receiptTitle: "Certificate received and recorded",
    receiptSub:
      "Your Tier-1 buyer factory has been notified instantly. Keep this verification receipt for your records.",
    receiptDup: "Idempotent replay — already recorded",
    receiptStandard: "Standard",
    receiptCertNo: "Extracted Cert #",
    receiptIssuer: "Issuing Body",
    receiptExpiry: "Valid Until",
    receiptFacility: "Facility",
    receiptConfidence: "AI OCR Confidence",
    receiptScope: "Extracted Scope",
    receiptHash: "SHA-256 Integrity Digest",
    copyHash: "Copy hash",
    copied: "Copied",
    downloadSealedCopy: "Download sealed copy",
    uploadAnother: "Upload another document",
    viewPassport: "View live EU passport",
    securityNote:
      "Magic-byte validated · Rate-limited · Idempotency-Key protected · Encrypted in transit",
    idempotencyLabel: "Idempotency-Key",
  },
  bn: {
    eyebrow: "লগইন-ছাড়া সাপ্লায়ার পোর্টাল · কোনো পাসওয়ার্ড লাগবে না",
    headline: "আপনার কমপ্লায়েন্স সার্টিফিকেট আপলোড করুন",
    subhead:
      "EU ডিজিটাল প্রোডাক্ট পাসপোর্ট (ESPR 2027) যাচাইকরণের জন্য আপনার বায়ার ফ্যাক্টরি এই ফাইলটি চেয়েছে। ফাইলটি স্বয়ংক্রিয়ভাবে SHA-256 হ্যাশ ও যাচাই করা হবে।",
    requestedBy: "অনুরোধকারী টিয়ার-১ ফ্যাক্টরি",
    supplierFacility: "সাপ্লায়ার প্রতিষ্ঠান",
    recentUploads: "সাম্প্রতিক আপলোড",
    location: "অবস্থান",
    standardLabel: "১. সার্টিফিকেটের ধরন নির্বাচন করুন",
    certNumberLabel: "২. সার্টিফিকেট নম্বর",
    optional: "ঐচ্ছিক",
    certNumberPlaceholder: "যেমন: CU-GOTS-BD-849201 (ফাঁকা রাখলে AI শনাক্ত করবে)",
    expiryLabel: "৩. মেয়াদ শেষ হওয়ার তারিখ",
    notesLabel: "৪. মন্তব্য বা লট/PO রেফারেন্স",
    notesPlaceholder: "প্রয়োজনে ব্যাচ, PO নম্বর বা নবায়ন সংক্রান্ত নোট লিখুন",
    fileLabel: "৫. সার্টিফিকেট ফাইল সংযুক্ত করুন",
    fileTypes: "PDF, PNG, JPEG, CSV, অথবা XLSX · সর্বোচ্চ ৫ MB",
    dropTitle: "ফাইল আপলোড করতে ট্যাপ করুন বা এখানে টেনে আনুন",
    dropSub: "কাগজের সার্টিফিকেটের মোবাইলে তোলা স্পষ্ট ছবি বা PDF গ্রহণযোগ্য",
    demoBtn: "দ্রুত ডেমো PDF ব্যবহার করুন",
    demoBadge: "পরীক্ষামূলক PDF সংযুক্ত হয়েছে",
    removeFile: "সরান",
    extractingNote: "ডকুমেন্টের তথ্য স্বয়ংক্রিয়ভাবে বিশ্লেষণ হচ্ছে...",
    extractedPreviewLabel: "স্বয়ংক্রিয়ভাবে শনাক্তকৃত তথ্য",
    extractUnavailable: "স্বয়ংক্রিয় শনাক্তকরণ পাওয়া যায়নি — আপনি নিজে তথ্য লিখে জমা দিতে পারেন।",
    submitBtn: "যাচাই করে জমা দিন",
    submitting: "হ্যাশ ও AI যাচাই চলছে...",
    errNoFile: "অনুগ্রহ করে একটি ফাইল আপলোড করুন অথবা 'দ্রুত ডেমো PDF ব্যবহার করুন' বাটনে চাপ দিন।",
    errTooBig: "ফাইলের আকার ৫ MB-এর বেশি। ছোট ফাইল বা কম্প্রেস করে আবার চেষ্টা করুন।",
    errUnsupported: "অসমর্থিত ফাইল ফরম্যাট। PDF, PNG, JPEG, CSV, বা XLSX আপলোড করুন।",
    errGeneric: "আপলোড সম্পন্ন হয়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।",
    invalidTitle: "আপলোড লিংকটি মেয়াদোত্তীর্ণ বা পাওয়া যায়নি",
    invalidBody:
      "এই সাপ্লায়ার লিংকটি আর সক্রিয় নয় অথবা ভুলভাবে লেখা হয়েছে। আপনার টিয়ার-১ মার্চেন্ডাইজারের কাছ থেকে WhatsApp-এ নতুন লিংক চেয়ে নিন।",
    invalidDemoCta: "গাজীপুর ডেমো লিংক দেখুন",
    backHome: "মূল পাতায় ফিরে যান",
    loadingText: "সাপ্লায়ার লিংক যাচাই হচ্ছে...",
    receiptEyebrow: "জমা নিশ্চিত · SHA-256 সিলকৃত",
    receiptTitle: "সার্টিফিকেট সফলভাবে গৃহীত হয়েছে",
    receiptSub:
      "আপনার টিয়ার-১ বায়ার ফ্যাক্টরিকে তাৎক্ষণিকভাবে জানানো হয়েছে। প্রমাণ হিসেবে এই রসিদটি সংরক্ষণ করুন।",
    receiptDup: "পূর্বেই রেকর্ড করা হয়েছে (ডুপ্লিকেট সুরক্ষা)",
    receiptStandard: "স্ট্যান্ডার্ড",
    receiptCertNo: "সনাক্তকৃত সার্টিফিকেট নং",
    receiptIssuer: "ইস্যুকারী সংস্থা",
    receiptExpiry: "মেয়াদোত্তীর্ণের তারিখ",
    receiptFacility: "প্রতিষ্ঠান",
    receiptConfidence: "AI OCR নির্ভরযোগ্যতা",
    receiptScope: "স্কোপ সারাংশ",
    receiptHash: "SHA-256 ইন্টিগ্রিটি হ্যাশ",
    copyHash: "হ্যাশ কপি করুন",
    copied: "কপি হয়েছে",
    downloadSealedCopy: "সিলকৃত কপি ডাউনলোড করুন",
    uploadAnother: "আরেকটি সার্টিফিকেট আপলোড করুন",
    viewPassport: "লাইভ EU পাসপোর্ট দেখুন",
    securityNote:
      "ম্যাজিক-বাইট যাচাই · রেট-লিমিটেড · আইডেম্পোটেন্সি-কি সুরক্ষিত · নিরাপদ ট্রান্সমিশন",
    idempotencyLabel: "আইডেম্পোটেন্সি-কি",
  },
} as const;

const ACCEPTED_EXT = ".pdf,.png,.jpg,.jpeg,.csv,.xlsx";
const ALLOWED_MIME_LIST = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/csv",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);
const MAX_BYTES = 5 * 1024 * 1024;

function buildQuickDemoPdf(standard: CertificateStandard, facilityName: string): File {
  const safeName = facilityName.replace(/[^\x20-\x7E]/g, "");
  const stamp = new Date().toISOString().slice(0, 10);
  const content = [
    "%PDF-1.4",
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >> endobj",
    `4 0 obj << /Length 120 >> stream\nBT /F1 12 Tf 72 720 Td (TraceRail Demo ${standard} Certificate - ${safeName} - ${stamp}) Tj ET\nendstream endobj`,
    "xref",
    "0 5",
    "0000000000 65535 f ",
    "trailer << /Size 5 /Root 1 0 R >>",
    "startxref",
    "320",
    "%%EOF",
  ].join("\n");
  const blob = new Blob([content], { type: "application/pdf" });
  return new File(
    [blob],
    `tracerail-demo-${standard.toLowerCase()}-${stamp}.pdf`,
    { type: "application/pdf" }
  );
}

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `tr-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function defaultExpiryDate(): string {
  return new Date(Date.now() + 270 * 86_400_000).toISOString().slice(0, 10);
}

function parseSupplierPayload(data: Record<string, unknown>): SupplierPortalInfo | null {
  const nested = (data.supplier as Record<string, unknown> | undefined) ?? data;
  const org = data.organization as Record<string, unknown> | undefined;
  const name = typeof nested.name === "string" ? nested.name : "";
  if (!name) return null;
  return {
    name,
    banglaName: typeof nested.banglaName === "string" ? nested.banglaName : undefined,
    tier: typeof nested.tier === "string" ? nested.tier : "tier_2_dyeing",
    city: typeof nested.city === "string" ? nested.city : "Bangladesh",
    orgName:
      typeof org?.name === "string"
        ? org.name
        : typeof data.orgName === "string"
        ? data.orgName
        : typeof data.requestingOrgName === "string"
        ? data.requestingOrgName
        : typeof nested.orgName === "string"
        ? nested.orgName
        : "Apex Knitwear Ltd.",
    status: typeof nested.status === "string" ? nested.status : undefined,
    recentUploadsCount:
      typeof data.recentUploadsCount === "number"
        ? data.recentUploadsCount
        : typeof nested.recentUploadsCount === "number"
        ? nested.recentUploadsCount
        : typeof data.uploadsCount === "number"
        ? data.uploadsCount
        : 0,
    lastUploadAt:
      typeof nested.lastUploadAt === "string"
        ? nested.lastUploadAt
        : typeof data.lastUploadAt === "string"
        ? data.lastUploadAt
        : undefined,
  };
}

export function SupplierUploadClient({ token }: { token: string }) {
  const [lang, setLang] = useState<Lang>("en");
  const t = COPY[lang];

  const [loading, setLoading] = useState(true);
  const [supplier, setSupplier] = useState<SupplierPortalInfo | null>(null);
  const [invalidToken, setInvalidToken] = useState(false);

  const [standard, setStandard] = useState<CertificateStandard>("OEKO-TEX");
  const [certNumber, setCertNumber] = useState("");
  const [validUntil, setValidUntil] = useState(defaultExpiryDate());
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [isDemoFile, setIsDemoFile] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [extractHint, setExtractHint] = useState<{
    engine?: string;
    confidence?: number;
    certNumber?: string;
    validUntil?: string;
    warning?: string;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<UploadReceipt | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => generateIdempotencyKey());

  const fileInputRef = useRef<HTMLInputElement>(null);
  const defaultExpiryRef = useRef<string>(validUntil);
  const extractSeqRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setInvalidToken(false);
      try {
        const res = await fetch(`/api/supplier-upload/${encodeURIComponent(token)}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          if (!cancelled) setInvalidToken(true);
          return;
        }
        const raw = (await res.json()) as Record<string, unknown>;
        const parsed = parseSupplierPayload(raw);
        if (!parsed) {
          if (!cancelled) setInvalidToken(true);
          return;
        }
        if (!cancelled) setSupplier(parsed);
      } catch {
        if (!cancelled) setInvalidToken(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const runBackgroundExtract = useCallback(
    async (incoming: File) => {
      extractSeqRef.current += 1;
      const reqSeq = extractSeqRef.current;
      setExtracting(true);
      setExtractHint(null);

      try {
        const formData = new FormData();
        formData.append("file", incoming);
        formData.append("uploadToken", token);
        formData.append("standard", standard);

        const res = await fetch("/api/certificates/extract", {
          method: "POST",
          body: formData,
        });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (reqSeq !== extractSeqRef.current) return;

        if (!res.ok) {
          setExtractHint({ warning: t.extractUnavailable });
          return;
        }

        const extractedObj = (
          data.extracted && typeof data.extracted === "object" ? data.extracted : data
        ) as Record<string, unknown>;

        const detectedCertNo =
          typeof extractedObj.certNumber === "string" && extractedObj.certNumber.trim()
            ? extractedObj.certNumber.trim()
            : undefined;
        const detectedValidUntil =
          typeof extractedObj.validUntil === "string" &&
          /^\d{4}-\d{2}-\d{2}/.test(extractedObj.validUntil.trim())
            ? extractedObj.validUntil.trim().slice(0, 10)
            : undefined;
        const engine =
          typeof extractedObj.extractionEngine === "string"
            ? extractedObj.extractionEngine
            : typeof data.extractionEngine === "string"
              ? data.extractionEngine
              : typeof data.engine === "string"
                ? data.engine
                : undefined;
        const confidence =
          typeof extractedObj.confidence === "number"
            ? extractedObj.confidence
            : typeof data.confidence === "number"
              ? data.confidence
              : undefined;

        if (detectedCertNo) {
          setCertNumber((prev) => (prev.trim() ? prev : detectedCertNo));
        }
        if (detectedValidUntil) {
          setValidUntil((prev) =>
            !prev || prev === defaultExpiryRef.current ? detectedValidUntil : prev
          );
        }

        const warnings = [
          ...(Array.isArray(extractedObj.warnings) ? extractedObj.warnings : []),
          ...(Array.isArray(data.warnings) ? data.warnings : []),
        ].filter((w): w is string => typeof w === "string" && w.trim().length > 0);

        setExtractHint({
          engine,
          confidence,
          certNumber: detectedCertNo,
          validUntil: detectedValidUntil,
          warning: warnings[0],
        });
      } catch {
        if (reqSeq !== extractSeqRef.current) return;
        setExtractHint({ warning: t.extractUnavailable });
      } finally {
        if (reqSeq === extractSeqRef.current) {
          setExtracting(false);
        }
      }
    },
    [standard, t.extractUnavailable, token]
  );

  const acceptFile = useCallback(
    (incoming: File | null, demo = false) => {
      setErrorMsg(null);
      if (!incoming) return;
      if (incoming.size > MAX_BYTES) {
        setErrorMsg(t.errTooBig);
        return;
      }
      const lower = incoming.name.toLowerCase();
      const extAllowed =
        lower.endsWith(".pdf") ||
        lower.endsWith(".png") ||
        lower.endsWith(".jpg") ||
        lower.endsWith(".jpeg") ||
        lower.endsWith(".csv") ||
        lower.endsWith(".xlsx");
      if (incoming.type && !ALLOWED_MIME_LIST.has(incoming.type) && !extAllowed) {
        setErrorMsg(t.errUnsupported);
        return;
      }
      setFile(incoming);
      setIsDemoFile(demo);
      void runBackgroundExtract(incoming);
    },
    [runBackgroundExtract, t.errTooBig, t.errUnsupported]
  );

  const handleUseDemoFile = () => {
    const demo = buildQuickDemoPdf(standard, supplier?.name ?? "Gazipur Facility");
    acceptFile(demo, true);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0] ?? null;
    acceptFile(dropped, false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!file) {
      setErrorMsg(t.errNoFile);
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("standard", standard);
      if (certNumber.trim()) formData.append("certNumber", certNumber.trim());
      if (validUntil) formData.append("validUntil", validUntil);
      if (notes.trim()) formData.append("notes", notes.trim());

      const res = await fetch(`/api/supplier-upload/${encodeURIComponent(token)}`, {
        method: "POST",
        headers: {
          "Idempotency-Key": idempotencyKey,
        },
        body: formData,
      });

      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const msg =
          typeof data.error === "string"
            ? data.error
            : typeof data.message === "string"
            ? data.message
            : t.errGeneric;
        setErrorMsg(msg);
        return;
      }

      const apiReceipt = (data.receipt as Record<string, unknown> | undefined) ?? undefined;
      const cert = ((data.certificate ?? apiReceipt ?? data.cert ?? data) as Record<string, unknown>) || {};
      const extractedRaw = (apiReceipt?.extracted ??
        data.extracted ??
        cert.extracted ??
        {}) as Partial<ExtractedCertData>;

      const receiptFileUrl =
        (typeof apiReceipt?.fileUrl === "string" && apiReceipt.fileUrl) ||
        (typeof cert.fileUrl === "string" && cert.fileUrl) ||
        undefined;
      const extractionEngine =
        (typeof extractedRaw.extractionEngine === "string" && extractedRaw.extractionEngine) ||
        (typeof apiReceipt?.extractionEngine === "string" && apiReceipt.extractionEngine) ||
        (typeof cert.extractionEngine === "string" && cert.extractionEngine) ||
        undefined;

      const receiptPayload: UploadReceipt = {
        id:
          (typeof cert.id === "string" && cert.id) ||
          (typeof data.resourceId === "string" && data.resourceId) ||
          "cert_submitted",
        standard:
          (cert.standard as CertificateStandard) ||
          (apiReceipt?.standard as CertificateStandard) ||
          extractedRaw.standard ||
          standard,
        certNumber:
          (typeof cert.certNumber === "string" && cert.certNumber) ||
          (typeof apiReceipt?.certNumber === "string" && apiReceipt.certNumber) ||
          extractedRaw.certNumber ||
          certNumber ||
          "AUTO-VERIFIED",
        issuer:
          (typeof cert.issuer === "string" && cert.issuer) ||
          extractedRaw.issuer ||
          "Accredited Certifier",
        validUntil:
          (typeof cert.validUntil === "string" && cert.validUntil) ||
          extractedRaw.validUntil ||
          validUntil,
        fileName:
          (typeof cert.fileName === "string" && cert.fileName) || file.name,
        fileSizeBytes:
          typeof cert.fileSizeBytes === "number" ? cert.fileSizeBytes : file.size,
        sha256:
          (typeof cert.sha256 === "string" && cert.sha256) ||
          (typeof apiReceipt?.sha256 === "string" && apiReceipt.sha256) ||
          "sha256-recorded",
        status:
          (typeof cert.status === "string" && cert.status) ||
          (typeof apiReceipt?.status === "string" && apiReceipt.status) ||
          "pending_review",
        extracted: {
          certNumber: extractedRaw.certNumber || (cert.certNumber as string) || certNumber,
          standard: extractedRaw.standard || standard,
          facilityName: extractedRaw.facilityName || supplier?.name || "Supplier Facility",
          validUntil: extractedRaw.validUntil || validUntil,
          issuer: extractedRaw.issuer || "Accredited Certifier",
          scopeSummary:
            extractedRaw.scopeSummary ||
            (typeof data.message === "string"
              ? data.message
              : "Submitted via zero-login supplier portal"),
          confidence:
            typeof extractedRaw.confidence === "number" ? extractedRaw.confidence : 0.94,
          extractionEngine: extractedRaw.extractionEngine,
        },
        fileUrl: receiptFileUrl,
        extractionEngine,
        duplicate: Boolean(data.duplicate || data.idempotentReplay),
      };

      setReceipt(receiptPayload);
      setSupplier((prev) =>
        prev
          ? {
              ...prev,
              recentUploadsCount: receiptPayload.duplicate
                ? prev.recentUploadsCount
                : prev.recentUploadsCount + 1,
            }
          : prev
      );
    } catch {
      setErrorMsg(t.errGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  const resetForAnother = () => {
    extractSeqRef.current += 1;
    setExtracting(false);
    setExtractHint(null);
    setReceipt(null);
    setFile(null);
    setIsDemoFile(false);
    setCertNumber("");
    setNotes("");
    setErrorMsg(null);
    setIdempotencyKey(generateIdempotencyKey());
  };

  const handleCopyHash = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Clipboard blocked in some contexts
    }
  };

  const tierText = supplier
    ? lang === "bn"
      ? TIER_BN[supplier.tier] ?? formatTierLabel(supplier.tier as SupplierTier)
      : formatTierLabel(supplier.tier as SupplierTier)
    : "";

  return (
    <div className="py-6 sm:py-10">
      <GuideRail topSeam bottomSeam innerClassName="px-4 py-8 sm:px-8 sm:py-12">
        {/* Top bar: back link + English / বাংলা toggle */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-dashed border-[var(--border-100)] pb-5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--fg-300)] hover:text-[var(--fg-100)] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {t.backHome}
          </Link>

          <div
            role="group"
            aria-label="Language switch"
            className="inline-flex items-center rounded-full border border-[var(--border-100)] bg-[var(--bg-200)] p-1"
          >
            <Globe2 className="ml-2 mr-1 h-3.5 w-3.5 text-[var(--fg-300)]" />
            <button
              type="button"
              onClick={() => setLang("en")}
              aria-pressed={lang === "en"}
              className={cn(
                "h-7 rounded-full px-3 text-xs font-medium transition-colors cursor-pointer",
                lang === "en"
                  ? "bg-[var(--accent-100)] text-[#fffbf5]"
                  : "text-[var(--fg-300)] hover:text-[var(--fg-100)]"
              )}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLang("bn")}
              aria-pressed={lang === "bn"}
              className={cn(
                "h-7 rounded-full px-3 text-xs font-medium transition-colors cursor-pointer",
                lang === "bn"
                  ? "bg-[var(--accent-100)] text-[#fffbf5]"
                  : "text-[var(--fg-300)] hover:text-[var(--fg-100)]"
              )}
            >
              বাংলা
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="mx-auto max-w-[760px] py-16 text-center">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-[var(--accent-100)]" />
            <p className="mt-3 font-mono text-xs text-[var(--fg-300)]">{t.loadingText}</p>
          </div>
        )}

        {/* Invalid / Expired Token State */}
        {!loading && invalidToken && (
          <div className="mx-auto max-w-[600px] py-14 text-center">
            <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-sm border border-red-500/35 bg-red-500/10 text-red-500">
              <AlertCircle className="h-5 w-5" />
            </div>
            <h1 className="mt-5 text-2xl sm:text-3xl font-medium tracking-[-0.025em] text-[var(--fg-200)]">
              {t.invalidTitle}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-[var(--fg-300)]">{t.invalidBody}</p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <CfLinkButton href="/upload/demo-gazipur-dyeing" variant="primary" size="md">
                {t.invalidDemoCta}
                <ArrowRight className="h-4 w-4" />
              </CfLinkButton>
              <CfLinkButton href="/" variant="secondary" size="md">
                {t.backHome}
              </CfLinkButton>
            </div>
          </div>
        )}

        {/* Main Portal */}
        {!loading && supplier && !invalidToken && (
          <div className="mx-auto mt-7 max-w-[820px]">
            <h1 className="text-[30px] sm:text-[42px] font-medium leading-[1.04] tracking-[-0.025em] text-[var(--fg-200)]">
              {t.headline}
            </h1>
            <p className="mt-3 max-w-[660px] text-sm sm:text-base leading-relaxed text-[var(--fg-300)]">
              {t.subhead}
            </p>

            {/* Supplier & Requesting Tier-1 Context Strip */}
            <div className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-sm border border-[var(--border-100)] bg-[var(--border-100)] sm:grid-cols-3">
              <div className="bg-[var(--bg-200)] p-4">
                <div className="text-xs font-medium text-[var(--fg-300)]">
                  {t.requestedBy}
                </div>
                <div className="mt-1.5 text-sm font-medium text-[var(--fg-200)]">
                  {supplier.orgName}
                </div>
                <div className="mt-0.5 font-mono text-[11px] text-emerald-500">
                  EU ESPR 2027 Active
                </div>
              </div>
              <div className="bg-[var(--bg-200)] p-4">
                <div className="text-xs font-medium text-[var(--fg-300)]">
                  {t.supplierFacility}
                </div>
                <div className="mt-1.5 text-sm font-medium text-[var(--fg-200)]">
                  {lang === "bn" && supplier.banglaName ? supplier.banglaName : supplier.name}
                </div>
                <div className="mt-0.5 text-xs text-[var(--fg-300)]">
                  {tierText} · {supplier.city}
                </div>
              </div>
              <div className="bg-[var(--bg-200)] p-4 flex flex-col justify-between">
                <div className="text-xs font-medium text-[var(--fg-300)]">
                  {t.recentUploads}
                </div>
                <div className="mt-1 flex items-baseline gap-2">
                  <span className="font-mono text-2xl font-medium text-[var(--fg-200)] tabular-nums">
                    {supplier.recentUploadsCount}
                  </span>
                  {supplier.lastUploadAt && (
                    <span className="text-[11px] text-[var(--fg-300)]">
                      {formatDate(supplier.lastUploadAt)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* SUCCESS RECEIPT */}
            {receipt ? (
              <div className="mt-8 rounded-sm border border-emerald-500/40 bg-[var(--bg-200)] p-5 sm:p-8">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-2xl font-medium tracking-[-0.02em] text-[var(--fg-200)]">
                      {t.receiptTitle}
                    </h2>
                    <p className="mt-1.5 text-sm text-[var(--fg-300)]">{t.receiptSub}</p>
                  </div>
                  <StatusPill tone={receipt.duplicate ? "warning" : "success"}>
                    {receipt.duplicate
                      ? t.receiptDup
                      : `${Math.round(receipt.extracted.confidence * 100)}% OCR`}
                  </StatusPill>
                </div>

                <div className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-sm border border-[var(--border-100)] bg-[var(--border-100)] sm:grid-cols-2 lg:grid-cols-3">
                  <div className="bg-[var(--bg-100)] p-4">
                    <div className="text-xs font-medium text-[var(--fg-300)]">
                      {t.receiptStandard}
                    </div>
                    <div className="mt-1 font-mono text-sm font-medium text-[var(--accent-100)]">
                      {receipt.standard}
                    </div>
                  </div>
                  <div className="bg-[var(--bg-100)] p-4">
                    <div className="text-xs font-medium text-[var(--fg-300)]">
                      {t.receiptCertNo}
                    </div>
                    <div className="mt-1 font-mono text-sm font-medium text-[var(--fg-200)] break-all">
                      {receipt.extracted.certNumber || receipt.certNumber}
                    </div>
                  </div>
                  <div className="bg-[var(--bg-100)] p-4">
                    <div className="text-xs font-medium text-[var(--fg-300)]">
                      {t.receiptExpiry}
                    </div>
                    <div className="mt-1 font-mono text-sm font-medium text-[var(--fg-200)] tabular-nums">
                      {formatDate(receipt.extracted.validUntil || receipt.validUntil)}
                    </div>
                  </div>
                  <div className="bg-[var(--bg-100)] p-4">
                    <div className="text-xs font-medium text-[var(--fg-300)]">
                      {t.receiptIssuer}
                    </div>
                    <div className="mt-1 text-sm text-[var(--fg-200)]">
                      {receipt.extracted.issuer || receipt.issuer}
                    </div>
                  </div>
                  <div className="bg-[var(--bg-100)] p-4">
                    <div className="text-xs font-medium text-[var(--fg-300)]">
                      {t.receiptFacility}
                    </div>
                    <div className="mt-1 text-sm text-[var(--fg-200)]">
                      {receipt.extracted.facilityName}
                    </div>
                  </div>
                  <div className="bg-[var(--bg-100)] p-4">
                    <div className="text-xs font-medium text-[var(--fg-300)]">
                      {t.receiptConfidence}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-medium text-[var(--status-emerald)] tabular-nums">
                        {(receipt.extracted.confidence * 100).toFixed(1)}%
                      </span>
                      {(receipt.extractionEngine || receipt.extracted.extractionEngine) && (
                        <span className="rounded-full border border-dashed border-[var(--border-100)] bg-[var(--bg-200)] px-2 py-0.5 font-mono text-[10px] text-[var(--fg-300)]">
                          {receipt.extractionEngine || receipt.extracted.extractionEngine}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="mt-4 rounded-sm border border-[var(--border-100)] bg-[var(--bg-content)] p-4">
                  <div className="text-xs font-medium text-[var(--fg-300)]">
                    {t.receiptScope}
                  </div>
                  <p className="mt-1 text-xs sm:text-sm text-[var(--fg-100)]">
                    {receipt.extracted.scopeSummary}
                  </p>
                </div>

                <div className="mt-3 rounded-sm border border-[var(--border-100)] bg-[var(--bg-content)] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[var(--fg-300)]">
                      {t.receiptHash}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyHash(receipt.sha256)}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-100)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--fg-100)] hover:border-[var(--accent-100)] hover:text-[var(--accent-100)] cursor-pointer"
                    >
                      <Copy className="h-3 w-3" />
                      {copiedHash ? t.copied : t.copyHash}
                    </button>
                  </div>
                  <div className="mt-1.5 font-mono text-[11px] sm:text-xs text-[var(--fg-100)] break-all">
                    {receipt.sha256}
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <CfButton type="button" variant="primary" size="md" onClick={resetForAnother}>
                    <UploadCloud className="h-4 w-4" />
                    {t.uploadAnother}
                  </CfButton>
                  {receipt.fileUrl && /^(\/(?!\/)|https?:\/\/)/i.test(receipt.fileUrl) && (
                    <a
                      href={
                        receipt.fileUrl.includes("?")
                          ? `${receipt.fileUrl}&download=1`
                          : `${receipt.fileUrl}?download=1`
                      }
                      download={receipt.fileName || `${receipt.id}.pdf`}
                      className="inline-flex h-[42px] items-center justify-center gap-2 rounded-full border border-[var(--border-100)] bg-transparent px-5 text-sm font-medium tracking-[-0.01em] text-[var(--fg-100)] backdrop-blur-md transition-all duration-150 select-none hover:border-[var(--accent-100)] hover:bg-[rgba(255,94,31,0.06)] hover:text-[var(--accent-100)] active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-100)] whitespace-nowrap"
                    >
                      <Download className="h-4 w-4" />
                      {t.downloadSealedCopy}
                    </a>
                  )}
                  <CfLinkButton href="/passport/TR-2027-DNM-884" variant="secondary" size="md">
                    <FileCheck2 className="h-4 w-4" />
                    {t.viewPassport}
                  </CfLinkButton>
                  <CfLinkButton href="/" variant="ghost" size="md">
                    {t.backHome}
                  </CfLinkButton>
                </div>
              </div>
            ) : (
              /* UPLOAD FORM */
              <form
                onSubmit={handleSubmit}
                className="mt-8 space-y-6 rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] p-5 sm:p-8"
              >
                {/* Standard selector */}
                <div>
                  <label className="block text-sm font-medium text-[var(--fg-200)]">
                    {t.standardLabel}
                  </label>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                    {STANDARDS.map((item) => {
                      const active = standard === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setStandard(item.id)}
                          aria-pressed={active}
                          className={cn(
                            "rounded-sm border p-3 text-left transition-all cursor-pointer",
                            active
                              ? "border-[var(--accent-100)] bg-[rgba(255,94,31,0.12)]"
                              : "border-[var(--border-100)] bg-[var(--bg-100)] hover:border-[var(--border-200)]"
                          )}
                        >
                          <div
                            className={cn(
                              "font-mono text-xs font-medium",
                              active ? "text-[var(--accent-100)]" : "text-[var(--fg-200)]"
                            )}
                          >
                            {lang === "bn" ? item.labelBn : item.labelEn}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[var(--fg-300)]">
                            {lang === "bn" ? item.hintBn : item.hintEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Metadata row */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="certNumber"
                      className="flex items-center justify-between text-sm font-medium text-[var(--fg-200)]"
                    >
                      <span>{t.certNumberLabel}</span>
                      <span className="font-mono text-[10px] uppercase text-[var(--fg-300)]">
                        {t.optional}
                      </span>
                    </label>
                    <input
                      id="certNumber"
                      type="text"
                      value={certNumber}
                      onChange={(e) => setCertNumber(e.target.value)}
                      placeholder={t.certNumberPlaceholder}
                      className="mt-2 h-11 w-full rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)] px-3.5 font-mono text-xs sm:text-sm text-[var(--fg-100)] placeholder:text-[var(--fg-300)]/70 focus:border-[var(--accent-100)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="validUntil"
                      className="block text-sm font-medium text-[var(--fg-200)]"
                    >
                      {t.expiryLabel}
                    </label>
                    <input
                      id="validUntil"
                      type="date"
                      value={validUntil}
                      onChange={(e) => setValidUntil(e.target.value)}
                      className="mt-2 h-11 w-full rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)] px-3.5 font-mono text-xs sm:text-sm text-[var(--fg-100)] focus:border-[var(--accent-100)] focus:outline-none"
                    />
                  </div>
                </div>

                {/* Notes */}
                <div>
                  <label
                    htmlFor="notes"
                    className="flex items-center justify-between text-sm font-medium text-[var(--fg-200)]"
                  >
                    <span>{t.notesLabel}</span>
                    <span className="font-mono text-[10px] uppercase text-[var(--fg-300)]">
                      {t.optional}
                    </span>
                  </label>
                  <textarea
                    id="notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={t.notesPlaceholder}
                    className="mt-2 w-full rounded-sm border border-[var(--border-100)] bg-[var(--bg-100)] px-3.5 py-2.5 text-sm text-[var(--fg-100)] placeholder:text-[var(--fg-300)]/70 focus:border-[var(--accent-100)] focus:outline-none"
                  />
                </div>

                {/* Dropzone */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-sm font-medium text-[var(--fg-200)]">
                      {t.fileLabel}
                    </label>
                    <button
                      type="button"
                      onClick={handleUseDemoFile}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-100)]/45 bg-[rgba(255,94,31,0.1)] px-3 py-1 font-mono text-[11px] font-medium text-[var(--accent-100)] hover:bg-[rgba(255,94,31,0.18)] transition-colors cursor-pointer"
                    >
                      <Sparkles className="h-3 w-3" />
                      {t.demoBtn}
                    </button>
                  </div>

                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className={cn(
                      "mt-2.5 flex flex-col items-center justify-center rounded-sm border border-dashed px-4 py-9 text-center transition-colors cursor-pointer",
                      dragActive
                        ? "border-[var(--accent-100)] bg-[rgba(255,94,31,0.08)]"
                        : "border-[var(--border-200)] bg-[var(--bg-100)] hover:border-[var(--accent-100)]"
                    )}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ACCEPTED_EXT}
                      className="hidden"
                      onChange={(e) => acceptFile(e.target.files?.[0] ?? null, false)}
                    />
                    {file ? (
                      <div className="w-full max-w-[460px] rounded-sm border border-[var(--border-100)] bg-[var(--bg-200)] p-3.5 text-left">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-100)]" />
                            <div className="min-w-0">
                              <div className="truncate font-mono text-xs font-medium text-[var(--fg-200)]">
                                {file.name}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--fg-300)]">
                                <span>{formatBytes(file.size)}</span>
                                <span>·</span>
                                <span>{file.type || "document"}</span>
                                {isDemoFile && (
                                  <span className="text-emerald-500">({t.demoBadge})</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              extractSeqRef.current += 1;
                              setExtracting(false);
                              setExtractHint(null);
                              setFile(null);
                              setIsDemoFile(false);
                              if (fileInputRef.current) fileInputRef.current.value = "";
                            }}
                            aria-label={t.removeFile}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-100)] text-[var(--fg-300)] hover:border-red-500/50 hover:text-red-500 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {(extracting || extractHint) && (
                          <div className="mt-2.5 border-t border-dashed border-[var(--border-100)] pt-2.5 text-[11px] font-mono">
                            {extracting ? (
                              <span className="inline-flex items-center gap-1.5 text-[var(--fg-300)]">
                                <Loader2 className="h-3 w-3 animate-spin text-[var(--accent-100)]" />
                                {t.extractingNote}
                              </span>
                            ) : extractHint ? (
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-[var(--fg-300)]">
                                  {(extractHint.certNumber || extractHint.validUntil) && (
                                    <span className="text-[var(--status-emerald)]">
                                      {t.extractedPreviewLabel}
                                    </span>
                                  )}
                                  {extractHint.engine && (
                                    <span className="rounded-full border border-dashed border-[var(--border-100)] bg-[var(--bg-100)] px-2 py-0.5 text-[10px] text-[var(--fg-300)]">
                                      {extractHint.engine}
                                    </span>
                                  )}
                                  {typeof extractHint.confidence === "number" && (
                                    <span className="tabular-nums text-[var(--status-emerald)]">
                                      {Math.round(extractHint.confidence * 100)}%
                                    </span>
                                  )}
                                </div>
                                {(extractHint.certNumber || extractHint.validUntil) && (
                                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[var(--fg-100)] tabular-nums">
                                    {extractHint.certNumber && <span>#{extractHint.certNumber}</span>}
                                    {extractHint.validUntil && (
                                      <span>{formatDate(extractHint.validUntil)}</span>
                                    )}
                                  </div>
                                )}
                                {extractHint.warning && (
                                  <p className="text-[var(--status-amber)]">{extractHint.warning}</p>
                                )}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-100)] bg-[var(--bg-200)] text-[var(--accent-100)]">
                          <UploadCloud className="h-5 w-5" />
                        </div>
                        <div className="mt-3 text-sm font-medium text-[var(--fg-200)]">
                          {t.dropTitle}
                        </div>
                        <div className="mt-1 text-xs text-[var(--fg-300)]">{t.dropSub}</div>
                        <div className="mt-2 text-[11px] text-[var(--fg-300)]">
                          {t.fileTypes}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {/* Error Alert */}
                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-sm border border-red-500/40 bg-red-500/10 p-3.5 text-xs sm:text-sm text-red-500"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Submit Bar */}
                <div className="flex flex-col gap-4 border-t border-dashed border-[var(--border-100)] pt-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--fg-300)]">
                      <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                      {t.securityNote}
                    </div>
                    <div className="font-mono text-[10px] text-[var(--fg-300)]/80">
                      {t.idempotencyLabel}: {idempotencyKey.slice(0, 18)}…
                    </div>
                  </div>
                  <CfButton
                    type="submit"
                    variant="primary"
                    size="lg"
                    disabled={submitting}
                    className="w-full sm:w-auto"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {t.submitting}
                      </>
                    ) : (
                      <>
                        {t.submitBtn}
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </CfButton>
                </div>
              </form>
            )}
          </div>
        )}
      </GuideRail>
      <HalftoneBand heightClass="h-8" />
    </div>
  );
}
