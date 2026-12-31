-- TraceRail Initial Relational Schema (PostgreSQL 14+ / Neon / Supabase)
-- Run via: node scripts/migrate.mjs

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

-- Append-only compliance audit trail (never truncate or mutate historical rows)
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

-- Performance & lookup indexes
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

-- Enforce append-only semantics on audit_logs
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

-- Row-Level Security (RLS) tenant isolation policies using app.current_org_id.
-- Note: Table owners bypass RLS unless FORCE ROW LEVEL SECURITY is enabled,
-- so auth/portal/public passport queries work via the service role while
-- scoped app roles are strictly isolated to current_setting('app.current_org_id', true).
-- Global system table `idempotency_keys` is intentionally excluded from org RLS.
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
