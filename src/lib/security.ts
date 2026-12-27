import crypto from "crypto";
import type { NextRequest } from "next/server";
import type { CertificateStandard, ExtractedCertData } from "./types";

const rateStore = new Map<string, { count: number; resetAt: number }>();

export function sanitizeText(value: unknown, maxLen = 240): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, maxLen);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

export function getClientIp(req: NextRequest): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  const realIp = req.headers.get("x-real-ip");
  if (realIp) return realIp.trim();
  return "127.0.0.1";
}

export function checkRateLimit(
  bucketKey: string,
  limit = 60,
  windowMs = 60_000
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  const now = Date.now();
  const existing = rateStore.get(bucketKey);

  if (!existing || existing.resetAt <= now) {
    rateStore.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: limit - 1, retryAfterSeconds: 0 };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds: 0,
  };
}

export function verifySameOrigin(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return true;

  const origin = req.headers.get("origin");
  if (!origin) return true; // non-browser API / server-to-server clients

  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host) return false;

  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

export const ALLOWED_MIME_TYPES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "text/csv",
  "text/plain",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export function validateMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 4) return false;
  if (mimeType === "application/pdf") {
    return bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46; // %PDF
  }
  if (mimeType === "image/png") {
    return bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet") {
    return bytes[0] === 0x50 && bytes[1] === 0x4b; // PK zip container
  }
  if (mimeType === "text/csv" || mimeType === "text/plain") {
    // Reject binary null bytes
    return !bytes.slice(0, 512).includes(0x00);
  }
  return false;
}

export function sha256Hex(input: string | Uint8Array): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

function getWebhookSecret(): string {
  return (
    process.env.TRACERAIL_WEBHOOK_SECRET ||
    "dev-tracerail-webhook-hmac-secret-2026-3a2b1c4d"
  );
}

export function signWebhookPayload(rawBody: string, timestamp: string): string {
  const mac = crypto
    .createHmac("sha256", getWebhookSecret())
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");
  return `t=${timestamp},v1=${mac}`;
}

export function verifyWebhookSignature(rawBody: string, headerValue: string | null): boolean {
  if (!headerValue) return false;
  const parts = Object.fromEntries(
    headerValue.split(",").map((chunk) => {
      const idx = chunk.indexOf("=");
      return idx > 0 ? [chunk.slice(0, idx).trim(), chunk.slice(idx + 1).trim()] : ["", ""];
    })
  );
  const timestamp = parts.t;
  const sig = parts.v1;
  if (!timestamp || !sig) return false;

  // Reject replay attacks older than 10 minutes
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > 600) {
    return false;
  }

  const expected = crypto
    .createHmac("sha256", getWebhookSecret())
    .update(`${timestamp}.${rawBody}`)
    .digest("hex");

  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export function simulateCertificateOcr(input: {
  standard: CertificateStandard;
  certNumber?: string;
  facilityName: string;
  validUntil?: string;
  issuer?: string;
  fileName: string;
}): ExtractedCertData {
  const defaultIssuerMap: Record<CertificateStandard, string> = {
    GOTS: "Control Union Certifications",
    GRS: "Intertek Bangladesh",
    RCS: "SGS Bangladesh Ltd.",
    "OEKO-TEX": "Hohenstein Institute",
    "ZDHC-MRSL": "ZDHC Approved MRSL Certifier",
    "ISO-14001": "Bureau Veritas BD",
    "UTILITY-LOG": "DESCO / WASA Monthly Verified Feed",
  };
  const scopeMap: Record<CertificateStandard, string> = {
    GOTS: "Organic cotton yarn dyeing & wet processing (Category PR0008)",
    GRS: "Post-consumer recycled polyester blend knitting & finishing",
    RCS: "Recycled claimed content chain-of-custody lot verification",
    "OEKO-TEX": "STANDARD 100 Class II — direct skin contact apparel",
    "ZDHC-MRSL": "Level 3 wastewater & chemical inventory conformance",
    "ISO-14001": "Environmental management system — industrial effluent & energy",
    "UTILITY-LOG": "Electricity, gas, boiler steam & ETP water consumption ledger",
  };

  const certNo =
    sanitizeText(input.certNumber, 64) ||
    `${input.standard}-BD-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

  const fallbackDate = new Date(Date.now() + 270 * 86_400_000).toISOString().slice(0, 10);

  return {
    certNumber: certNo,
    standard: input.standard,
    facilityName: sanitizeText(input.facilityName, 120),
    validUntil: sanitizeText(input.validUntil, 32) || fallbackDate,
    issuer: sanitizeText(input.issuer, 120) || defaultIssuerMap[input.standard],
    scopeSummary: `${scopeMap[input.standard]} · parsed from ${sanitizeText(input.fileName, 80)}`,
    confidence: 0.94,
  };
}
