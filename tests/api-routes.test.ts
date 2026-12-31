import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as demoLoginPost } from "@/app/api/auth/demo/route";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { POST as resetPasswordPost } from "@/app/api/auth/reset-password/route";
import {
  GET as verifyEmailGet,
  POST as verifyEmailPost,
} from "@/app/api/auth/verify-email/route";
import { GET as certificateFileGet } from "@/app/api/certificates/[id]/file/route";
import { POST as certificateExtractPost } from "@/app/api/certificates/extract/route";
import { POST as certificatesPost } from "@/app/api/certificates/route";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as passportQrGet } from "@/app/api/passports/[id]/qr/route";
import { POST as passportsPost } from "@/app/api/passports/route";
import { POST as stylesPost } from "@/app/api/styles/route";
import { POST as supplierUploadPost } from "@/app/api/supplier-upload/[token]/route";
import { POST as teamPost } from "@/app/api/team/route";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { resetDbForTests } from "@/lib/db";

const BASE_URL = "http://localhost:3005";
const HOST = "localhost:3005";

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
const savedEnv = new Map<string, string | undefined>();
let ownerToken = "";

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

function sameOriginHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    origin: BASE_URL,
    host: HOST,
    "x-forwarded-host": HOST,
    ...extra,
  };
}

function authCookieHeader(token: string): string {
  return `${SESSION_COOKIE_NAME}=${token}`;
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
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), `tracerail-api-${suffix}-`));
  process.env.TRACERAIL_SQLITE_PATH = path.join(tempDir, "tracerail.sqlite");
  process.env.TRACERAIL_BLOB_DIR = path.join(tempDir, "blobs");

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

describe("TraceRail Phase 1 API Route Integration Suite", () => {
  it("1. Health endpoint reports schema v1 and zero-config local capabilities", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      schemaVersion: number;
      capabilities: {
        database: string;
        blobStorage: string;
        ocrEngine: string;
        emailProvider: string;
      };
    };

    expect(body.status).toBe("ok");
    expect(body.schemaVersion).toBe(1);
    expect(body.capabilities).toEqual({
      database: "sqlite_disk",
      blobStorage: "local_disk",
      ocrEngine: "local_document_parser",
      emailProvider: "local_outbox",
    });
  });

  it("2. Enforces same-origin protection and issues verified demo owner session cookie", async () => {
    const crossOriginReq = new NextRequest(`${BASE_URL}/api/auth/demo`, {
      method: "POST",
      headers: {
        origin: "https://attacker.example",
        host: HOST,
        "x-forwarded-host": HOST,
        "content-type": "application/json",
      },
      body: JSON.stringify({ role: "owner" }),
    });
    const crossOriginRes = await demoLoginPost(crossOriginReq);
    expect(crossOriginRes.status).toBe(403);

    const loginReq = new NextRequest(`${BASE_URL}/api/auth/demo`, {
      method: "POST",
      headers: sameOriginHeaders({ "content-type": "application/json" }),
      body: JSON.stringify({ role: "owner" }),
    });
    const loginRes = await demoLoginPost(loginReq);
    expect(loginRes.status).toBe(200);

    const token = loginRes.cookies.get(SESSION_COOKIE_NAME)?.value ?? "";
    expect(token.length).toBeGreaterThan(20);
    ownerToken = token;

    const meReq = new NextRequest(`${BASE_URL}/api/auth/me`, {
      method: "GET",
      headers: { cookie: authCookieHeader(ownerToken) },
    });
    const meRes = await meGet(meReq);
    expect(meRes.status).toBe(200);
    const meBody = (await meRes.json()) as {
      user: { email: string };
      org: { id: string };
    };
    expect(meBody.user.email).toBe("owner@apexknitwear.bd");
    expect(meBody.org.id).toBe("org_apex_knitwear");
  });

  it("3. Handles zero-login supplier PDF upload and HMAC-signed file streaming", async () => {
    const pdfBytes = buildUncompressedPdf([
      "GOTS Scope Certificate",
      "Certificate No: CU-GOTS-BD-991122",
      "Issuer: Control Union Certifications",
      "Valid Until: 2028-09-30",
      "Facility: Padma Eco Dyeing Ltd.",
    ]);
    const expectedSha = sha256Hex(pdfBytes);

    const form = new FormData();
    form.append(
      "file",
      new File([Buffer.from(pdfBytes)], "padma-gots.pdf", {
        type: "application/pdf",
      })
    );

    const uploadReq = new NextRequest(
      `${BASE_URL}/api/supplier-upload/demo-gazipur-dyeing`,
      {
        method: "POST",
        headers: sameOriginHeaders(),
        body: form,
      }
    );
    const uploadRes = await supplierUploadPost(uploadReq, {
      params: Promise.resolve({ token: "demo-gazipur-dyeing" }),
    });
    expect(uploadRes.status).toBe(201);

    const uploadBody = (await uploadRes.json()) as {
      receipt: {
        id: string;
        sha256: string;
        fileUrl: string;
        extracted: { certNumber: string };
      };
    };
    const { receipt } = uploadBody;
    expect(receipt.sha256).toBe(expectedSha);
    expect(receipt.extracted.certNumber).toBe("CU-GOTS-BD-991122");
    expect(receipt.fileUrl.startsWith(`/api/certificates/${receipt.id}/file?`)).toBe(true);

    // Fetch exact bytes via HMAC-signed URL with NO session cookie
    const fileReq = new NextRequest(`${BASE_URL}${receipt.fileUrl}`, {
      method: "GET",
    });
    const fileRes = await certificateFileGet(fileReq, {
      params: Promise.resolve({ id: receipt.id }),
    });
    expect(fileRes.status).toBe(200);
    expect(fileRes.headers.get("x-content-sha256")).toBe(receipt.sha256);
    const downloadedBytes = new Uint8Array(await fileRes.arrayBuffer());
    expect(Buffer.from(downloadedBytes).equals(Buffer.from(pdfBytes))).toBe(true);

    // Tamper signature -> 403
    const tamperedUrl = new URL(`${BASE_URL}${receipt.fileUrl}`);
    const origSig = tamperedUrl.searchParams.get("sig") ?? "";
    const badSig = origSig.slice(0, -1) + (origSig.endsWith("0") ? "1" : "0");
    tamperedUrl.searchParams.set("sig", badSig);

    const tamperedReq = new NextRequest(tamperedUrl.toString(), { method: "GET" });
    const tamperedRes = await certificateFileGet(tamperedReq, {
      params: Promise.resolve({ id: receipt.id }),
    });
    expect(tamperedRes.status).toBe(403);
  });

  it("4. Flows CSV utility telemetry into style readiness, telemetry-weighted DPP minting, and care-label QR SVG", async () => {
    const csvText = [
      "month,units_produced,water_liters,recycled_water_pct,electricity_kwh,solar_kwh,gas_m3",
      "2026-10,10000,80000,60,15000,3000,1000",
      "2026-11,10000,100000,70,17000,5000,1000",
      "",
    ].join("\n");

    const extractForm = new FormData();
    extractForm.append("supplierId", "sup_jamuna_spin");
    extractForm.append(
      "file",
      new File([csvText], "jamuna-utility.csv", { type: "text/csv" })
    );

    const extractReq = new NextRequest(`${BASE_URL}/api/certificates/extract`, {
      method: "POST",
      headers: sameOriginHeaders({ cookie: authCookieHeader(ownerToken) }),
      body: extractForm,
    });
    const extractRes = await certificateExtractPost(extractReq);
    expect(extractRes.status).toBe(200);
    const extractBody = (await extractRes.json()) as {
      detectedStandard: string;
      utilityMetrics: {
        waterLitersPerUnit: number;
        energyKwhPerUnit: number;
        estimatedCo2eKgPerUnit: number;
      };
    };
    expect(extractBody.detectedStandard).toBe("UTILITY-LOG");
    expect(extractBody.utilityMetrics.waterLitersPerUnit).toBe(9);
    expect(extractBody.utilityMetrics.energyKwhPerUnit).toBe(1.6);
    expect(extractBody.utilityMetrics.estimatedCo2eKgPerUnit).toBe(0.95);

    // Persist CSV UTILITY-LOG certificate
    const certForm = new FormData();
    certForm.append("supplierId", "sup_jamuna_spin");
    certForm.append("standard", "UTILITY-LOG");
    certForm.append("validUntil", "2028-12-31");
    certForm.append(
      "file",
      new File([csvText], "jamuna-utility.csv", { type: "text/csv" })
    );

    const certReq = new NextRequest(`${BASE_URL}/api/certificates`, {
      method: "POST",
      headers: sameOriginHeaders({ cookie: authCookieHeader(ownerToken) }),
      body: certForm,
    });
    const certRes = await certificatesPost(certReq);
    expect(certRes.status).toBe(201);
    const certBody = (await certRes.json()) as {
      certificate: {
        status: string;
        utilityMetrics: { waterLitersPerUnit: number };
      };
    };
    expect(certBody.certificate.status).toBe("verified");
    expect(certBody.certificate.utilityMetrics.waterLitersPerUnit).toBe(9);

    // Create style requiring seeded GOTS + new UTILITY-LOG
    const styleReq = new NextRequest(`${BASE_URL}/api/styles`, {
      method: "POST",
      headers: sameOriginHeaders({
        cookie: authCookieHeader(ownerToken),
        "content-type": "application/json",
      }),
      body: JSON.stringify({
        styleCode: "ECO-KNIT-901",
        buyerName: "Arket Sweden AB",
        productName: "Organic Heavyweight Overshirt",
        supplierIds: ["sup_jamuna_spin"],
        requiredStandards: ["GOTS", "UTILITY-LOG"],
        recycledPercent: 25,
        quantity: 20000,
      }),
    });
    const styleRes = await stylesPost(styleReq);
    expect(styleRes.status).toBe(201);
    const styleBody = (await styleRes.json()) as {
      style: { id: string; status: string };
    };
    expect(styleBody.style.status).toBe("ready");

    // Mint telemetry-weighted passport
    const passportReq = new NextRequest(`${BASE_URL}/api/passports`, {
      method: "POST",
      headers: sameOriginHeaders({
        cookie: authCookieHeader(ownerToken),
        "content-type": "application/json",
      }),
      body: JSON.stringify({ styleId: styleBody.style.id }),
    });
    const passportRes = await passportsPost(passportReq);
    expect(passportRes.status).toBe(201);
    const passportBody = (await passportRes.json()) as {
      passport: {
        id: string;
        status: string;
        waterLitersPerUnit: number;
        energyKwhPerUnit: number;
        estimatedCo2eKgPerUnit: number;
      };
    };
    const { passport } = passportBody;
    expect(passport.status).toBe("verified");
    expect(passport.waterLitersPerUnit).toBe(9);
    expect(passport.energyKwhPerUnit).toBe(1.6);
    expect(passport.estimatedCo2eKgPerUnit).toBe(0.95);
    expect(
      passport.id.startsWith(`TR-${new Date().getFullYear()}-ECO-KNIT-901`)
    ).toBe(true);

    // Download care-label QR SVG
    const qrReq = new NextRequest(
      `${BASE_URL}/api/passports/${encodeURIComponent(passport.id)}/qr?mode=label&download=1`,
      { method: "GET" }
    );
    const qrRes = await passportQrGet(qrReq, {
      params: Promise.resolve({ id: passport.id }),
    });
    expect(qrRes.status).toBe(200);
    expect(qrRes.headers.get("content-type") ?? "").toContain("image/svg+xml");
    expect(qrRes.headers.get("content-disposition") ?? "").toContain("attachment");
    const svg = await qrRes.text();
    expect(svg).toContain(passport.id);
    expect(svg).toContain("#151414");
    expect(svg).toContain("#fffbf5");
    expect(svg.toLowerCase()).not.toContain("<script");
  });

  it("5. Completes team invite, password activation, login, and single-use email verification", async () => {
    const inviteReq = new NextRequest(`${BASE_URL}/api/team`, {
      method: "POST",
      headers: sameOriginHeaders({
        cookie: authCookieHeader(ownerToken),
        "content-type": "application/json",
      }),
      body: JSON.stringify({
        name: "Nadia Karim",
        email: "nadia.karim@apexknitwear.bd",
        role: "member",
        title: "ESG Analyst",
      }),
    });
    const inviteRes = await teamPost(inviteReq);
    expect(inviteRes.status).toBe(201);
    const inviteBody = (await inviteRes.json()) as {
      user: { emailVerified: boolean };
      invitePreviewUrl?: string;
    };
    expect(inviteBody.user.emailVerified).toBe(false);
    expect(inviteBody.invitePreviewUrl).toBeDefined();

    const inviteToken =
      new URL(inviteBody.invitePreviewUrl!, BASE_URL).searchParams.get("token") ?? "";
    expect(inviteToken.length).toBeGreaterThanOrEqual(16);

    // Activate account via single-use reset token
    const confirmReq = new NextRequest(`${BASE_URL}/api/auth/reset-password`, {
      method: "POST",
      headers: sameOriginHeaders({ "content-type": "application/json" }),
      body: JSON.stringify({
        action: "confirm",
        token: inviteToken,
        newPassword: "NadiaSecurePass2027!",
      }),
    });
    const confirmRes = await resetPasswordPost(confirmReq);
    expect(confirmRes.status).toBe(200);
    const confirmBody = (await confirmRes.json()) as { ok: boolean };
    expect(confirmBody.ok).toBe(true);

    // Log in as Nadia
    const loginReq = new NextRequest(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: sameOriginHeaders({ "content-type": "application/json" }),
      body: JSON.stringify({
        email: "nadia.karim@apexknitwear.bd",
        password: "NadiaSecurePass2027!",
      }),
    });
    const loginRes = await loginPost(loginReq);
    expect(loginRes.status).toBe(200);
    const nadiaToken = loginRes.cookies.get(SESSION_COOKIE_NAME)?.value ?? "";
    expect(nadiaToken.length).toBeGreaterThan(20);

    // Request verification email
    const sendVerifyReq = new NextRequest(`${BASE_URL}/api/auth/verify-email`, {
      method: "POST",
      headers: sameOriginHeaders({ cookie: authCookieHeader(nadiaToken) }),
    });
    const sendVerifyRes = await verifyEmailPost(sendVerifyReq);
    expect(sendVerifyRes.status).toBe(200);
    const sendVerifyBody = (await sendVerifyRes.json()) as {
      ok: boolean;
      previewUrl?: string;
    };
    expect(sendVerifyBody.ok).toBe(true);
    expect(sendVerifyBody.previewUrl).toBeDefined();

    const verifyToken =
      new URL(sendVerifyBody.previewUrl!).searchParams.get("token") ?? "";
    expect(verifyToken.length).toBeGreaterThanOrEqual(16);

    // Consume verification token via GET -> 307 redirect
    const verifyGetReq = new NextRequest(
      `${BASE_URL}/api/auth/verify-email?token=${encodeURIComponent(verifyToken)}`,
      { method: "GET" }
    );
    const verifyGetRes = await verifyEmailGet(verifyGetReq);
    expect(verifyGetRes.status).toBe(307);
    expect(verifyGetRes.headers.get("location") ?? "").toContain(
      "/dashboard/settings?verified=1"
    );

    // Confirm emailVerified is now true
    const nadiaMeReq = new NextRequest(`${BASE_URL}/api/auth/me`, {
      method: "GET",
      headers: { cookie: authCookieHeader(nadiaToken) },
    });
    const nadiaMeRes = await meGet(nadiaMeReq);
    expect(nadiaMeRes.status).toBe(200);
    const nadiaMeBody = (await nadiaMeRes.json()) as {
      user: { emailVerified: boolean };
    };
    expect(nadiaMeBody.user.emailVerified).toBe(true);

    // Reuse of verification token is rejected
    const replayReq = new NextRequest(
      `${BASE_URL}/api/auth/verify-email?token=${encodeURIComponent(verifyToken)}`,
      {
        method: "GET",
        headers: { accept: "application/json" },
      }
    );
    const replayRes = await verifyEmailGet(replayReq);
    expect(replayRes.status).toBe(400);
    const replayBody = (await replayRes.json()) as { ok: boolean };
    expect(replayBody.ok).toBe(false);
  });
});
