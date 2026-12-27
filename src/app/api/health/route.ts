import { NextResponse } from "next/server";
import { getStorageMode, readDb } from "@/lib/db";

const STARTED_AT = Date.now();

export async function GET() {
  const db = readDb();
  return NextResponse.json({
    status: "ok",
    service: "tracerail",
    schemaVersion: db.version,
    storageMode: getStorageMode(),
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.max(0, Math.floor((Date.now() - STARTED_AT) / 1000)),
    stats: {
      organizations: db.organizations.filter((o) => !o.deletedAt).length,
      users: db.users.filter((u) => !u.deletedAt).length,
      suppliers: db.suppliers.filter((s) => !s.deletedAt).length,
      styles: db.styles.filter((s) => !s.deletedAt).length,
      certificates: db.certificates.filter((c) => !c.deletedAt).length,
      passports: db.passports.length,
      webhookEvents: db.webhookEvents.length,
    },
  });
}
