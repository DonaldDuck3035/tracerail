import crypto from "crypto";
import fs from "fs";
import path from "path";
import { Pool, type PoolClient } from "pg";
import { getDeterministicSeedFile } from "./storage";
import type {
  AuditLogEntry,
  CertificateDoc,
  CertificateStandard,
  CertificateStatus,
  DatabaseSchema,
  DigitalPassport,
  EmailVerificationToken,
  ExtractedCertData,
  Invoice,
  NotificationItem,
  Organization,
  OutboxEmail,
  PassportChainNode,
  PasswordResetToken,
  PlanTier,
  StyleOrder,
  StyleStatus,
  Supplier,
  SupplierTier,
  User,
  UserRole,
  UtilityTelemetryMetrics,
  WebhookEvent,
} from "./types";

const DB_VERSION = 1;

export type StorageMode = "postgres" | "sqlite_disk" | "sqlite_tmp";

export interface HealthStats {
  organizations: number;
  users: number;
  suppliers: number;
  styles: number;
  certificates: number;
  passports: number;
  invoices: number;
  auditLogs: number;
  emailOutbox: number;
  storageMode: StorageMode;
}

export interface OrgScopeData {
  org: Organization | null;
  users: User[];
  suppliers: Supplier[];
  styles: StyleOrder[];
  certificates: CertificateDoc[];
  passports: DigitalPassport[];
  invoices: Invoice[];
  webhookEvents: WebhookEvent[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
}

type SqlParam = string | number | boolean | null;
type SqlRow = Record<string, unknown>;
type SqliteInputParam = string | number | bigint | Uint8Array | null;

interface SqliteStatement {
  all(...params: SqliteInputParam[]): SqlRow[];
  run(...params: SqliteInputParam[]): { changes: number | bigint; lastInsertRowid: number | bigint };
}

interface SqliteDatabaseSync {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

interface SqliteModule {
  DatabaseSync: new (filename: string) => SqliteDatabaseSync;
}

interface SqlClient {
  driver: "postgres" | "sqlite";
  query(sql: string, params?: SqlParam[]): Promise<SqlRow[]>;
  execute(sql: string, params?: SqlParam[]): Promise<void>;
  execScript(sql: string): Promise<void>;
}

const PG_SCHEMA_SQL = `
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
  quotas JSONB NOT NULL,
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
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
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
  recycled_percent DOUBLE PRECISION NOT NULL,
  supplier_ids JSONB NOT NULL,
  required_standards JSONB NOT NULL,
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
  file_size_bytes BIGINT NOT NULL,
  sha256 TEXT NOT NULL,
  storage_key TEXT,
  storage_provider TEXT,
  file_url TEXT,
  source TEXT NOT NULL,
  extracted JSONB NOT NULL,
  utility_metrics JSONB,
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
  recycled_content_percent DOUBLE PRECISION NOT NULL,
  water_liters_per_unit DOUBLE PRECISION NOT NULL,
  energy_kwh_per_unit DOUBLE PRECISION NOT NULL,
  estimated_co2e_kg_per_unit DOUBLE PRECISION NOT NULL,
  espr_schema_version TEXT NOT NULL,
  status TEXT NOT NULL,
  proof_hash TEXT NOT NULL,
  chain_of_custody JSONB NOT NULL,
  certificate_ids JSONB NOT NULL,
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
  amount DOUBLE PRECISION NOT NULL,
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
  signature_verified BOOLEAN NOT NULL DEFAULT FALSE,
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
  read BOOLEAN NOT NULL DEFAULT FALSE,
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

CREATE OR REPLACE FUNCTION tracerail_prevent_audit_log_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only and cannot be modified or deleted';
END;
$$ LANGUAGE plpgsql;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger WHERE tgname = 'trg_audit_logs_append_only'
  ) THEN
    CREATE TRIGGER trg_audit_logs_append_only
      BEFORE UPDATE OR DELETE ON audit_logs
      FOR EACH ROW
      EXECUTE FUNCTION tracerail_prevent_audit_log_mutation();
  END IF;
END $$;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  ALTER TABLE organizations ENABLE ROW LEVEL SECURITY;
  DROP POLICY IF EXISTS organizations_tenant_isolation ON organizations;
  CREATE POLICY organizations_tenant_isolation ON organizations
    USING (
      NULLIF(current_setting('app.current_org_id', true), '') IS NOT NULL
      AND id = current_setting('app.current_org_id', true)
    )
    WITH CHECK (
      NULLIF(current_setting('app.current_org_id', true), '') IS NOT NULL
      AND id = current_setting('app.current_org_id', true)
    );

  FOREACH tbl IN ARRAY ARRAY[
    'users',
    'suppliers',
    'styles',
    'certificates',
    'passports',
    'invoices',
    'webhook_events',
    'notifications',
    'audit_logs',
    'email_outbox'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tbl || '_tenant_isolation', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON %I USING (NULLIF(current_setting(''app.current_org_id'', true), '''') IS NOT NULL AND org_id = current_setting(''app.current_org_id'', true)) WITH CHECK (NULLIF(current_setting(''app.current_org_id'', true), '''') IS NOT NULL AND org_id = current_setting(''app.current_org_id'', true))',
      tbl || '_tenant_isolation',
      tbl
    );
  END LOOP;

  FOREACH tbl IN ARRAY ARRAY[
    'password_reset_tokens',
    'email_verification_tokens'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tbl || '_tenant_isolation', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON %I USING (NULLIF(current_setting(''app.current_org_id'', true), '''') IS NOT NULL AND user_id IN (SELECT id FROM users WHERE org_id = current_setting(''app.current_org_id'', true))) WITH CHECK (NULLIF(current_setting(''app.current_org_id'', true), '''') IS NOT NULL AND user_id IN (SELECT id FROM users WHERE org_id = current_setting(''app.current_org_id'', true)))',
      tbl || '_tenant_isolation',
      tbl
    );
  END LOOP;
END $$;
`;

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

function getPgConnectionString(): string {
  return (
    process.env.DATABASE_URL_POOLED ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    ""
  ).trim();
}

function isServerlessRuntime(): boolean {
  return process.env.VERCEL === "1" || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
}

function getSqliteFilePath(): string {
  const configured = process.env.TRACERAIL_SQLITE_PATH?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  if (isServerlessRuntime()) {
    return path.join("/tmp", "tracerail.sqlite");
  }
  return path.join(process.cwd(), ".local-db", "tracerail.sqlite");
}

export function getStorageMode(): StorageMode {
  if (getPgConnectionString()) {
    return "postgres";
  }
  return isServerlessRuntime() ? "sqlite_tmp" : "sqlite_disk";
}

function hashSeedPassword(password: string): string {
  const salt = "tracerail_seed_salt_v1_bd2026";
  const key = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${key}`;
}

function isoDaysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

function dateDaysFromNow(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}

function buildSeedDb(): DatabaseSchema {
  const orgId = "org_apex_knitwear";
  const now = new Date().toISOString();

  const org: Organization = {
    id: orgId,
    name: "Apex Knitwear Ltd.",
    slug: "apex-knitwear",
    city: "Gazipur",
    country: "Bangladesh",
    bgmeaId: "BGMEA-4821",
    plan: "factory",
    billingMode: "test",
    subscriptionStatus: "active",
    trialEndsAt: isoDaysFromNow(14),
    validUntil: isoDaysFromNow(295),
    quotas: {
      ocrScansUsed: 142,
      ocrScansLimit: 1000,
      whatsappChasesUsed: 68,
      whatsappChasesLimit: 500,
      supplierLimit: 50,
    },
    createdAt: isoDaysFromNow(-70),
    updatedAt: now,
  };

  const users: User[] = [
    {
      id: "usr_owner_rafid",
      orgId,
      name: "Farhana Rahman",
      email: "owner@apexknitwear.bd",
      passwordHash: hashSeedPassword("DemoPass2027!"),
      role: "owner",
      title: "Director of Compliance",
      isDemo: true,
      emailVerified: true,
      createdAt: isoDaysFromNow(-70),
      lastLoginAt: now,
    },
    {
      id: "usr_admin_tanvir",
      orgId,
      name: "Tanvir Ahmed",
      email: "admin@apexknitwear.bd",
      passwordHash: hashSeedPassword("DemoPass2027!"),
      role: "admin",
      title: "Lead Merchandiser",
      isDemo: true,
      emailVerified: true,
      createdAt: isoDaysFromNow(-60),
    },
    {
      id: "usr_auditor_eu",
      orgId,
      name: "Elena Lindqvist",
      email: "auditor@nordic-retail.eu",
      passwordHash: hashSeedPassword("DemoPass2027!"),
      role: "auditor",
      title: "EU Buyer ESG Auditor",
      isDemo: true,
      emailVerified: true,
      createdAt: isoDaysFromNow(-20),
    },
  ];

  const suppliers: Supplier[] = [
    {
      id: "sup_padma_dyeing",
      orgId,
      name: "Padma Eco Dyeing Ltd.",
      banglaName: "পদ্মা ইকো ডাইং লিঃ",
      tier: "tier_2_dyeing",
      city: "Gazipur (Konabari)",
      contactName: "Kamrul Hasan",
      whatsappNumber: "+8801711002233",
      uploadToken: "demo-gazipur-dyeing",
      status: "warning",
      lastUploadAt: isoDaysFromNow(-6),
      createdAt: isoDaysFromNow(-65),
    },
    {
      id: "sup_meghna_wash",
      orgId,
      name: "Meghna Wash & Laser Co.",
      banglaName: "মেঘনা ওয়াশ অ্যান্ড লেজার",
      tier: "tier_2_washing",
      city: "Narayanganj (Fatullah)",
      contactName: "Sadia Islam",
      whatsappNumber: "+8801711445566",
      uploadToken: "meghna-wash-demo",
      status: "compliant",
      lastUploadAt: isoDaysFromNow(-3),
      createdAt: isoDaysFromNow(-62),
    },
    {
      id: "sup_jamuna_spin",
      orgId,
      name: "Jamuna Recycled Spinning",
      banglaName: "যমুনা রিসাইকেলড স্পিনিং",
      tier: "tier_3_spinning",
      city: "Mymensingh (Valuka)",
      contactName: "Mahmudul Karim",
      whatsappNumber: "+8801811778899",
      uploadToken: "jamuna-spin-demo",
      status: "compliant",
      lastUploadAt: isoDaysFromNow(-9),
      createdAt: isoDaysFromNow(-60),
    },
    {
      id: "sup_buriganga_trims",
      orgId,
      name: "Buriganga Trims & Zippers",
      banglaName: "বুড়িগঙ্গা ট্রিমস অ্যান্ড জিপার",
      tier: "tier_2_accessories",
      city: "Dhaka (Ashulia)",
      contactName: "Nafis Chowdhury",
      whatsappNumber: "+8801911223344",
      uploadToken: "buriganga-trims-demo",
      status: "blocked",
      lastUploadAt: isoDaysFromNow(-48),
      createdAt: isoDaysFromNow(-58),
    },
  ];

  const certificates: CertificateDoc[] = [
    {
      id: "cert_gots_jamuna",
      orgId,
      supplierId: "sup_jamuna_spin",
      styleId: "sty_dnm_884",
      standard: "GOTS",
      certNumber: "CU-GOTS-BD-849201",
      issuer: "Control Union Certifications",
      validFrom: dateDaysFromNow(-180),
      validUntil: dateDaysFromNow(185),
      status: "verified",
      fileName: "jamuna-gots-2026-2027.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 842110,
      sha256: "e8a9c41f7b2d6f1a0948e6c24f881a3d0a7e4b2c991d4f6a3b8c0d2e1f5a7b91",
      storageKey: "certificates/org_apex_knitwear/cert_gots_jamuna/jamuna-gots-2026-2027.pdf",
      storageProvider: "local_disk",
      source: "whatsapp_portal",
      extracted: {
        certNumber: "CU-GOTS-BD-849201",
        standard: "GOTS",
        facilityName: "Jamuna Recycled Spinning",
        validUntil: dateDaysFromNow(185),
        issuer: "Control Union Certifications",
        scopeSummary: "100% Organic & recycled combed cotton yarn spinning",
        confidence: 0.98,
      },
      reviewedBy: "Farhana Rahman",
      createdAt: isoDaysFromNow(-14),
      updatedAt: isoDaysFromNow(-14),
    },
    {
      id: "cert_grs_meghna",
      orgId,
      supplierId: "sup_meghna_wash",
      styleId: "sty_dnm_884",
      standard: "GRS",
      certNumber: "ITK-GRS-BD-33108",
      issuer: "Intertek Bangladesh",
      validFrom: dateDaysFromNow(-140),
      validUntil: dateDaysFromNow(225),
      status: "verified",
      fileName: "meghna-grs-scope.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 619044,
      sha256: "4b12d9e77a3f0c8812d4a5e6b7c89012f3a4b5c6d7e8f901a2b3c4d5e6f70819",
      storageKey: "certificates/org_apex_knitwear/cert_grs_meghna/meghna-grs-scope.pdf",
      storageProvider: "local_disk",
      source: "whatsapp_portal",
      extracted: {
        certNumber: "ITK-GRS-BD-33108",
        standard: "GRS",
        facilityName: "Meghna Wash & Laser Co.",
        validUntil: dateDaysFromNow(225),
        issuer: "Intertek Bangladesh",
        scopeSummary: "Low-impact ozone denim wash & water recycling",
        confidence: 0.96,
      },
      reviewedBy: "Tanvir Ahmed",
      createdAt: isoDaysFromNow(-10),
      updatedAt: isoDaysFromNow(-10),
    },
    {
      id: "cert_oekotex_padma",
      orgId,
      supplierId: "sup_padma_dyeing",
      styleId: "sty_dnm_884",
      standard: "OEKO-TEX",
      certNumber: "24.HBD.91204",
      issuer: "Hohenstein Institute",
      validFrom: dateDaysFromNow(-347),
      validUntil: dateDaysFromNow(18),
      status: "expiring",
      fileName: "padma-oekotex-std100.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 512884,
      sha256: "9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a2b1c0d9e8f7a6b5c4d3e2f1a0b9c8d",
      storageKey: "certificates/org_apex_knitwear/cert_oekotex_padma/padma-oekotex-std100.pdf",
      storageProvider: "local_disk",
      source: "whatsapp_portal",
      extracted: {
        certNumber: "24.HBD.91204",
        standard: "OEKO-TEX",
        facilityName: "Padma Eco Dyeing Ltd.",
        validUntil: dateDaysFromNow(18),
        issuer: "Hohenstein Institute",
        scopeSummary: "STANDARD 100 Class II — reactive dyed knit & denim fabrics",
        confidence: 0.93,
      },
      notes: "Renewal certificate requested via WhatsApp — expires in 18 days.",
      createdAt: isoDaysFromNow(-6),
      updatedAt: isoDaysFromNow(-6),
    },
    {
      id: "cert_zdhc_meghna",
      orgId,
      supplierId: "sup_meghna_wash",
      styleId: "sty_tee_410",
      standard: "ZDHC-MRSL",
      certNumber: "ZDHC-L3-88412",
      issuer: "ZDHC Gateway",
      validFrom: dateDaysFromNow(-90),
      validUntil: dateDaysFromNow(275),
      status: "verified",
      fileName: "meghna-zdhc-mrsl-l3.pdf",
      mimeType: "application/pdf",
      fileSizeBytes: 720410,
      sha256: "1a2b3c4d5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d9e0f1a2b",
      storageKey: "certificates/org_apex_knitwear/cert_zdhc_meghna/meghna-zdhc-mrsl-l3.pdf",
      storageProvider: "local_disk",
      source: "dashboard",
      extracted: {
        certNumber: "ZDHC-L3-88412",
        standard: "ZDHC-MRSL",
        facilityName: "Meghna Wash & Laser Co.",
        validUntil: dateDaysFromNow(275),
        issuer: "ZDHC Gateway",
        scopeSummary: "ClearStream wastewater conformance Level 3",
        confidence: 0.97,
      },
      reviewedBy: "Farhana Rahman",
      createdAt: isoDaysFromNow(-4),
      updatedAt: isoDaysFromNow(-4),
    },
    {
      id: "cert_iso_buriganga",
      orgId,
      supplierId: "sup_buriganga_trims",
      styleId: "sty_jkt_112",
      standard: "ISO-14001",
      certNumber: "BV-ISO14-BD-00419",
      issuer: "Bureau Veritas BD",
      validFrom: dateDaysFromNow(-380),
      validUntil: dateDaysFromNow(-14),
      status: "expired",
      fileName: "buriganga-iso14001-2025.jpg",
      mimeType: "image/jpeg",
      fileSizeBytes: 1204220,
      sha256: "7f6e5d4c3b2a1908f7e6d5c4b3a21908f7e6d5c4b3a21908f7e6d5c4b3a21908",
      storageKey: "certificates/org_apex_knitwear/cert_iso_buriganga/buriganga-iso14001-2025.jpg",
      storageProvider: "local_disk",
      source: "whatsapp_portal",
      extracted: {
        certNumber: "BV-ISO14-BD-00419",
        standard: "ISO-14001",
        facilityName: "Buriganga Trims & Zippers",
        validUntil: dateDaysFromNow(-14),
        issuer: "Bureau Veritas BD",
        scopeSummary: "Environmental management system — metal zippers & trims",
        confidence: 0.89,
      },
      notes: "EXPIRED: Shipment PO-IND-7741 blocked until renewed cert is uploaded.",
      createdAt: isoDaysFromNow(-48),
      updatedAt: isoDaysFromNow(-14),
    },
    {
      id: "cert_utility_padma",
      orgId,
      supplierId: "sup_padma_dyeing",
      styleId: "sty_tee_410",
      standard: "UTILITY-LOG",
      certNumber: "UTIL-PADMA-2026-Q4",
      issuer: "DESCO / WASA Monthly Feed",
      validFrom: dateDaysFromNow(-30),
      validUntil: dateDaysFromNow(60),
      status: "verified",
      fileName: "padma-q4-water-energy.csv",
      mimeType: "text/csv",
      fileSizeBytes: 42110,
      sha256: "3d4e5f6a7b8c9d0e1f2a3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e",
      storageKey: "certificates/org_apex_knitwear/cert_utility_padma/padma-q4-water-energy.csv",
      storageProvider: "local_disk",
      source: "whatsapp_portal",
      extracted: {
        certNumber: "UTIL-PADMA-2026-Q4",
        standard: "UTILITY-LOG",
        facilityName: "Padma Eco Dyeing Ltd.",
        validUntil: dateDaysFromNow(60),
        issuer: "DESCO / WASA Monthly Feed",
        scopeSummary: "Monthly boiler gas, electricity kWh & ETP recycled water ratio (62%)",
        confidence: 0.95,
      },
      utilityMetrics: {
        periodLabel: "2026-Q4",
        unitsProduced: 120000,
        totalWaterLiters: 1128000,
        recycledWaterPercent: 62,
        totalEnergyKwh: 201600,
        totalGasM3: 18400,
        waterLitersPerUnit: 9.4,
        energyKwhPerUnit: 1.68,
        estimatedCo2eKgPerUnit: 1.94,
        rowCount: 3,
      },
      reviewedBy: "Tanvir Ahmed",
      createdAt: isoDaysFromNow(-7),
      updatedAt: isoDaysFromNow(-7),
    },
  ];

  for (const cert of certificates) {
    const seedFile = getDeterministicSeedFile(cert.id, {
      certNumber: cert.certNumber,
      standard: cert.standard,
      issuer: cert.issuer,
      facilityName: cert.extracted.facilityName,
      validFrom: cert.validFrom,
      validUntil: cert.validUntil,
      scopeSummary: cert.extracted.scopeSummary,
    });
    if (seedFile) {
      cert.sha256 = seedFile.sha256;
      cert.fileSizeBytes = seedFile.fileSizeBytes;
      cert.mimeType = seedFile.mimeType;
      cert.fileName = seedFile.fileName;
      cert.storageKey = `certificates/${orgId}/${cert.id}/${seedFile.fileName}`;
    }
  }

  const styles: StyleOrder[] = [
    {
      id: "sty_dnm_884",
      orgId,
      styleCode: "DNM-884-OVS",
      buyerName: "Nordic Retail AB (H&M Group)",
      buyerPo: "PO-HM-2027-88412",
      productName: "Heavyweight Recycled Indigo Overshirt",
      destinationPort: "Rotterdam (NL)",
      quantity: 45000,
      shipmentDate: dateDaysFromNow(42),
      fabricComposition: "62% Organic Cotton · 38% GRS Recycled Cotton",
      recycledPercent: 38,
      supplierIds: ["sup_jamuna_spin", "sup_padma_dyeing", "sup_meghna_wash"],
      requiredStandards: ["GOTS", "GRS", "OEKO-TEX"],
      status: "minted",
      passportId: "TR-2027-DNM-884",
      createdAt: isoDaysFromNow(-28),
      updatedAt: isoDaysFromNow(-3),
    },
    {
      id: "sty_tee_410",
      orgId,
      styleCode: "TEE-410-ORG",
      buyerName: "Bestseller A/S",
      buyerPo: "PO-BS-2027-41099",
      productName: "Organic Jersey Crewneck Tee (220 GSM)",
      destinationPort: "Hamburg (DE)",
      quantity: 120000,
      shipmentDate: dateDaysFromNow(28),
      fabricComposition: "100% GOTS Organic Combed Cotton",
      recycledPercent: 18,
      supplierIds: ["sup_jamuna_spin", "sup_padma_dyeing", "sup_meghna_wash"],
      requiredStandards: ["GOTS", "ZDHC-MRSL", "UTILITY-LOG"],
      status: "minted",
      passportId: "TR-2027-TEE-410",
      createdAt: isoDaysFromNow(-21),
      updatedAt: isoDaysFromNow(-2),
    },
    {
      id: "sty_jkt_112",
      orgId,
      styleCode: "JKT-112-TEC",
      buyerName: "Inditex Europe",
      buyerPo: "PO-IND-2027-7741",
      productName: "Weather-Shield Utility Field Jacket",
      destinationPort: "Valencia (ES)",
      quantity: 28000,
      shipmentDate: dateDaysFromNow(16),
      fabricComposition: "70% Recycled Poly · 30% BCI Cotton",
      recycledPercent: 70,
      supplierIds: ["sup_padma_dyeing", "sup_buriganga_trims"],
      requiredStandards: ["OEKO-TEX", "ISO-14001"],
      status: "blocked",
      createdAt: isoDaysFromNow(-15),
      updatedAt: isoDaysFromNow(-1),
    },
  ];

  const passports: DigitalPassport[] = [
    {
      id: "TR-2027-DNM-884",
      orgId,
      styleId: "sty_dnm_884",
      styleCode: "DNM-884-OVS",
      buyerName: "Nordic Retail AB (H&M Group)",
      buyerPo: "PO-HM-2027-88412",
      productName: "Heavyweight Recycled Indigo Overshirt",
      manufacturerName: "Apex Knitwear Ltd.",
      manufacturerCity: "Gazipur, Bangladesh",
      bgmeaId: "BGMEA-4821",
      originCountry: "BD",
      destinationPort: "Rotterdam (NL)",
      quantity: 45000,
      composition: "62% Organic Cotton · 38% GRS Recycled Cotton",
      recycledContentPercent: 38,
      waterLitersPerUnit: 14.8,
      energyKwhPerUnit: 2.35,
      estimatedCo2eKgPerUnit: 3.12,
      esprSchemaVersion: "EU-ESPR-DPP-2027.1",
      status: "verified",
      proofHash: "sha256:8e4f91a2c7b30d5e6f119a4b8c2d3e7f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d",
      chainOfCustody: [
        {
          stage: "Yarn Spinning & Blending",
          tier: "Tier 3",
          facilityName: "Jamuna Recycled Spinning",
          location: "Valuka, Mymensingh",
          standard: "GOTS",
          certNumber: "CU-GOTS-BD-849201",
          status: "verified",
        },
        {
          stage: "Indigo Rope Dyeing",
          tier: "Tier 2",
          facilityName: "Padma Eco Dyeing Ltd.",
          location: "Konabari, Gazipur",
          standard: "OEKO-TEX",
          certNumber: "24.HBD.91204",
          status: "verified",
        },
        {
          stage: "Ozone Finishing & Wash",
          tier: "Tier 2",
          facilityName: "Meghna Wash & Laser Co.",
          location: "Fatullah, Narayanganj",
          standard: "GRS",
          certNumber: "ITK-GRS-BD-33108",
          status: "verified",
        },
        {
          stage: "Cut, Make & Trim (CMT)",
          tier: "Tier 1",
          facilityName: "Apex Knitwear Ltd.",
          location: "Gazipur, Bangladesh",
          status: "verified",
        },
        {
          stage: "Ocean Export Clearance",
          tier: "Export",
          facilityName: "Chattogram Port -> Rotterdam",
          location: "CTG / RTM",
          status: "verified",
        },
      ],
      certificateIds: ["cert_gots_jamuna", "cert_grs_meghna", "cert_oekotex_padma"],
      mintedAt: isoDaysFromNow(-3),
      mintedBy: "Farhana Rahman",
    },
    {
      id: "TR-2027-TEE-410",
      orgId,
      styleId: "sty_tee_410",
      styleCode: "TEE-410-ORG",
      buyerName: "Bestseller A/S",
      buyerPo: "PO-BS-2027-41099",
      productName: "Organic Jersey Crewneck Tee (220 GSM)",
      manufacturerName: "Apex Knitwear Ltd.",
      manufacturerCity: "Gazipur, Bangladesh",
      bgmeaId: "BGMEA-4821",
      originCountry: "BD",
      destinationPort: "Hamburg (DE)",
      quantity: 120000,
      composition: "100% GOTS Organic Combed Cotton",
      recycledContentPercent: 18,
      waterLitersPerUnit: 9.4,
      energyKwhPerUnit: 1.68,
      estimatedCo2eKgPerUnit: 1.94,
      esprSchemaVersion: "EU-ESPR-DPP-2027.1",
      status: "verified",
      proofHash: "sha256:2b7c4d9e1f0a8b3c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c",
      chainOfCustody: [
        {
          stage: "Combed Organic Yarn",
          tier: "Tier 3",
          facilityName: "Jamuna Recycled Spinning",
          location: "Valuka, Mymensingh",
          standard: "GOTS",
          certNumber: "CU-GOTS-BD-849201",
          status: "verified",
        },
        {
          stage: "Wet Processing & ETP",
          tier: "Tier 2",
          facilityName: "Meghna Wash & Laser Co.",
          location: "Fatullah, Narayanganj",
          standard: "ZDHC-MRSL",
          certNumber: "ZDHC-L3-88412",
          status: "verified",
        },
        {
          stage: "Utility Metering Log",
          tier: "Tier 2",
          facilityName: "Padma Eco Dyeing Ltd.",
          location: "Konabari, Gazipur",
          standard: "UTILITY-LOG",
          certNumber: "UTIL-PADMA-2026-Q4",
          status: "verified",
        },
        {
          stage: "Apparel Assembly",
          tier: "Tier 1",
          facilityName: "Apex Knitwear Ltd.",
          location: "Gazipur, Bangladesh",
          status: "verified",
        },
      ],
      certificateIds: ["cert_gots_jamuna", "cert_zdhc_meghna", "cert_utility_padma"],
      mintedAt: isoDaysFromNow(-2),
      mintedBy: "Tanvir Ahmed",
    },
  ];

  const invoices: Invoice[] = [
    {
      id: "inv_2026_1001",
      orgId,
      invoiceNumber: "TR-INV-2026-0041",
      plan: "factory",
      currency: "BDT",
      amount: 720000,
      status: "paid",
      method: "bank_transfer",
      mode: "live",
      reference: "EBL-RTGS-20261114-8821",
      issuedAt: isoDaysFromNow(-44),
      dueAt: isoDaysFromNow(-30),
      paidAt: isoDaysFromNow(-40),
    },
    {
      id: "inv_2026_1002",
      orgId,
      invoiceNumber: "TR-INV-2026-0089",
      plan: "factory",
      currency: "USD",
      amount: 600,
      status: "pending_transfer",
      method: "export_lc",
      mode: "test",
      reference: "STYLE-DPP-ADDON-Q4",
      issuedAt: isoDaysFromNow(-5),
      dueAt: isoDaysFromNow(25),
    },
  ];

  const notifications: NotificationItem[] = [
    {
      id: "ntf_1",
      orgId,
      channel: "whatsapp",
      severity: "critical",
      title: "Shipment Block Risk — PO-IND-2027-7741",
      body: "Buriganga Trims & Zippers ISO-14001 expired 14 days ago. Send a WhatsApp renewal link before Inditex lock date.",
      href: "/dashboard/suppliers",
      read: false,
      createdAt: isoDaysFromNow(-1),
    },
    {
      id: "ntf_2",
      orgId,
      channel: "email",
      severity: "warning",
      title: "OEKO-TEX expires in 18 days",
      body: "Padma Eco Dyeing Ltd. (24.HBD.91204) renewal reminder sent automatically.",
      href: "/dashboard/certificates",
      read: false,
      createdAt: isoDaysFromNow(-2),
    },
    {
      id: "ntf_3",
      orgId,
      channel: "in_app",
      severity: "success",
      title: "Passport TR-2027-DNM-884 minted",
      body: "Verified ESPR 2027 JSON-LD pack ready for Nordic Retail AB (45,000 units).",
      href: "/passport/TR-2027-DNM-884",
      read: true,
      createdAt: isoDaysFromNow(-3),
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: "aud_1",
      orgId,
      actorId: "usr_owner_rafid",
      actorEmail: "owner@apexknitwear.bd",
      actorRole: "owner",
      action: "passport.minted",
      targetType: "passport",
      targetId: "TR-2027-DNM-884",
      summary: "Minted EU ESPR 2027 passport for DNM-884-OVS (45,000 units)",
      createdAt: isoDaysFromNow(-3),
    },
    {
      id: "aud_2",
      orgId,
      actorId: "sup_meghna_wash",
      actorEmail: "portal:meghna-wash-demo",
      actorRole: "supplier_portal",
      action: "certificate.uploaded",
      targetType: "certificate",
      targetId: "cert_grs_meghna",
      summary: "Uploaded GRS certificate ITK-GRS-BD-33108 via zero-login WhatsApp portal",
      createdAt: isoDaysFromNow(-10),
    },
    {
      id: "aud_3",
      orgId,
      actorId: "system",
      actorEmail: "system@tracerail.bd",
      actorRole: "system",
      action: "compliance.flag_expired",
      targetType: "style",
      targetId: "sty_jkt_112",
      summary: "Blocked style JKT-112-TEC due to expired Buriganga Trims ISO-14001",
      createdAt: isoDaysFromNow(-14),
    },
  ];

  return {
    version: DB_VERSION,
    organizations: [org],
    users,
    passwordResetTokens: [],
    emailVerificationTokens: [],
    suppliers,
    styles,
    certificates,
    passports,
    invoices,
    webhookEvents: [
      {
        id: "wh_seed_1",
        orgId,
        eventType: "payment.succeeded",
        mode: "live",
        idempotencyKey: "seed_evt_ebl_8821",
        signatureVerified: true,
        payloadSummary: "Invoice TR-INV-2026-0041 settled via EBL RTGS (৳720,000)",
        status: "processed",
        receivedAt: isoDaysFromNow(-40),
      },
    ],
    notifications,
    auditLogs,
    idempotencyKeys: {},
    emailOutbox: [],
  };
}

function toPgPlaceholders(sql: string): string {
  let out = "";
  let idx = 1;
  let inSingleQuote = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'") {
      if (inSingleQuote && sql[i + 1] === "'") {
        out += "''";
        i++;
      } else {
        inSingleQuote = !inSingleQuote;
        out += ch;
      }
    } else if (ch === "?" && !inSingleQuote) {
      out += `$${idx++}`;
    } else {
      out += ch;
    }
  }
  return out;
}

function toSqlBool(driver: "postgres" | "sqlite", value: boolean): boolean | number {
  return driver === "postgres" ? Boolean(value) : value ? 1 : 0;
}

function fromSqlBool(value: unknown): boolean {
  return value === true || value === 1 || value === "1" || value === "t" || value === "true";
}

function normalizeSqliteParams(params: SqlParam[]): SqliteInputParam[] {
  return params.map((p) => {
    if (p === null || p === undefined) return null;
    if (typeof p === "boolean") return p ? 1 : 0;
    return p;
  });
}

function parseJson<T>(value: unknown): T {
  if (typeof value === "string") {
    return JSON.parse(value) as T;
  }
  return value as T;
}

function optStr(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function createPgSqlClient(client: PoolClient): SqlClient {
  return {
    driver: "postgres",
    async query(sql: string, params: SqlParam[] = []): Promise<SqlRow[]> {
      const res = await client.query(toPgPlaceholders(sql), params);
      return res.rows as SqlRow[];
    },
    async execute(sql: string, params: SqlParam[] = []): Promise<void> {
      await client.query(toPgPlaceholders(sql), params);
    },
    async execScript(sql: string): Promise<void> {
      await client.query(sql);
    },
  };
}

function createSqliteSqlClient(db: SqliteDatabaseSync): SqlClient {
  return {
    driver: "sqlite",
    async query(sql: string, params: SqlParam[] = []): Promise<SqlRow[]> {
      return db.prepare(sql).all(...normalizeSqliteParams(params));
    },
    async execute(sql: string, params: SqlParam[] = []): Promise<void> {
      db.prepare(sql).run(...normalizeSqliteParams(params));
    },
    async execScript(sql: string): Promise<void> {
      db.exec(sql);
    },
  };
}

// Module-level lazy handles (never connected at module import time)
let pgPool: Pool | null = null;
let pgConnString: string | null = null;
let pgInitPromise: Promise<void> | null = null;
let pgInitConnString: string | null = null;

let sqliteDb: SqliteDatabaseSync | null = null;
let sqlitePath: string | null = null;
let sqliteInitializedPath: string | null = null;
let sqliteMutex: Promise<void> = Promise.resolve();

function loadSqliteModule(): SqliteModule {
  const getBuiltin = (
    process as NodeJS.Process & {
      getBuiltinModule?: (id: string) => unknown;
    }
  ).getBuiltinModule;
  const mod =
    typeof getBuiltin === "function"
      ? (getBuiltin("node:sqlite") as Partial<SqliteModule> | undefined)
      : undefined;
  if (!mod || typeof mod.DatabaseSync !== "function") {
    throw new Error("Node.js node:sqlite DatabaseSync is unavailable in this runtime (requires Node 22.5+).");
  }
  return mod as SqliteModule;
}

async function withSqliteLock<T>(fn: () => Promise<T>): Promise<T> {
  const prev = sqliteMutex;
  let release: () => void = () => {};
  sqliteMutex = new Promise<void>((resolve) => {
    release = resolve;
  });
  await prev;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function getReadyPgPool(): Promise<Pool> {
  const targetConn = getPgConnectionString();
  if (!pgPool || pgConnString !== targetConn) {
    if (pgPool) {
      const oldPool = pgPool;
      pgPool = null;
      pgInitPromise = null;
      pgInitConnString = null;
      await oldPool.end().catch(() => {});
    }
    pgPool = new Pool({
      connectionString: targetConn,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
    pgConnString = targetConn;
  }

  if (!pgInitPromise || pgInitConnString !== targetConn) {
    const pool = pgPool;
    pgInitConnString = targetConn;
    pgInitPromise = (async () => {
      const client = await pool.connect();
      const sqlClient = createPgSqlClient(client);
      try {
        await client.query("BEGIN");
        await sqlClient.execScript(PG_SCHEMA_SQL);
        await seedIfEmpty(sqlClient);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        pgInitPromise = null;
        pgInitConnString = null;
        throw err;
      } finally {
        client.release();
      }
    })();
  }

  await pgInitPromise;
  return pgPool;
}

async function getReadySqliteClient(): Promise<SqlClient> {
  const targetPath = getSqliteFilePath();
  if (!sqliteDb || sqlitePath !== targetPath) {
    if (sqliteDb) {
      try {
        sqliteDb.close();
      } catch {
        // Ignore close errors when rotating test paths
      }
      sqliteDb = null;
      sqliteInitializedPath = null;
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    const sqliteMod = loadSqliteModule();
    sqliteDb = new sqliteMod.DatabaseSync(targetPath);
    sqliteDb.exec("PRAGMA journal_mode = WAL;");
    sqliteDb.exec("PRAGMA busy_timeout = 5000;");
    sqliteDb.exec("PRAGMA foreign_keys = ON;");
    sqlitePath = targetPath;
  }

  const sqlClient = createSqliteSqlClient(sqliteDb);
  if (sqliteInitializedPath !== targetPath) {
    await sqlClient.execScript("BEGIN IMMEDIATE;");
    try {
      await sqlClient.execScript(SQLITE_SCHEMA_SQL);
      await seedIfEmpty(sqlClient);
      await sqlClient.execScript("COMMIT;");
      sqliteInitializedPath = targetPath;
    } catch (err) {
      await sqlClient.execScript("ROLLBACK;").catch(() => {});
      throw err;
    }
  }

  return sqlClient;
}

async function runWithClient<T>(fn: (client: SqlClient) => Promise<T>): Promise<T> {
  if (getPgConnectionString()) {
    const pool = await getReadyPgPool();
    const pgClient = await pool.connect();
    try {
      return await fn(createPgSqlClient(pgClient));
    } finally {
      pgClient.release();
    }
  }
  return withSqliteLock(async () => {
    const client = await getReadySqliteClient();
    return fn(client);
  });
}

async function runWithTransactionClient<T>(fn: (client: SqlClient) => Promise<T>): Promise<T> {
  if (getPgConnectionString()) {
    const pool = await getReadyPgPool();
    const pgClient = await pool.connect();
    const sqlClient = createPgSqlClient(pgClient);
    try {
      await pgClient.query("BEGIN");
      const result = await fn(sqlClient);
      await pgClient.query("COMMIT");
      return result;
    } catch (err) {
      await pgClient.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      pgClient.release();
    }
  }
  return withSqliteLock(async () => {
    const client = await getReadySqliteClient();
    await client.execScript("BEGIN IMMEDIATE;");
    try {
      const result = await fn(client);
      await client.execScript("COMMIT;");
      return result;
    } catch (err) {
      await client.execScript("ROLLBACK;").catch(() => {});
      throw err;
    }
  });
}

// Row mappers
function mapOrg(row: SqlRow): Organization {
  return {
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
    city: String(row.city),
    country: String(row.country),
    bgmeaId: String(row.bgmea_id),
    plan: String(row.plan) as PlanTier,
    billingMode: String(row.billing_mode) as Organization["billingMode"],
    subscriptionStatus: String(row.subscription_status) as Organization["subscriptionStatus"],
    trialEndsAt: optStr(row.trial_ends_at),
    validUntil: String(row.valid_until),
    quotas: parseJson<Organization["quotas"]>(row.quotas),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    deletedAt: optStr(row.deleted_at),
  };
}

function mapUser(row: SqlRow): User {
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    name: String(row.name),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    role: String(row.role) as UserRole,
    title: String(row.title),
    isDemo: fromSqlBool(row.is_demo) ? true : undefined,
    emailVerified: fromSqlBool(row.email_verified),
    createdAt: String(row.created_at),
    lastLoginAt: optStr(row.last_login_at),
    deletedAt: optStr(row.deleted_at),
  };
}

function mapPasswordResetToken(row: SqlRow): PasswordResetToken {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    tokenHash: String(row.token_hash),
    expiresAt: String(row.expires_at),
    usedAt: optStr(row.used_at),
    createdAt: String(row.created_at),
  };
}

function mapEmailVerificationToken(row: SqlRow): EmailVerificationToken {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    tokenHash: String(row.token_hash),
    expiresAt: String(row.expires_at),
    usedAt: optStr(row.used_at),
    createdAt: String(row.created_at),
  };
}

function mapSupplier(row: SqlRow): Supplier {
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    name: String(row.name),
    banglaName: String(row.bangla_name),
    tier: String(row.tier) as SupplierTier,
    city: String(row.city),
    contactName: String(row.contact_name),
    whatsappNumber: String(row.whatsapp_number),
    uploadToken: String(row.upload_token),
    status: String(row.status) as Supplier["status"],
    lastUploadAt: optStr(row.last_upload_at),
    createdAt: String(row.created_at),
    deletedAt: optStr(row.deleted_at),
  };
}

function mapStyle(row: SqlRow): StyleOrder {
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    styleCode: String(row.style_code),
    buyerName: String(row.buyer_name),
    buyerPo: String(row.buyer_po),
    productName: String(row.product_name),
    destinationPort: String(row.destination_port),
    quantity: Number(row.quantity),
    shipmentDate: String(row.shipment_date),
    fabricComposition: String(row.fabric_composition),
    recycledPercent: Number(row.recycled_percent),
    supplierIds: parseJson<string[]>(row.supplier_ids),
    requiredStandards: parseJson<CertificateStandard[]>(row.required_standards),
    status: String(row.status) as StyleStatus,
    passportId: optStr(row.passport_id),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    deletedAt: optStr(row.deleted_at),
  };
}

function mapCertificate(row: SqlRow): CertificateDoc {
  const storageProvider = optStr(row.storage_provider) as CertificateDoc["storageProvider"] | undefined;
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    supplierId: String(row.supplier_id),
    styleId: optStr(row.style_id),
    standard: String(row.standard) as CertificateStandard,
    certNumber: String(row.cert_number),
    issuer: String(row.issuer),
    validFrom: String(row.valid_from),
    validUntil: String(row.valid_until),
    status: String(row.status) as CertificateStatus,
    fileName: String(row.file_name),
    mimeType: String(row.mime_type),
    fileSizeBytes: Number(row.file_size_bytes),
    sha256: String(row.sha256),
    storageKey: optStr(row.storage_key),
    storageProvider,
    fileUrl: optStr(row.file_url),
    source: String(row.source) as CertificateDoc["source"],
    extracted: parseJson<ExtractedCertData>(row.extracted),
    utilityMetrics: row.utility_metrics ? parseJson<UtilityTelemetryMetrics>(row.utility_metrics) : undefined,
    notes: optStr(row.notes),
    reviewedBy: optStr(row.reviewed_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    deletedAt: optStr(row.deleted_at),
  };
}

function mapPassport(row: SqlRow): DigitalPassport {
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    styleId: String(row.style_id),
    styleCode: String(row.style_code),
    buyerName: String(row.buyer_name),
    buyerPo: String(row.buyer_po),
    productName: String(row.product_name),
    manufacturerName: String(row.manufacturer_name),
    manufacturerCity: String(row.manufacturer_city),
    bgmeaId: String(row.bgmea_id),
    originCountry: String(row.origin_country),
    destinationPort: String(row.destination_port),
    quantity: Number(row.quantity),
    composition: String(row.composition),
    recycledContentPercent: Number(row.recycled_content_percent),
    waterLitersPerUnit: Number(row.water_liters_per_unit),
    energyKwhPerUnit: Number(row.energy_kwh_per_unit),
    estimatedCo2eKgPerUnit: Number(row.estimated_co2e_kg_per_unit),
    esprSchemaVersion: String(row.espr_schema_version),
    status: String(row.status) as DigitalPassport["status"],
    proofHash: String(row.proof_hash),
    chainOfCustody: parseJson<PassportChainNode[]>(row.chain_of_custody),
    certificateIds: parseJson<string[]>(row.certificate_ids),
    mintedAt: String(row.minted_at),
    mintedBy: String(row.minted_by),
    revokedAt: optStr(row.revoked_at),
  };
}

function mapInvoice(row: SqlRow): Invoice {
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    invoiceNumber: String(row.invoice_number),
    plan: String(row.plan) as PlanTier,
    currency: String(row.currency) as Invoice["currency"],
    amount: Number(row.amount),
    status: String(row.status) as Invoice["status"],
    method: String(row.method) as Invoice["method"],
    mode: String(row.mode) as Invoice["mode"],
    reference: String(row.reference),
    issuedAt: String(row.issued_at),
    dueAt: String(row.due_at),
    paidAt: optStr(row.paid_at),
  };
}

function mapWebhookEvent(row: SqlRow): WebhookEvent {
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    eventType: String(row.event_type) as WebhookEvent["eventType"],
    mode: String(row.mode) as WebhookEvent["mode"],
    idempotencyKey: String(row.idempotency_key),
    signatureVerified: fromSqlBool(row.signature_verified),
    payloadSummary: String(row.payload_summary),
    status: String(row.status) as WebhookEvent["status"],
    receivedAt: String(row.received_at),
  };
}

function mapNotification(row: SqlRow): NotificationItem {
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    channel: String(row.channel) as NotificationItem["channel"],
    severity: String(row.severity) as NotificationItem["severity"],
    title: String(row.title),
    body: String(row.body),
    href: optStr(row.href),
    read: fromSqlBool(row.read),
    createdAt: String(row.created_at),
  };
}

function mapAuditLog(row: SqlRow): AuditLogEntry {
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    actorId: String(row.actor_id),
    actorEmail: String(row.actor_email),
    actorRole: String(row.actor_role) as AuditLogEntry["actorRole"],
    action: String(row.action),
    targetType: String(row.target_type),
    targetId: String(row.target_id),
    summary: String(row.summary),
    ip: optStr(row.ip),
    createdAt: String(row.created_at),
  };
}

function mapOutboxEmail(row: SqlRow): OutboxEmail {
  return {
    id: String(row.id),
    orgId: optStr(row.org_id),
    toEmail: String(row.to_email),
    subject: String(row.subject),
    template: String(row.template),
    htmlBody: String(row.html_body),
    textBody: String(row.text_body),
    provider: String(row.provider) as OutboxEmail["provider"],
    providerMessageId: optStr(row.provider_message_id),
    previewUrl: optStr(row.preview_url),
    status: String(row.status) as OutboxEmail["status"],
    createdAt: String(row.created_at),
  };
}

async function seedIfEmpty(client: SqlClient): Promise<void> {
  const countRows = await client.query("SELECT COUNT(*) AS count FROM organizations");
  const count = Number(countRows[0]?.count ?? 0);
  if (count === 0) {
    await writeDbToClient(client, buildSeedDb());
  }
}

async function readDbFromClient(client: SqlClient): Promise<DatabaseSchema> {
  const orgRows = await client.query("SELECT * FROM organizations ORDER BY created_at ASC");
  const userRows = await client.query("SELECT * FROM users ORDER BY created_at ASC");
  const resetTokenRows = await client.query(
    "SELECT * FROM password_reset_tokens ORDER BY created_at DESC"
  );
  const verificationTokenRows = await client.query(
    "SELECT * FROM email_verification_tokens ORDER BY created_at DESC"
  );
  const supplierRows = await client.query("SELECT * FROM suppliers ORDER BY created_at ASC");
  const styleRows = await client.query("SELECT * FROM styles ORDER BY created_at ASC");
  const certRows = await client.query("SELECT * FROM certificates ORDER BY created_at DESC");
  const passportRows = await client.query("SELECT * FROM passports ORDER BY minted_at DESC");
  const invoiceRows = await client.query("SELECT * FROM invoices ORDER BY issued_at DESC");
  const webhookRows = await client.query("SELECT * FROM webhook_events ORDER BY received_at DESC");
  const notificationRows = await client.query("SELECT * FROM notifications ORDER BY created_at DESC");
  const auditRows = await client.query("SELECT * FROM audit_logs ORDER BY created_at DESC");
  const idempotencyRows = await client.query("SELECT * FROM idempotency_keys ORDER BY created_at ASC");
  const outboxRows = await client.query("SELECT * FROM email_outbox ORDER BY created_at DESC");

  const idempotencyKeys: DatabaseSchema["idempotencyKeys"] = {};
  for (const row of idempotencyRows) {
    idempotencyKeys[String(row.key)] = {
      createdAt: String(row.created_at),
      responseStatus: Number(row.response_status),
      resourceId: String(row.resource_id),
    };
  }

  return {
    version: DB_VERSION,
    organizations: orgRows.map(mapOrg),
    users: userRows.map(mapUser),
    passwordResetTokens: resetTokenRows.map(mapPasswordResetToken),
    emailVerificationTokens: verificationTokenRows.map(mapEmailVerificationToken),
    suppliers: supplierRows.map(mapSupplier),
    styles: styleRows.map(mapStyle),
    certificates: certRows.map(mapCertificate),
    passports: passportRows.map(mapPassport),
    invoices: invoiceRows.map(mapInvoice),
    webhookEvents: webhookRows.map(mapWebhookEvent),
    notifications: notificationRows.map(mapNotification),
    auditLogs: auditRows.map(mapAuditLog),
    idempotencyKeys,
    emailOutbox: outboxRows.map(mapOutboxEmail),
  };
}

async function writeDbToClient(client: SqlClient, next: DatabaseSchema): Promise<void> {
  const { driver } = client;

  for (const o of next.organizations) {
    await client.execute(
      `INSERT INTO organizations (
        id, name, slug, city, country, bgmea_id, plan, billing_mode,
        subscription_status, trial_ends_at, valid_until, quotas,
        created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        name = excluded.name,
        slug = excluded.slug,
        city = excluded.city,
        country = excluded.country,
        bgmea_id = excluded.bgmea_id,
        plan = excluded.plan,
        billing_mode = excluded.billing_mode,
        subscription_status = excluded.subscription_status,
        trial_ends_at = excluded.trial_ends_at,
        valid_until = excluded.valid_until,
        quotas = excluded.quotas,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at`,
      [
        o.id,
        o.name,
        o.slug,
        o.city,
        o.country,
        o.bgmeaId,
        o.plan,
        o.billingMode,
        o.subscriptionStatus,
        o.trialEndsAt ?? null,
        o.validUntil,
        JSON.stringify(o.quotas),
        o.createdAt,
        o.updatedAt,
        o.deletedAt ?? null,
      ]
    );
  }

  for (const u of next.users) {
    await client.execute(
      `INSERT INTO users (
        id, org_id, name, email, password_hash, role, title,
        is_demo, email_verified, created_at, last_login_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        org_id = excluded.org_id,
        name = excluded.name,
        email = excluded.email,
        password_hash = excluded.password_hash,
        role = excluded.role,
        title = excluded.title,
        is_demo = excluded.is_demo,
        email_verified = excluded.email_verified,
        created_at = excluded.created_at,
        last_login_at = excluded.last_login_at,
        deleted_at = excluded.deleted_at`,
      [
        u.id,
        u.orgId,
        u.name,
        u.email,
        u.passwordHash,
        u.role,
        u.title,
        toSqlBool(driver, Boolean(u.isDemo)),
        toSqlBool(driver, Boolean(u.emailVerified)),
        u.createdAt,
        u.lastLoginAt ?? null,
        u.deletedAt ?? null,
      ]
    );
  }

  for (const t of next.passwordResetTokens) {
    await client.execute(
      `INSERT INTO password_reset_tokens (
        id, user_id, token_hash, expires_at, used_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        user_id = excluded.user_id,
        token_hash = excluded.token_hash,
        expires_at = excluded.expires_at,
        used_at = excluded.used_at,
        created_at = excluded.created_at`,
      [t.id, t.userId, t.tokenHash, t.expiresAt, t.usedAt ?? null, t.createdAt]
    );
  }

  if (Array.isArray(next.emailVerificationTokens)) {
    for (const t of next.emailVerificationTokens) {
      await client.execute(
        `INSERT INTO email_verification_tokens (
          id, user_id, token_hash, expires_at, used_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET
          user_id = excluded.user_id,
          token_hash = excluded.token_hash,
          expires_at = excluded.expires_at,
          used_at = excluded.used_at,
          created_at = excluded.created_at`,
        [t.id, t.userId, t.tokenHash, t.expiresAt, t.usedAt ?? null, t.createdAt]
      );
    }
  }

  for (const s of next.suppliers) {
    await client.execute(
      `INSERT INTO suppliers (
        id, org_id, name, bangla_name, tier, city, contact_name,
        whatsapp_number, upload_token, status, last_upload_at,
        created_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        org_id = excluded.org_id,
        name = excluded.name,
        bangla_name = excluded.bangla_name,
        tier = excluded.tier,
        city = excluded.city,
        contact_name = excluded.contact_name,
        whatsapp_number = excluded.whatsapp_number,
        upload_token = excluded.upload_token,
        status = excluded.status,
        last_upload_at = excluded.last_upload_at,
        created_at = excluded.created_at,
        deleted_at = excluded.deleted_at`,
      [
        s.id,
        s.orgId,
        s.name,
        s.banglaName,
        s.tier,
        s.city,
        s.contactName,
        s.whatsappNumber,
        s.uploadToken,
        s.status,
        s.lastUploadAt ?? null,
        s.createdAt,
        s.deletedAt ?? null,
      ]
    );
  }

  for (const st of next.styles) {
    await client.execute(
      `INSERT INTO styles (
        id, org_id, style_code, buyer_name, buyer_po, product_name,
        destination_port, quantity, shipment_date, fabric_composition,
        recycled_percent, supplier_ids, required_standards, status,
        passport_id, created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        org_id = excluded.org_id,
        style_code = excluded.style_code,
        buyer_name = excluded.buyer_name,
        buyer_po = excluded.buyer_po,
        product_name = excluded.product_name,
        destination_port = excluded.destination_port,
        quantity = excluded.quantity,
        shipment_date = excluded.shipment_date,
        fabric_composition = excluded.fabric_composition,
        recycled_percent = excluded.recycled_percent,
        supplier_ids = excluded.supplier_ids,
        required_standards = excluded.required_standards,
        status = excluded.status,
        passport_id = excluded.passport_id,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at`,
      [
        st.id,
        st.orgId,
        st.styleCode,
        st.buyerName,
        st.buyerPo,
        st.productName,
        st.destinationPort,
        st.quantity,
        st.shipmentDate,
        st.fabricComposition,
        st.recycledPercent,
        JSON.stringify(st.supplierIds),
        JSON.stringify(st.requiredStandards),
        st.status,
        st.passportId ?? null,
        st.createdAt,
        st.updatedAt,
        st.deletedAt ?? null,
      ]
    );
  }

  for (const c of next.certificates) {
    await client.execute(
      `INSERT INTO certificates (
        id, org_id, supplier_id, style_id, standard, cert_number, issuer,
        valid_from, valid_until, status, file_name, mime_type,
        file_size_bytes, sha256, storage_key, storage_provider, file_url,
        source, extracted, utility_metrics, notes, reviewed_by,
        created_at, updated_at, deleted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        org_id = excluded.org_id,
        supplier_id = excluded.supplier_id,
        style_id = excluded.style_id,
        standard = excluded.standard,
        cert_number = excluded.cert_number,
        issuer = excluded.issuer,
        valid_from = excluded.valid_from,
        valid_until = excluded.valid_until,
        status = excluded.status,
        file_name = excluded.file_name,
        mime_type = excluded.mime_type,
        file_size_bytes = excluded.file_size_bytes,
        sha256 = excluded.sha256,
        storage_key = excluded.storage_key,
        storage_provider = excluded.storage_provider,
        file_url = excluded.file_url,
        source = excluded.source,
        extracted = excluded.extracted,
        utility_metrics = excluded.utility_metrics,
        notes = excluded.notes,
        reviewed_by = excluded.reviewed_by,
        created_at = excluded.created_at,
        updated_at = excluded.updated_at,
        deleted_at = excluded.deleted_at`,
      [
        c.id,
        c.orgId,
        c.supplierId,
        c.styleId || null,
        c.standard,
        c.certNumber,
        c.issuer,
        c.validFrom,
        c.validUntil,
        c.status,
        c.fileName,
        c.mimeType,
        c.fileSizeBytes,
        c.sha256,
        c.storageKey ?? null,
        c.storageProvider ?? null,
        c.fileUrl ?? null,
        c.source,
        JSON.stringify(c.extracted),
        c.utilityMetrics ? JSON.stringify(c.utilityMetrics) : null,
        c.notes ?? null,
        c.reviewedBy ?? null,
        c.createdAt,
        c.updatedAt,
        c.deletedAt ?? null,
      ]
    );
  }

  for (const p of next.passports) {
    await client.execute(
      `INSERT INTO passports (
        id, org_id, style_id, style_code, buyer_name, buyer_po, product_name,
        manufacturer_name, manufacturer_city, bgmea_id, origin_country,
        destination_port, quantity, composition, recycled_content_percent,
        water_liters_per_unit, energy_kwh_per_unit, estimated_co2e_kg_per_unit,
        espr_schema_version, status, proof_hash, chain_of_custody,
        certificate_ids, minted_at, minted_by, revoked_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        org_id = excluded.org_id,
        style_id = excluded.style_id,
        style_code = excluded.style_code,
        buyer_name = excluded.buyer_name,
        buyer_po = excluded.buyer_po,
        product_name = excluded.product_name,
        manufacturer_name = excluded.manufacturer_name,
        manufacturer_city = excluded.manufacturer_city,
        bgmea_id = excluded.bgmea_id,
        origin_country = excluded.origin_country,
        destination_port = excluded.destination_port,
        quantity = excluded.quantity,
        composition = excluded.composition,
        recycled_content_percent = excluded.recycled_content_percent,
        water_liters_per_unit = excluded.water_liters_per_unit,
        energy_kwh_per_unit = excluded.energy_kwh_per_unit,
        estimated_co2e_kg_per_unit = excluded.estimated_co2e_kg_per_unit,
        espr_schema_version = excluded.espr_schema_version,
        status = excluded.status,
        proof_hash = excluded.proof_hash,
        chain_of_custody = excluded.chain_of_custody,
        certificate_ids = excluded.certificate_ids,
        minted_at = excluded.minted_at,
        minted_by = excluded.minted_by,
        revoked_at = excluded.revoked_at`,
      [
        p.id,
        p.orgId,
        p.styleId,
        p.styleCode,
        p.buyerName,
        p.buyerPo,
        p.productName,
        p.manufacturerName,
        p.manufacturerCity,
        p.bgmeaId,
        p.originCountry,
        p.destinationPort,
        p.quantity,
        p.composition,
        p.recycledContentPercent,
        p.waterLitersPerUnit,
        p.energyKwhPerUnit,
        p.estimatedCo2eKgPerUnit,
        p.esprSchemaVersion,
        p.status,
        p.proofHash,
        JSON.stringify(p.chainOfCustody),
        JSON.stringify(p.certificateIds),
        p.mintedAt,
        p.mintedBy,
        p.revokedAt ?? null,
      ]
    );
  }

  for (const inv of next.invoices) {
    await client.execute(
      `INSERT INTO invoices (
        id, org_id, invoice_number, plan, currency, amount, status,
        method, mode, reference, issued_at, due_at, paid_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        org_id = excluded.org_id,
        invoice_number = excluded.invoice_number,
        plan = excluded.plan,
        currency = excluded.currency,
        amount = excluded.amount,
        status = excluded.status,
        method = excluded.method,
        mode = excluded.mode,
        reference = excluded.reference,
        issued_at = excluded.issued_at,
        due_at = excluded.due_at,
        paid_at = excluded.paid_at`,
      [
        inv.id,
        inv.orgId,
        inv.invoiceNumber,
        inv.plan,
        inv.currency,
        inv.amount,
        inv.status,
        inv.method,
        inv.mode,
        inv.reference,
        inv.issuedAt,
        inv.dueAt,
        inv.paidAt ?? null,
      ]
    );
  }

  for (const wh of next.webhookEvents) {
    await client.execute(
      `INSERT INTO webhook_events (
        id, org_id, event_type, mode, idempotency_key, signature_verified,
        payload_summary, status, received_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        org_id = excluded.org_id,
        event_type = excluded.event_type,
        mode = excluded.mode,
        idempotency_key = excluded.idempotency_key,
        signature_verified = excluded.signature_verified,
        payload_summary = excluded.payload_summary,
        status = excluded.status,
        received_at = excluded.received_at`,
      [
        wh.id,
        wh.orgId,
        wh.eventType,
        wh.mode,
        wh.idempotencyKey,
        toSqlBool(driver, wh.signatureVerified),
        wh.payloadSummary,
        wh.status,
        wh.receivedAt,
      ]
    );
  }

  for (const n of next.notifications) {
    await client.execute(
      `INSERT INTO notifications (
        id, org_id, channel, severity, title, body, href, read, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        org_id = excluded.org_id,
        channel = excluded.channel,
        severity = excluded.severity,
        title = excluded.title,
        body = excluded.body,
        href = excluded.href,
        read = excluded.read,
        created_at = excluded.created_at`,
      [
        n.id,
        n.orgId,
        n.channel,
        n.severity,
        n.title,
        n.body,
        n.href ?? null,
        toSqlBool(driver, n.read),
        n.createdAt,
      ]
    );
  }

  // Append-only: never mutate or delete existing audit_logs rows
  for (const a of next.auditLogs) {
    await client.execute(
      `INSERT INTO audit_logs (
        id, org_id, actor_id, actor_email, actor_role, action,
        target_type, target_id, summary, ip, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO NOTHING`,
      [
        a.id,
        a.orgId,
        a.actorId,
        a.actorEmail,
        a.actorRole,
        a.action,
        a.targetType,
        a.targetId,
        a.summary,
        a.ip ?? null,
        a.createdAt,
      ]
    );
  }

  for (const [key, val] of Object.entries(next.idempotencyKeys)) {
    await client.execute(
      `INSERT INTO idempotency_keys (key, created_at, response_status, resource_id)
      VALUES (?, ?, ?, ?)
      ON CONFLICT (key) DO UPDATE SET
        created_at = excluded.created_at,
        response_status = excluded.response_status,
        resource_id = excluded.resource_id`,
      [key, val.createdAt, val.responseStatus, val.resourceId]
    );
  }

  if (Array.isArray(next.emailOutbox)) {
    for (const email of next.emailOutbox) {
      await client.execute(
        `INSERT INTO email_outbox (
          id, org_id, to_email, subject, template, html_body, text_body,
          provider, provider_message_id, preview_url, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (id) DO UPDATE SET
          org_id = excluded.org_id,
          to_email = excluded.to_email,
          subject = excluded.subject,
          template = excluded.template,
          html_body = excluded.html_body,
          text_body = excluded.text_body,
          provider = excluded.provider,
          provider_message_id = excluded.provider_message_id,
          preview_url = excluded.preview_url,
          status = excluded.status,
          created_at = excluded.created_at`,
        [
          email.id,
          email.orgId ?? null,
          email.toEmail,
          email.subject,
          email.template,
          email.htmlBody,
          email.textBody,
          email.provider,
          email.providerMessageId ?? null,
          email.previewUrl ?? null,
          email.status,
          email.createdAt,
        ]
      );
    }
  }
}

export async function readDb(): Promise<DatabaseSchema> {
  return runWithClient((client) => readDbFromClient(client));
}

export async function writeDb(next: DatabaseSchema): Promise<void> {
  await runWithTransactionClient((client) => writeDbToClient(client, next));
}

/**
 * Executes a read-modify-write callback inside a single atomic SQL transaction.
 * On SQLite, serializes access via an in-process mutex and BEGIN IMMEDIATE.
 * On PostgreSQL, runs inside a BEGIN ... COMMIT block on a dedicated pooled client.
 */
export async function withDbTransaction<T>(fn: (db: DatabaseSchema) => T | Promise<T>): Promise<T> {
  return runWithTransactionClient(async (client) => {
    const db = await readDbFromClient(client);
    const result = await fn(db);
    await writeDbToClient(client, db);
    return result;
  });
}

/**
 * Row-Level Security (RLS) helper:
 * Executes real SQL WHERE org_id = ? queries scoped strictly to the authenticated organization.
 * On PostgreSQL, also sets app.current_org_id locally inside the read transaction for RLS policies.
 */
export async function withOrgScope(orgId: string): Promise<OrgScopeData> {
  const executeScopedQueries = async (client: SqlClient): Promise<OrgScopeData> => {
    if (client.driver === "postgres") {
      await client.execute("SELECT set_config('app.current_org_id', ?, true)", [orgId]);
    }

    const orgRows = await client.query(
      "SELECT * FROM organizations WHERE id = ? AND deleted_at IS NULL",
      [orgId]
    );
    const userRows = await client.query(
      "SELECT * FROM users WHERE org_id = ? AND deleted_at IS NULL ORDER BY created_at ASC",
      [orgId]
    );
    const supplierRows = await client.query(
      "SELECT * FROM suppliers WHERE org_id = ? AND deleted_at IS NULL ORDER BY created_at ASC",
      [orgId]
    );
    const styleRows = await client.query(
      "SELECT * FROM styles WHERE org_id = ? AND deleted_at IS NULL ORDER BY created_at ASC",
      [orgId]
    );
    const certRows = await client.query(
      "SELECT * FROM certificates WHERE org_id = ? AND deleted_at IS NULL ORDER BY created_at DESC",
      [orgId]
    );
    const passportRows = await client.query(
      "SELECT * FROM passports WHERE org_id = ? ORDER BY minted_at DESC",
      [orgId]
    );
    const invoiceRows = await client.query(
      "SELECT * FROM invoices WHERE org_id = ? ORDER BY issued_at DESC",
      [orgId]
    );
    const webhookRows = await client.query(
      "SELECT * FROM webhook_events WHERE org_id = ? ORDER BY received_at DESC",
      [orgId]
    );
    const notificationRows = await client.query(
      "SELECT * FROM notifications WHERE org_id = ? ORDER BY created_at DESC",
      [orgId]
    );
    const auditRows = await client.query(
      "SELECT * FROM audit_logs WHERE org_id = ? ORDER BY created_at DESC",
      [orgId]
    );

    return {
      org: orgRows[0] ? mapOrg(orgRows[0]) : null,
      users: userRows.map(mapUser),
      suppliers: supplierRows.map(mapSupplier),
      styles: styleRows.map(mapStyle),
      certificates: certRows.map(mapCertificate),
      passports: passportRows.map(mapPassport),
      invoices: invoiceRows.map(mapInvoice),
      webhookEvents: webhookRows.map(mapWebhookEvent),
      notifications: notificationRows.map(mapNotification),
      auditLogs: auditRows.map(mapAuditLog),
    };
  };

  if (getPgConnectionString()) {
    return runWithTransactionClient(executeScopedQueries);
  }
  return runWithClient(executeScopedQueries);
}

export async function recordOutboxEmail(
  entry: Omit<OutboxEmail, "id" | "createdAt"> & { id?: string; createdAt?: string }
): Promise<OutboxEmail> {
  const email: OutboxEmail = {
    ...entry,
    id: entry.id ?? makeId("eml"),
    createdAt: entry.createdAt ?? new Date().toISOString(),
  };

  await runWithTransactionClient(async (client) => {
    await client.execute(
      `INSERT INTO email_outbox (
        id, org_id, to_email, subject, template, html_body, text_body,
        provider, provider_message_id, preview_url, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        email.id,
        email.orgId ?? null,
        email.toEmail,
        email.subject,
        email.template,
        email.htmlBody,
        email.textBody,
        email.provider,
        email.providerMessageId ?? null,
        email.previewUrl ?? null,
        email.status,
        email.createdAt,
      ]
    );
  });

  return email;
}

export async function listOutboxEmails(orgId?: string): Promise<OutboxEmail[]> {
  return runWithClient(async (client) => {
    const rows = orgId
      ? await client.query(
          "SELECT * FROM email_outbox WHERE org_id = ? ORDER BY created_at DESC",
          [orgId]
        )
      : await client.query("SELECT * FROM email_outbox ORDER BY created_at DESC");
    return rows.map(mapOutboxEmail);
  });
}

export async function createEmailVerificationToken(
  userId: string,
  tokenHash: string,
  expiresAt: string
): Promise<EmailVerificationToken> {
  const token: EmailVerificationToken = {
    id: makeId("evt"),
    userId,
    tokenHash,
    expiresAt,
    createdAt: new Date().toISOString(),
  };

  await runWithTransactionClient(async (client) => {
    await client.execute(
      `INSERT INTO email_verification_tokens (
        id, user_id, token_hash, expires_at, used_at, created_at
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [token.id, token.userId, token.tokenHash, token.expiresAt, null, token.createdAt]
    );
  });

  return token;
}

export async function consumeEmailVerificationToken(
  tokenHash: string
): Promise<{ ok: true; userId: string } | { ok: false; error: string }> {
  return runWithTransactionClient(async (client) => {
    const rows = await client.query(
      "SELECT id, user_id, expires_at, used_at FROM email_verification_tokens WHERE token_hash = ?",
      [tokenHash]
    );
    const row = rows[0];
    if (!row) {
      return { ok: false, error: "Invalid or unknown verification token." };
    }
    if (optStr(row.used_at)) {
      return { ok: false, error: "Verification token has already been used." };
    }
    const expiresMs = new Date(String(row.expires_at)).getTime();
    if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
      return { ok: false, error: "Verification token has expired." };
    }

    const now = new Date().toISOString();
    const updated = await client.query(
      "UPDATE email_verification_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL RETURNING id",
      [now, String(row.id)]
    );
    if (updated.length === 0) {
      return { ok: false, error: "Verification token has already been used." };
    }

    const userId = String(row.user_id);
    await client.execute("UPDATE users SET email_verified = ? WHERE id = ?", [
      toSqlBool(client.driver, true),
      userId,
    ]);

    return { ok: true, userId };
  });
}

export async function getHealthStats(): Promise<HealthStats> {
  return runWithClient(async (client) => {
    const rows = await client.query(`
      SELECT
        (SELECT COUNT(*) FROM organizations WHERE deleted_at IS NULL) AS organizations,
        (SELECT COUNT(*) FROM users WHERE deleted_at IS NULL) AS users,
        (SELECT COUNT(*) FROM suppliers WHERE deleted_at IS NULL) AS suppliers,
        (SELECT COUNT(*) FROM styles WHERE deleted_at IS NULL) AS styles,
        (SELECT COUNT(*) FROM certificates WHERE deleted_at IS NULL) AS certificates,
        (SELECT COUNT(*) FROM passports) AS passports,
        (SELECT COUNT(*) FROM invoices) AS invoices,
        (SELECT COUNT(*) FROM audit_logs) AS audit_logs,
        (SELECT COUNT(*) FROM email_outbox) AS email_outbox
    `);
    const row = rows[0] ?? {};
    return {
      organizations: Number(row.organizations ?? 0),
      users: Number(row.users ?? 0),
      suppliers: Number(row.suppliers ?? 0),
      styles: Number(row.styles ?? 0),
      certificates: Number(row.certificates ?? 0),
      passports: Number(row.passports ?? 0),
      invoices: Number(row.invoices ?? 0),
      auditLogs: Number(row.audit_logs ?? 0),
      emailOutbox: Number(row.email_outbox ?? 0),
      storageMode: getStorageMode(),
    };
  });
}

export async function resetDbForTests(): Promise<void> {
  await withSqliteLock(async () => {
    if (sqliteDb) {
      try {
        sqliteDb.close();
      } catch {
        // Ignore close errors during test teardown
      }
      sqliteDb = null;
      sqlitePath = null;
      sqliteInitializedPath = null;
    }
  });

  if (pgPool) {
    const oldPool = pgPool;
    pgPool = null;
    pgConnString = null;
    pgInitPromise = null;
    pgInitConnString = null;
    await oldPool.end().catch(() => {});
  }
}

export function appendAuditLog(
  db: DatabaseSchema,
  entry: Omit<AuditLogEntry, "id" | "createdAt">
): AuditLogEntry {
  const log: AuditLogEntry = {
    ...entry,
    id: `aud_${crypto.randomBytes(6).toString("hex")}`,
    createdAt: new Date().toISOString(),
  };
  db.auditLogs.unshift(log);
  return log;
}

export function pushNotification(
  db: DatabaseSchema,
  item: Omit<NotificationItem, "id" | "createdAt" | "read">
): NotificationItem {
  const notification: NotificationItem = {
    ...item,
    id: `ntf_${crypto.randomBytes(5).toString("hex")}`,
    read: false,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(notification);
  if (db.notifications.length > 200) {
    db.notifications = db.notifications.slice(0, 200);
  }
  return notification;
}

export function getIdempotencyRecord(db: DatabaseSchema, key: string | null) {
  if (!key) return null;
  return db.idempotencyKeys[key] ?? null;
}

export function saveIdempotencyRecord(
  db: DatabaseSchema,
  key: string | null,
  responseStatus: number,
  resourceId: string
) {
  if (!key) return;
  db.idempotencyKeys[key] = {
    createdAt: new Date().toISOString(),
    responseStatus,
    resourceId,
  };
}

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export function toSafeUser(user: User): Omit<User, "passwordHash" | "deletedAt"> {
  const { passwordHash: _pw, deletedAt: _del, ...safe } = user;
  void _pw;
  void _del;
  return safe;
}

export function isRoleAllowed(role: UserRole, allowed?: UserRole[]): boolean {
  if (!allowed || allowed.length === 0) return true;
  return allowed.includes(role);
}
