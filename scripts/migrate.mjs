#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

function loadEnvLocalIfPresent() {
  const envPath = path.join(repoRoot, ".env.local");
  if (!fs.existsSync(envPath)) return;

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const normalized = line.startsWith("export ") ? line.slice(7).trim() : line;
    const eqIndex = normalized.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = normalized.slice(0, eqIndex).trim();
    let value = normalized.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

const SQLITE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  city TEXT NOT NULL,
  country TEXT NOT NULL,
  bgmea_id TEXT NOT NULL,
  plan TEXT NOT NULL,
  billing_mode TEXT NOT NULL,
  subscription_status TEXT NOT NULL,
  trial_ends_at TEXT,
  valid_until TEXT NOT NULL,
  quotas TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  title TEXT NOT NULL,
  is_demo INTEGER NOT NULL DEFAULT 0,
  email_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  last_login_at TEXT,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  name TEXT NOT NULL,
  bangla_name TEXT NOT NULL,
  tier TEXT NOT NULL,
  city TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  whatsapp_number TEXT NOT NULL,
  upload_token TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL,
  last_upload_at TEXT,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS styles (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  style_code TEXT NOT NULL,
  buyer_name TEXT NOT NULL,
  buyer_po TEXT NOT NULL,
  product_name TEXT NOT NULL,
  destination_port TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  shipment_date TEXT NOT NULL,
  fabric_composition TEXT NOT NULL,
  recycled_percent REAL NOT NULL,
  supplier_ids TEXT NOT NULL,
  required_standards TEXT NOT NULL,
  status TEXT NOT NULL,
  passport_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS certificates (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  supplier_id TEXT NOT NULL REFERENCES suppliers(id),
  style_id TEXT REFERENCES styles(id),
  standard TEXT NOT NULL,
  cert_number TEXT NOT NULL,
  issuer TEXT NOT NULL,
  valid_from TEXT NOT NULL,
  valid_until TEXT NOT NULL,
  status TEXT NOT NULL,
  file_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  storage_key TEXT,
  storage_provider TEXT,
  file_url TEXT,
  source TEXT NOT NULL,
  extracted TEXT NOT NULL,
  utility_metrics TEXT,
  notes TEXT,
  reviewed_by TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS passports (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  style_id TEXT NOT NULL REFERENCES styles(id),
  style_code TEXT NOT NULL,
  buyer_name TEXT NOT NULL,
  buyer_po TEXT NOT NULL,
  product_name TEXT NOT NULL,
  manufacturer_name TEXT NOT NULL,
  manufacturer_city TEXT NOT NULL,
  bgmea_id TEXT NOT NULL,
  origin_country TEXT NOT NULL,
  destination_port TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  composition TEXT NOT NULL,
  recycled_content_percent REAL NOT NULL,
  water_liters_per_unit REAL NOT NULL,
  energy_kwh_per_unit REAL NOT NULL,
  estimated_co2e_kg_per_unit REAL NOT NULL,
  espr_schema_version TEXT NOT NULL,
  status TEXT NOT NULL,
  proof_hash TEXT NOT NULL,
  chain_of_custody TEXT NOT NULL,
  certificate_ids TEXT NOT NULL,
  minted_at TEXT NOT NULL,
  minted_by TEXT NOT NULL,
  revoked_at TEXT
);

CREATE TABLE IF NOT EXISTS invoices (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  invoice_number TEXT NOT NULL UNIQUE,
  plan TEXT NOT NULL,
  currency TEXT NOT NULL,
  amount REAL NOT NULL,
  status TEXT NOT NULL,
  method TEXT NOT NULL,
  mode TEXT NOT NULL,
  reference TEXT NOT NULL,
  issued_at TEXT NOT NULL,
  due_at TEXT NOT NULL,
  paid_at TEXT
);

CREATE TABLE IF NOT EXISTS webhook_events (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  event_type TEXT NOT NULL,
  mode TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  signature_verified INTEGER NOT NULL DEFAULT 0,
  payload_summary TEXT NOT NULL,
  status TEXT NOT NULL,
  received_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  channel TEXT NOT NULL,
  severity TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  href TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  org_id TEXT NOT NULL REFERENCES organizations(id),
  actor_id TEXT NOT NULL,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  ip TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  key TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  response_status INTEGER NOT NULL,
  resource_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS email_outbox (
  id TEXT PRIMARY KEY,
  org_id TEXT REFERENCES organizations(id),
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  template TEXT NOT NULL,
  html_body TEXT NOT NULL,
  text_body TEXT NOT NULL,
  provider TEXT NOT NULL,
  provider_message_id TEXT,
  preview_url TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_organizations_created_at ON organizations (created_at);

CREATE INDEX IF NOT EXISTS idx_users_org_id ON users (org_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_created_at ON users (created_at);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user_id ON password_reset_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_token_hash ON password_reset_tokens (token_hash);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_created_at ON password_reset_tokens (created_at);

CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_user_id ON email_verification_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_token_hash ON email_verification_tokens (token_hash);
CREATE INDEX IF NOT EXISTS idx_email_verification_tokens_created_at ON email_verification_tokens (created_at);

CREATE INDEX IF NOT EXISTS idx_suppliers_org_id ON suppliers (org_id);
CREATE INDEX IF NOT EXISTS idx_suppliers_upload_token ON suppliers (upload_token);
CREATE INDEX IF NOT EXISTS idx_suppliers_created_at ON suppliers (created_at);

CREATE INDEX IF NOT EXISTS idx_styles_org_id ON styles (org_id);
CREATE INDEX IF NOT EXISTS idx_styles_created_at ON styles (created_at);

CREATE INDEX IF NOT EXISTS idx_certificates_org_id ON certificates (org_id);
CREATE INDEX IF NOT EXISTS idx_certificates_supplier_id ON certificates (supplier_id);
CREATE INDEX IF NOT EXISTS idx_certificates_style_id ON certificates (style_id);
CREATE INDEX IF NOT EXISTS idx_certificates_created_at ON certificates (created_at);

CREATE INDEX IF NOT EXISTS idx_passports_org_id ON passports (org_id);
CREATE INDEX IF NOT EXISTS idx_passports_style_id ON passports (style_id);
CREATE INDEX IF NOT EXISTS idx_passports_minted_at ON passports (minted_at);

CREATE INDEX IF NOT EXISTS idx_invoices_org_id ON invoices (org_id);
CREATE INDEX IF NOT EXISTS idx_invoices_issued_at ON invoices (issued_at);

CREATE INDEX IF NOT EXISTS idx_webhook_events_org_id ON webhook_events (org_id);
CREATE INDEX IF NOT EXISTS idx_webhook_events_received_at ON webhook_events (received_at);

CREATE INDEX IF NOT EXISTS idx_notifications_org_id ON notifications (org_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications (created_at);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_id ON audit_logs (org_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at);

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_created_at ON idempotency_keys (created_at);

CREATE INDEX IF NOT EXISTS idx_email_outbox_org_id ON email_outbox (org_id);
CREATE INDEX IF NOT EXISTS idx_email_outbox_to_email ON email_outbox (to_email);
CREATE INDEX IF NOT EXISTS idx_email_outbox_created_at ON email_outbox (created_at);

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
BEFORE UPDATE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only and cannot be updated');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
BEFORE DELETE ON audit_logs
BEGIN
  SELECT RAISE(ABORT, 'audit_logs is append-only and cannot be deleted');
END;
`;

async function migratePostgres(connectionString) {
  const migrationPath = path.join(repoRoot, "migrations", "001_initial_schema.sql");
  const sql = fs.readFileSync(migrationPath, "utf8");
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
    const tablesRes = await client.query(
      "SELECT COUNT(*)::int AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'"
    );
    const tableCount = tablesRes.rows[0]?.count ?? 14;
    console.log(
      `[tracerail:migrate] PostgreSQL migration applied (001_initial_schema.sql). Public tables: ${tableCount}.`
    );
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors after fatal failure
    }
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

async function migrateSqlite() {
  const targetPath =
    process.env.TRACERAIL_SQLITE_PATH || path.join(repoRoot, ".local-db", "tracerail.sqlite");
  const resolvedPath = path.resolve(targetPath);
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(resolvedPath);
  try {
    db.exec("PRAGMA journal_mode = WAL;");
    db.exec("PRAGMA busy_timeout = 5000;");
    db.exec("PRAGMA foreign_keys = ON;");

    db.exec("BEGIN IMMEDIATE;");
    try {
      db.exec(SQLITE_SCHEMA_SQL);
      db.exec("COMMIT;");
    } catch (err) {
      try {
        db.exec("ROLLBACK;");
      } catch {
        // Ignore rollback errors after fatal failure
      }
      throw err;
    }

    const row = db
      .prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .get();
    const journalRow = db.prepare("PRAGMA journal_mode;").get();
    console.log(
      `[tracerail:migrate] SQLite schema ready at ${resolvedPath} (journal_mode=${journalRow?.journal_mode ?? "unknown"}, tables=${row?.count ?? 0}).`
    );
  } finally {
    db.close();
  }
}

async function main() {
  loadEnvLocalIfPresent();
  const pgUrl =
    process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL || process.env.POSTGRES_URL;

  if (pgUrl) {
    await migratePostgres(pgUrl);
  } else {
    await migrateSqlite();
  }
}

main().catch((err) => {
  console.error("[tracerail:migrate] Migration failed:", err);
  process.exit(1);
});
