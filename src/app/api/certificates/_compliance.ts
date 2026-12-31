import type { CertificateStatus, DatabaseSchema } from "@/lib/types";
import { computeCertStatus } from "@/lib/utils";

export function recomputeSupplierAndStyleStatuses(
  db: DatabaseSchema,
  orgId: string,
  supplierId: string
): void {
  const supplier = db.suppliers.find(
    (s) => s.id === supplierId && s.orgId === orgId && !s.deletedAt
  );
  const orgCerts = db.certificates.filter(
    (c) => c.orgId === orgId && !c.deletedAt
  );

  if (supplier) {
    const supCerts = orgCerts.filter((c) => c.supplierId === supplier.id);
    if (supCerts.length === 0) {
      supplier.status = "invited";
    } else {
      const statuses: CertificateStatus[] = supCerts.map((c) =>
        computeCertStatus(c.validUntil, c.status)
      );
      if (statuses.some((s) => s === "expired" || s === "rejected")) {
        supplier.status = "blocked";
      } else if (statuses.some((s) => s === "expiring" || s === "pending_review")) {
        supplier.status = "warning";
      } else {
        supplier.status = "compliant";
      }
    }
  }

  for (const style of db.styles) {
    if (style.orgId !== orgId || style.deletedAt || style.status === "minted") {
      continue;
    }
    const relevantCerts = orgCerts.filter(
      (c) => c.styleId === style.id || style.supplierIds.includes(c.supplierId)
    );
    const hasExpired = style.requiredStandards.some((std) =>
      relevantCerts.some(
        (c) =>
          c.standard === std &&
          computeCertStatus(c.validUntil, c.status) === "expired"
      )
    );
    const allMet = style.requiredStandards.every((std) =>
      relevantCerts.some((c) => {
        if (c.standard !== std) return false;
        const st = computeCertStatus(c.validUntil, c.status);
        return st === "verified" || st === "expiring";
      })
    );
    style.status = hasExpired ? "blocked" : allMet ? "ready" : "at_risk";
    style.updatedAt = new Date().toISOString();
  }
}

function escapePdfAscii(input: string): string {
  return String(input ?? "")
    .replace(/[^\x20-\x7e]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .trim();
}

const MINIMAL_DEMO_JPEG_BASE64 =
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/2wBDAQUFBQcGBw4ICA4eFBEUHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh4eHh7/wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDx2iiitT4Q/9k=";

const MINIMAL_DEMO_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

export function buildDemoCertificateBytes(params: {
  standard: string;
  certNumber?: string;
  issuer?: string;
  facilityName: string;
  validUntil?: string;
  fileName: string;
  mimeType: string;
}): { bytes: Uint8Array; mimeType: string; fileName: string } {
  const lowerMime = params.mimeType.toLowerCase();
  const certNo = params.certNumber?.trim() || `${params.standard}-DEMO-2026`;
  const issuer = params.issuer?.trim() || "TraceRail Demo Certifier";
  const validUntil =
    params.validUntil?.trim() ||
    new Date(Date.now() + 270 * 86_400_000).toISOString().slice(0, 10);

  if (lowerMime === "text/csv" || params.fileName.toLowerCase().endsWith(".csv")) {
    const csv = [
      "month,units_produced,water_liters,recycled_water_pct,electricity_kwh,solar_kwh,gas_m3,cert_number,issuer,facility_name",
      `2026-10,25000,245000,58,42000,8400,5200,"${certNo.replace(/"/g, '""')}","${issuer.replace(/"/g, '""')}","${params.facilityName.replace(/"/g, '""')}"`,
      `2026-11,26000,249600,60,43160,9100,5400,"${certNo.replace(/"/g, '""')}","${issuer.replace(/"/g, '""')}","${params.facilityName.replace(/"/g, '""')}"`,
      "",
    ].join("\n");
    return {
      bytes: new Uint8Array(Buffer.from(csv, "utf8")),
      mimeType: "text/csv",
      fileName: params.fileName.toLowerCase().endsWith(".csv")
        ? params.fileName
        : `${params.fileName}.csv`,
    };
  }

  if (lowerMime === "text/plain") {
    const txt = [
      `TraceRail Compliance Record (${params.standard})`,
      `Certificate No: ${certNo}`,
      `Facility Name: ${params.facilityName}`,
      `Issuer: ${issuer}`,
      `Valid Until: ${validUntil}`,
      "",
    ].join("\n");
    return {
      bytes: new Uint8Array(Buffer.from(txt, "utf8")),
      mimeType: "text/plain",
      fileName: params.fileName,
    };
  }

  if (lowerMime === "image/jpeg") {
    return {
      bytes: new Uint8Array(Buffer.from(MINIMAL_DEMO_JPEG_BASE64, "base64")),
      mimeType: "image/jpeg",
      fileName: params.fileName,
    };
  }

  if (lowerMime === "image/png") {
    return {
      bytes: new Uint8Array(Buffer.from(MINIMAL_DEMO_PNG_BASE64, "base64")),
      mimeType: "image/png",
      fileName: params.fileName,
    };
  }

  const lines = [
    "TraceRail Compliance Evidence Artifact",
    `Standard: ${params.standard}`,
    `Certificate Number: ${certNo}`,
    `Facility Name: ${params.facilityName}`,
    `Issuer: ${issuer}`,
    `Valid Until: ${validUntil}`,
    `Source File: ${params.fileName}`,
  ];
  const ops = [
    "0.06 0.36 0.28 rg 36 690 540 66 re f",
    "1 1 1 rg BT /F2 18 Tf 56 720 Td (TraceRail Compliance Evidence) Tj ET",
    "0.10 0.12 0.11 rg",
    ...lines.map(
      (line, idx) =>
        `BT /F1 11 Tf 56 ${640 - idx * 24} Td (${escapePdfAscii(line)}) Tj ET`
    ),
  ];
  const stream = ops.join("\n");
  const header = Buffer.from("%PDF-1.4\n", "ascii");
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj\n",
    `6 0 obj\n<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];
  const chunks: Buffer[] = [header];
  const offsets: number[] = [0];
  let cursor = header.byteLength;
  for (const obj of objects) {
    offsets.push(cursor);
    const buf = Buffer.from(obj, "ascii");
    chunks.push(buf);
    cursor += buf.byteLength;
  }
  const xrefOffset = cursor;
  const trailer = [
    "xref",
    `0 ${objects.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.slice(1).map((o) => `${String(o).padStart(10, "0")} 00000 n `),
    "trailer",
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    "startxref",
    String(xrefOffset),
    "%%EOF",
    "",
  ].join("\n");
  chunks.push(Buffer.from(trailer, "ascii"));

  return {
    bytes: new Uint8Array(Buffer.concat(chunks)),
    mimeType: "application/pdf",
    fileName: params.fileName.toLowerCase().endsWith(".pdf")
      ? params.fileName
      : `${params.fileName.replace(/\.[^.]+$/, "")}.pdf`,
  };
}
