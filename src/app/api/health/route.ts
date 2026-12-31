import { NextResponse } from "next/server";
import { getHealthStats, getStorageMode, readDb } from "@/lib/db";
import { getEmailProviderMode } from "@/lib/email";
import { getOcrEngineMode } from "@/lib/ocr";
import { getStorageCapabilities } from "@/lib/storage";

const STARTED_AT = Date.now();

export async function GET() {
  const [healthStats, db] = await Promise.all([getHealthStats(), readDb()]);
  return NextResponse.json({
    status: "ok",
    service: "tracerail",
    schemaVersion: db.version,
    storageMode: healthStats.storageMode,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.max(0, Math.floor((Date.now() - STARTED_AT) / 1000)),
    stats: {
      organizations: healthStats.organizations,
      users: healthStats.users,
      suppliers: healthStats.suppliers,
      styles: healthStats.styles,
      certificates: healthStats.certificates,
      passports: healthStats.passports,
      webhookEvents: db.webhookEvents.length,
      invoices: healthStats.invoices,
      auditLogs: healthStats.auditLogs,
      emailOutbox: healthStats.emailOutbox,
    },
    capabilities: {
      database: getStorageMode(),
      blobStorage: getStorageCapabilities(),
      ocrEngine: getOcrEngineMode(),
      emailProvider: getEmailProviderMode(),
    },
  });
}
