import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import jsQR from "jsqr";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import {
  appendAuditLog,
  consumeEmailVerificationToken,
  createEmailVerificationToken,
  getIdempotencyRecord,
  getStorageMode,
  listOutboxEmails,
  makeId,
  readDb,
  recordOutboxEmail,
  resetDbForTests,
  saveIdempotencyRecord,
  withDbTransaction,
  withOrgScope,
} from "@/lib/db";
import {
  getEmailProviderMode,
  sendEmailVerificationEmail,
  sendPasswordResetEmail,
  sendTeamInviteEmail,
} from "@/lib/email";
import { extractCertificateAndTelemetry, getOcrEngineMode } from "@/lib/ocr";
import {
  generateQrMatrix,
  QR_DARK_COLOR,
  QR_LIGHT_COLOR,
  renderCareLabelSvgString,
} from "@/lib/qr";
import {
  buildCertificateStorageKey,
  getCertificateBlob,
  getStorageCapabilities,
  putCertificateBlob,
  sanitizeStorageFileName,
  signCertificateFileUrl,
  verifyCertificateFileSignature,
} from "@/lib/storage";
import type { CertificateDoc, Organization, Supplier, User } from "@/lib/types";

const ENV_KEYS_TO_CLEAR = [
  "DATABASE_URL",
  "DATABASE_URL_POOLED",
  "POSTGRES_URL",
  "BLOB_READ_WRITE_TOKEN",
  "RESEND_API_KEY",
  "AI_GATEWAY_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "GEMINI_API_KEY",
  "OPENAI_API_KEY",
  "VERCEL",
  "AWS_LAMBDA_FUNCTION_NAME",
] as const;

let tempDir = "";
let sqlitePath = "";
let blobDir = "";
const savedEnv = new Map<string, string | undefined>();

function sha256Hex(bytes: Uint8Array): string {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function escapePdfLiteral(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function buildUncompressedPdf(lines: string[]): Uint8Array {
  const ops: string[] = [];
  let y = 740;
  for (const line of lines) {
    ops.push(`BT /F1 12 Tf 50 ${y} Td (${escapePdfLiteral(line)}) Tj ET`);
    y -= 20;
  }
  const stream = ops.join("\n");
  const streamLength = Buffer.byteLength(stream, "ascii");

  const header = Buffer.from("%PDF-1.4\n", "ascii");
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj\n",
    `5 0 obj\n<< /Length ${streamLength} >>\nstream\n${stream}\nendstream\nendobj\n`,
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
  const xrefLines = ["xref", `0 ${objects.length + 1}`, "0000000000 65535 f "];
  for (let i = 1; i < offsets.length; i += 1) {
    xrefLines.push(`${String(offsets[i]).padStart(10, "0")} 00000 n `);
  }
  const trailer = [
    ...xrefLines,
    "trailer",
    `<< /Size ${objects.length + 1} /Root 1 0 R >>`,
    "startxref",
    String(xrefOffset),
    "%%EOF",
    "",
  ].join("\n");

  chunks.push(Buffer.from(trailer, "ascii"));
  return new Uint8Array(Buffer.concat(chunks));
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace(/^#/, "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rasterizeQrMatrixToRgba(
  modules: boolean[][],
  quietZone = 4,
  scale = 6
): { data: Uint8ClampedArray; width: number; height: number } {
  const matrixSize = modules.length;
  const totalModules = matrixSize + quietZone * 2;
  const width = totalModules * scale;
  const height = totalModules * scale;
  const data = new Uint8ClampedArray(width * height * 4);

  const [lightR, lightG, lightB] = hexToRgb(QR_LIGHT_COLOR);
  const [darkR, darkG, darkB] = hexToRgb(QR_DARK_COLOR);

  // Fill entire image including quiet zone with #fffbf5
  for (let i = 0; i < width * height; i += 1) {
    const idx = i * 4;
    data[idx] = lightR;
    data[idx + 1] = lightG;
    data[idx + 2] = lightB;
    data[idx + 3] = 255;
  }

  for (let r = 0; r < matrixSize; r += 1) {
    for (let c = 0; c < matrixSize; c += 1) {
      if (!modules[r][c]) continue;
      const startY = (r + quietZone) * scale;
      const startX = (c + quietZone) * scale;
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          const px = ((startY + dy) * width + (startX + dx)) * 4;
          data[px] = darkR;
          data[px + 1] = darkG;
          data[px + 2] = darkB;
          data[px + 3] = 255;
        }
      }
    }
  }

  return { data, width, height };
}

beforeAll(async () => {
  for (const key of [
    ...ENV_KEYS_TO_CLEAR,
    "TRACERAIL_SQLITE_PATH",
    "TRACERAIL_BLOB_DIR",
  ]) {
    savedEnv.set(key, process.env[key]);
  }

  for (const key of ENV_KEYS_TO_CLEAR) {
    delete process.env[key];
  }

  const suffix = `${process.pid}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), `tracerail-phase1-${suffix}-`));
  sqlitePath = path.join(tempDir, "tracerail.sqlite");
  blobDir = path.join(tempDir, "blobs");

  process.env.TRACERAIL_SQLITE_PATH = sqlitePath;
  process.env.TRACERAIL_BLOB_DIR = blobDir;

  await resetDbForTests();
});

afterAll(async () => {
  await resetDbForTests();

  for (const [key, value] of savedEnv.entries()) {
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }

  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

describe("TraceRail Phase 1 Verification Suite", () => {
  it("1. SQL persistence, strict tenant isolation, full audit trail (>500 rows), rollback, and idempotency", async () => {
    expect(getStorageMode()).toBe("sqlite_disk");

    const initialDb = await readDb();
    const seedOrgId = "org_apex_knitwear";
    expect(initialDb.organizations.some((o) => o.id === seedOrgId)).toBe(true);
    const initialAuditCount = initialDb.auditLogs.length;

    const now = new Date().toISOString();
    const org2Id = makeId("org_t2");
    const supplier2Id = makeId("sup_t2");
    const cert2Id = makeId("cert_t2");
    const idempotencyKey = `idem_${crypto.randomBytes(6).toString("hex")}`;

    const org2: Organization = {
      id: org2Id,
      name: "Meghna Apparel Exports Ltd.",
      slug: `meghna-apparel-${org2Id}`,
      city: "Narayanganj",
      country: "Bangladesh",
      bgmeaId: "BGMEA-9012",
      plan: "factory",
      billingMode: "test",
      subscriptionStatus: "active",
      validUntil: "2027-12-31T00:00:00.000Z",
      quotas: {
        ocrScansUsed: 0,
        ocrScansLimit: 1000,
        whatsappChasesUsed: 0,
        whatsappChasesLimit: 500,
        supplierLimit: 50,
      },
      createdAt: now,
      updatedAt: now,
    };

    const supplier2: Supplier = {
      id: supplier2Id,
      orgId: org2Id,
      name: "Karnaphuli Knit Mills",
      banglaName: "কর্ণফুলী নিট মিলস",
      tier: "tier_2_dyeing",
      city: "Chattogram",
      contactName: "Tariq Hasan",
      whatsappNumber: "+8801711000222",
      uploadToken: `tok_${crypto.randomBytes(8).toString("hex")}`,
      status: "compliant",
      createdAt: now,
    };

    const cert2: CertificateDoc = {
      id: cert2Id,
      orgId: org2Id,
      supplierId: supplier2Id,
      standard: "GRS",
      certNumber: "ITK-GRS-BD-990011",
      issuer: "Intertek Bangladesh",
      validFrom: "2026-06-01",
      validUntil: "2027-06-01",
      status: "verified",
      fileName: "karnaphuli-grs.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 2048,
      sha256: sha256Hex(Buffer.from("%PDF-1.4\n%test\n", "ascii")),
      storageKey: buildCertificateStorageKey(org2Id, cert2Id, "karnaphuli-grs.pdf"),
      storageProvider: "local_disk",
      source: "dashboard",
      extracted: {
        certNumber: "ITK-GRS-BD-990011",
        standard: "GRS",
        facilityName: "Karnaphuli Knit Mills",
        validUntil: "2027-06-01",
        issuer: "Intertek Bangladesh",
        scopeSummary: "Recycled jersey dyeing and finishing",
        confidence: 0.94,
      },
      createdAt: now,
      updatedAt: now,
    };

    await withDbTransaction((db) => {
      db.organizations.push(org2);
      db.suppliers.push(supplier2);
      db.certificates.push(cert2);
      saveIdempotencyRecord(db, idempotencyKey, 201, cert2Id);
    });

    // Strict tenant isolation
    const org2Scope = await withOrgScope(org2Id);
    expect(org2Scope.org?.id).toBe(org2Id);
    expect(org2Scope.suppliers.map((s) => s.id)).toEqual([supplier2Id]);
    expect(org2Scope.certificates.map((c) => c.id)).toEqual([cert2Id]);
    expect(org2Scope.suppliers.every((s) => s.orgId === org2Id)).toBe(true);
    expect(org2Scope.certificates.every((c) => c.orgId === org2Id)).toBe(true);
    expect(org2Scope.suppliers.some((s) => s.orgId === seedOrgId)).toBe(false);
    expect(org2Scope.certificates.some((c) => c.orgId === seedOrgId)).toBe(false);
    expect(org2Scope.users.some((u) => u.orgId === seedOrgId)).toBe(false);
    expect(org2Scope.auditLogs.some((a) => a.orgId === seedOrgId)).toBe(false);

    const seedScope = await withOrgScope(seedOrgId);
    expect(seedScope.org?.id).toBe(seedOrgId);
    expect(seedScope.suppliers.length).toBeGreaterThan(0);
    expect(seedScope.certificates.length).toBe(6);
    expect(seedScope.suppliers.some((s) => s.orgId === org2Id)).toBe(false);
    expect(seedScope.certificates.some((c) => c.orgId === org2Id)).toBe(false);
    expect(seedScope.auditLogs.some((a) => a.orgId === org2Id)).toBe(false);

    // Append-only audit trail — verify 515 new rows are all retained (no 500-row truncation)
    const auditBatchSize = 515;
    await withDbTransaction((db) => {
      for (let i = 1; i <= auditBatchSize; i += 1) {
        appendAuditLog(db, {
          orgId: org2Id,
          actorId: "usr_audit_test",
          actorEmail: "auditor@meghna.bd",
          actorRole: "auditor",
          action: "certificate.inspected",
          targetType: "certificate",
          targetId: cert2Id,
          summary: `Audit trail entry #${i}`,
        });
      }
    });

    const dbAfterAudit = await readDb();
    expect(dbAfterAudit.auditLogs.length).toBe(initialAuditCount + auditBatchSize);
    expect(dbAfterAudit.auditLogs.filter((a) => a.orgId === org2Id).length).toBe(
      auditBatchSize
    );
    const org2ScopeAfterAudit = await withOrgScope(org2Id);
    expect(org2ScopeAfterAudit.auditLogs.length).toBe(auditBatchSize);

    // Verify idempotency key persistence
    const savedIdemp = getIdempotencyRecord(dbAfterAudit, idempotencyKey);
    expect(savedIdemp).not.toBeNull();
    expect(savedIdemp?.responseStatus).toBe(201);
    expect(savedIdemp?.resourceId).toBe(cert2Id);
    expect(getIdempotencyRecord(dbAfterAudit, "non-existent-key")).toBeNull();

    // Verify transaction rollback on throw leaves zero partial rows
    const rollbackOrgId = makeId("org_rb");
    const rollbackSupplierId = makeId("sup_rb");
    await expect(
      withDbTransaction((db) => {
        db.organizations.push({
          ...org2,
          id: rollbackOrgId,
          slug: `rollback-${rollbackOrgId}`,
        });
        db.suppliers.push({
          ...supplier2,
          id: rollbackSupplierId,
          orgId: rollbackOrgId,
        });
        throw new Error("Simulated transaction failure");
      })
    ).rejects.toThrow("Simulated transaction failure");

    const dbAfterRollback = await readDb();
    expect(dbAfterRollback.organizations.some((o) => o.id === rollbackOrgId)).toBe(false);
    expect(dbAfterRollback.suppliers.some((s) => s.id === rollbackSupplierId)).toBe(false);
  });

  it("2. Object storage round-trip, seed hash integrity, signed URL verification, and traversal sanitization", async () => {
    expect(getStorageCapabilities()).toBe("local_disk");

    // Round-trip binary PDF bytes
    const samplePdfBytes = buildUncompressedPdf([
      "TraceRail Blob Integrity Test",
      "Certificate No: TEST-BLOB-2026-001",
    ]);
    const expectedSha = sha256Hex(samplePdfBytes);
    const stored = await putCertificateBlob({
      orgId: "org_blob_test",
      certId: "cert_blob_test",
      fileName: "roundtrip-evidence.pdf",
      bytes: samplePdfBytes,
      mimeType: "application/pdf",
    });

    expect(stored.provider).toBe("local_disk");
    expect(stored.fileSizeBytes).toBe(samplePdfBytes.byteLength);
    expect(stored.sha256).toBe(expectedSha);

    const fetched = await getCertificateBlob({
      storageKey: stored.storageKey,
      storageProvider: stored.provider,
      orgId: "org_blob_test",
      certId: "cert_blob_test",
      fileName: "roundtrip-evidence.pdf",
      mimeType: "application/pdf",
    });

    expect(fetched).not.toBeNull();
    expect(fetched!.provider).toBe("local_disk");
    expect(fetched!.mimeType).toBe("application/pdf");
    expect(Buffer.from(fetched!.bytes).equals(Buffer.from(samplePdfBytes))).toBe(true);
    expect(sha256Hex(fetched!.bytes)).toBe(expectedSha);

    // Seed certificate hash & byteLength integrity for all 6 seeded certificates
    const seedScope = await withOrgScope("org_apex_knitwear");
    expect(seedScope.certificates).toHaveLength(6);

    for (const cert of seedScope.certificates) {
      const seedBlob = await getCertificateBlob({
        storageKey: cert.storageKey,
        storageProvider: cert.storageProvider,
        orgId: cert.orgId,
        certId: cert.id,
        fileName: cert.fileName,
        mimeType: cert.mimeType,
        standard: cert.standard,
        certNumber: cert.certNumber,
        issuer: cert.issuer,
        facilityName: cert.extracted.facilityName,
        validFrom: cert.validFrom,
        validUntil: cert.validUntil,
        scopeSummary: cert.extracted.scopeSummary,
      });

      expect(seedBlob, `Missing blob for ${cert.id}`).not.toBeNull();
      expect(seedBlob!.bytes.byteLength, `Size mismatch for ${cert.id}`).toBe(
        cert.fileSizeBytes
      );
      expect(sha256Hex(seedBlob!.bytes), `SHA-256 mismatch for ${cert.id}`).toBe(
        cert.sha256
      );
    }

    // Signed URL verification
    const validSignedUrl = signCertificateFileUrl({
      certId: "cert_gots_jamuna",
      scope: "org_apex_knitwear",
      ttlSeconds: 300,
    });
    const validParsed = new URL(validSignedUrl, "https://tracerail.vercel.app");
    const validExp = validParsed.searchParams.get("exp") ?? "";
    const validSig = validParsed.searchParams.get("sig") ?? "";

    expect(
      verifyCertificateFileSignature({
        certId: "cert_gots_jamuna",
        scope: "org_apex_knitwear",
        exp: validExp,
        sig: validSig,
      })
    ).toBe(true);

    const tamperedSig =
      validSig.slice(0, -1) + (validSig.endsWith("0") ? "1" : "0");
    expect(
      verifyCertificateFileSignature({
        certId: "cert_gots_jamuna",
        scope: "org_apex_knitwear",
        exp: validExp,
        sig: tamperedSig,
      })
    ).toBe(false);

    expect(
      verifyCertificateFileSignature({
        certId: "cert_gots_jamuna",
        scope: "org_other_tenant",
        exp: validExp,
        sig: validSig,
      })
    ).toBe(false);

    const expiredSignedUrl = signCertificateFileUrl({
      certId: "cert_gots_jamuna",
      scope: "org_apex_knitwear",
      ttlSeconds: -10,
    });
    const expiredParsed = new URL(expiredSignedUrl, "https://tracerail.vercel.app");
    expect(
      verifyCertificateFileSignature({
        certId: "cert_gots_jamuna",
        scope: "org_apex_knitwear",
        exp: expiredParsed.searchParams.get("exp") ?? "",
        sig: expiredParsed.searchParams.get("sig") ?? "",
      })
    ).toBe(false);

    // Path traversal sanitization
    const sanitizedName = sanitizeStorageFileName("../../../etc/passwd");
    expect(sanitizedName).toBe("passwd");
    expect(sanitizedName).not.toContain("..");
    expect(sanitizedName).not.toContain("/");
    expect(sanitizedName).not.toContain("\\");

    const sanitizedKey = buildCertificateStorageKey(
      "../../org_bad",
      "..\\..\\cert_bad",
      "../../secret/../invoice.pdf"
    );
    expect(sanitizedKey).not.toContain("..");
    expect(sanitizedKey).not.toContain("\\");
    expect(sanitizedKey.startsWith("certificates/")).toBe(true);
    expect(sanitizedKey.split("/")).toHaveLength(4);
    expect(sanitizedKey.endsWith("/invoice.pdf")).toBe(true);
  });

  it("3. Mathematical ISO QR matrix decodes cleanly via jsQR and care-label SVG resists XSS", () => {
    const targetUrl = "https://tracerail.vercel.app/passport/TR-2027-DNM-884";
    const matrix = generateQrMatrix(targetUrl);
    expect(matrix.size).toBeGreaterThanOrEqual(21);

    const { data, width, height } = rasterizeQrMatrixToRgba(matrix.modules, 4, 6);
    const decoded = jsQR(data, width, height);
    expect(decoded).not.toBeNull();
    expect(decoded?.data).toBe(targetUrl);

    const svg = renderCareLabelSvgString({
      passportId: "TR-2027-DNM-884",
      url: targetUrl,
      productName: 'Selvedge Denim <script>alert("xss")</script>',
      styleCode: 'DNM-<img src=x onerror=alert(1)>',
      manufacturerName: "Apex <script>evil()</script> Knitwear",
      bgmeaId: "BGMEA-4821",
      originCountry: "BD",
      composition: "70% Organic Cotton / 30% Recycled",
      recycledContentPercent: 30,
      schemaVersion: "EU-ESPR-DPP-2027.1",
    });

    expect(svg.startsWith("<svg ")).toBe(true);
    expect(svg.endsWith("</svg>")).toBe(true);
    expect(svg).toContain("TR-2027-DNM-884");
    expect(svg).toContain("EU-ESPR-DPP-2027.1");
    expect(svg).toContain("#151414");
    expect(svg).toContain("#fffbf5");
    expect(svg.toLowerCase()).not.toContain("<script");
    expect(svg).not.toContain("<img");
  });

  it("4. Real PDF text extraction and CSV/XLSX utility telemetry parsing", async () => {
    expect(getOcrEngineMode()).toBe("local_document_parser");

    // Real uncompressed PDF-1.4 document
    const pdfBytes = buildUncompressedPdf([
      "GOTS Scope Certificate",
      "Certificate No: CU-GOTS-BD-774120",
      "Issuer: Control Union Certifications",
      "Valid Until: 2028-06-30",
      "Facility: Savar Eco Yarn Ltd.",
    ]);

    const pdfResult = await extractCertificateAndTelemetry({
      bytes: pdfBytes,
      mimeType: "application/pdf",
      fileName: "savar-gots-2028.pdf",
      facilityName: "Fallback Mill",
    });

    expect(pdfResult.detectedStandard).toBe("GOTS");
    expect(pdfResult.extracted.certNumber).toBe("CU-GOTS-BD-774120");
    expect(pdfResult.extracted.issuer).toContain("Control Union");
    expect(pdfResult.extracted.validUntil).toBe("2028-06-30");
    expect(pdfResult.extracted.facilityName).toBe("Savar Eco Yarn Ltd.");
    expect(pdfResult.extracted.extractionEngine).toBe("pdf_text");

    // Real CSV utility telemetry
    const csvText = [
      "month,units_produced,water_liters,recycled_water_pct,electricity_kwh,solar_kwh,gas_m3",
      "2026-10,10000,80000,60,15000,3000,1000",
      "2026-11,10000,100000,70,17000,5000,1000",
      "",
    ].join("\n");

    const csvResult = await extractCertificateAndTelemetry({
      bytes: new Uint8Array(Buffer.from(csvText, "utf8")),
      mimeType: "text/csv",
      fileName: "padma-utility.csv",
      facilityName: "Padma Eco Dyeing Ltd.",
    });

    expect(csvResult.detectedStandard).toBe("UTILITY-LOG");
    expect(csvResult.extracted.extractionEngine).toBe("spreadsheet_telemetry");
    expect(csvResult.utilityMetrics).toBeDefined();
    expect(csvResult.utilityMetrics?.rowCount).toBe(2);
    expect(csvResult.utilityMetrics?.unitsProduced).toBe(20000);
    expect(csvResult.utilityMetrics?.totalWaterLiters).toBe(180000);
    expect(csvResult.utilityMetrics?.waterLitersPerUnit).toBe(9);
    expect(csvResult.utilityMetrics?.recycledWaterPercent).toBe(65.6);
    expect(csvResult.utilityMetrics?.totalEnergyKwh).toBe(32000);
    expect(csvResult.utilityMetrics?.energyKwhPerUnit).toBe(1.6);
    expect(csvResult.utilityMetrics?.totalGasM3).toBe(2000);
    // (32000 - 8000) * 0.62 + 2000 * 2.02 = 18920; 18920 / 20000 = 0.946 -> 0.95
    expect(csvResult.utilityMetrics?.estimatedCo2eKgPerUnit).toBe(0.95);

    // Real binary XLSX workbook with matching utility rows
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet([
      {
        month: "2026-10",
        units_produced: 10000,
        water_liters: 80000,
        recycled_water_pct: 60,
        electricity_kwh: 15000,
        solar_kwh: 3000,
        gas_m3: 1000,
      },
      {
        month: "2026-11",
        units_produced: 10000,
        water_liters: 100000,
        recycled_water_pct: 70,
        electricity_kwh: 17000,
        solar_kwh: 5000,
        gas_m3: 1000,
      },
    ]);
    XLSX.utils.book_append_sheet(workbook, sheet, "Telemetry");
    const xlsxBuffer = XLSX.write(workbook, {
      type: "buffer",
      bookType: "xlsx",
    }) as Buffer;

    const xlsxResult = await extractCertificateAndTelemetry({
      bytes: new Uint8Array(xlsxBuffer),
      mimeType:
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      fileName: "padma-utility.xlsx",
      facilityName: "Padma Eco Dyeing Ltd.",
    });

    expect(xlsxResult.detectedStandard).toBe("UTILITY-LOG");
    expect(xlsxResult.extracted.extractionEngine).toBe("spreadsheet_telemetry");
    expect(xlsxResult.utilityMetrics).toEqual(csvResult.utilityMetrics);
  });

  it("5. Transactional email outbox escaping and single-use email verification token lifecycle", async () => {
    expect(getEmailProviderMode()).toBe("local_outbox");

    const now = new Date().toISOString();
    const emailOrgId = makeId("org_eml");
    const userId = makeId("usr_eml");
    const userEmail = `verify-${crypto.randomBytes(4).toString("hex")}@example.bd`;

    const testOrg: Organization = {
      id: emailOrgId,
      name: "Savar Denim Labs Ltd.",
      slug: `savar-denim-${emailOrgId}`,
      city: "Savar",
      country: "Bangladesh",
      bgmeaId: "BGMEA-7722",
      plan: "pilot",
      billingMode: "test",
      subscriptionStatus: "trialing",
      validUntil: "2027-12-31T00:00:00.000Z",
      quotas: {
        ocrScansUsed: 0,
        ocrScansLimit: 200,
        whatsappChasesUsed: 0,
        whatsappChasesLimit: 100,
        supplierLimit: 10,
      },
      createdAt: now,
      updatedAt: now,
    };

    const testUser: User = {
      id: userId,
      orgId: emailOrgId,
      name: "Nadia Islam",
      email: userEmail,
      passwordHash: "salt:hash",
      role: "member",
      title: "Compliance Analyst",
      emailVerified: false,
      createdAt: now,
    };

    await withDbTransaction((db) => {
      db.organizations.push(testOrg);
      db.users.push(testUser);
    });

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await createEmailVerificationToken(userId, tokenHash, expiresAt);

    const verifyUrl = `https://tracerail.vercel.app/verify-email?token=${rawToken}`;
    const inviteUrl = "https://tracerail.vercel.app/login?invite=demo-seat";
    const resetUrl = "https://tracerail.vercel.app/reset-password?token=reset-demo";
    const xssName = 'Nadia <script>alert("xss")</script>';

    const verifyDispatch = await sendEmailVerificationEmail({
      toEmail: userEmail,
      userName: xssName,
      orgName: testOrg.name,
      verifyUrl,
    });
    const inviteDispatch = await sendTeamInviteEmail({
      toEmail: userEmail,
      userName: xssName,
      inviterName: "Farhana Rahman",
      orgName: testOrg.name,
      role: "member",
      activateUrl: inviteUrl,
    });
    const resetDispatch = await sendPasswordResetEmail({
      toEmail: userEmail,
      userName: xssName,
      resetUrl,
      expiresInMinutes: 30,
    });

    for (const dispatched of [verifyDispatch, inviteDispatch, resetDispatch]) {
      expect(dispatched.sent).toBe(true);
      expect(dispatched.provider).toBe("local_outbox");
      expect(dispatched.status).toBe("queued_local");
      expect(dispatched.htmlBody.toLowerCase()).not.toContain("<script");
      expect(dispatched.htmlBody).toContain("&lt;script&gt;");

      await recordOutboxEmail({
        orgId: emailOrgId,
        toEmail: dispatched.toEmail,
        subject: dispatched.subject,
        template: dispatched.template,
        htmlBody: dispatched.htmlBody,
        textBody: dispatched.textBody,
        provider: dispatched.provider,
        providerMessageId: dispatched.messageId,
        previewUrl: dispatched.previewUrl,
        status: dispatched.status,
      });
    }

    const outboxRows = await listOutboxEmails(emailOrgId);
    expect(outboxRows).toHaveLength(3);
    expect(outboxRows.map((e) => e.template).sort()).toEqual([
      "email_verification",
      "password_reset",
      "team_invite",
    ]);

    const byTemplate = new Map(outboxRows.map((e) => [e.template, e]));
    expect(byTemplate.get("email_verification")?.htmlBody).toContain(verifyUrl);
    expect(byTemplate.get("email_verification")?.textBody).toContain(verifyUrl);
    expect(byTemplate.get("team_invite")?.htmlBody).toContain(inviteUrl);
    expect(byTemplate.get("team_invite")?.textBody).toContain(inviteUrl);
    expect(byTemplate.get("password_reset")?.htmlBody).toContain(resetUrl);
    expect(byTemplate.get("password_reset")?.textBody).toContain(resetUrl);
    for (const row of outboxRows) {
      expect(row.htmlBody.toLowerCase()).not.toContain("<script");
    }

    // Consume verification token once -> succeeds and flips emailVerified in SQL
    const firstConsume = await consumeEmailVerificationToken(tokenHash);
    expect(firstConsume).toEqual({ ok: true, userId });

    const updatedScope = await withOrgScope(emailOrgId);
    const updatedUser = updatedScope.users.find((u) => u.id === userId);
    expect(updatedUser?.emailVerified).toBe(true);

    // Reusing the same token must fail
    const secondConsume = await consumeEmailVerificationToken(tokenHash);
    expect(secondConsume.ok).toBe(false);
  });
});
