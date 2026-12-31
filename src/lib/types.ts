export type UserRole = "owner" | "admin" | "member" | "auditor";

export type PlanTier = "pilot" | "factory" | "buying_house" | "enterprise";
export type BillingMode = "test" | "live";
export type SubscriptionStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "grace_period"
  | "refunded"
  | "canceled";

export type CertificateStandard =
  | "GOTS"
  | "GRS"
  | "RCS"
  | "OEKO-TEX"
  | "ZDHC-MRSL"
  | "ISO-14001"
  | "UTILITY-LOG";

export type CertificateStatus = "verified" | "expiring" | "expired" | "pending_review" | "rejected";

export type StyleStatus = "ready" | "at_risk" | "blocked" | "minted";

export type SupplierTier = "tier_2_dyeing" | "tier_2_washing" | "tier_2_accessories" | "tier_3_spinning";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  city: string;
  country: string;
  bgmeaId: string;
  plan: PlanTier;
  billingMode: BillingMode;
  subscriptionStatus: SubscriptionStatus;
  trialEndsAt?: string;
  validUntil: string;
  quotas: {
    ocrScansUsed: number;
    ocrScansLimit: number;
    whatsappChasesUsed: number;
    whatsappChasesLimit: number;
    supplierLimit: number;
  };
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface User {
  id: string;
  orgId: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  title: string;
  isDemo?: boolean;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt?: string;
  deletedAt?: string;
}

export interface SafeUser {
  id: string;
  orgId: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
  isDemo?: boolean;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface PasswordResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  usedAt?: string;
  createdAt: string;
}

export interface EmailVerificationToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  usedAt?: string;
  createdAt: string;
}

export interface OutboxEmail {
  id: string;
  orgId?: string;
  toEmail: string;
  subject: string;
  template: string;
  htmlBody: string;
  textBody: string;
  provider: "resend" | "local_outbox";
  providerMessageId?: string;
  previewUrl?: string;
  status: "sent" | "queued_local" | "failed";
  createdAt: string;
}

export interface UtilityTelemetryMetrics {
  periodLabel?: string;
  unitsProduced: number;
  totalWaterLiters: number;
  recycledWaterPercent: number;
  totalEnergyKwh: number;
  totalGasM3: number;
  waterLitersPerUnit: number;
  energyKwhPerUnit: number;
  estimatedCo2eKgPerUnit: number;
  rowCount: number;
}

export interface Supplier {
  id: string;
  orgId: string;
  name: string;
  banglaName: string;
  tier: SupplierTier;
  city: string;
  contactName: string;
  whatsappNumber: string;
  uploadToken: string;
  status: "compliant" | "warning" | "blocked" | "invited";
  lastUploadAt?: string;
  createdAt: string;
  deletedAt?: string;
}

export interface StyleOrder {
  id: string;
  orgId: string;
  styleCode: string;
  buyerName: string;
  buyerPo: string;
  productName: string;
  destinationPort: string;
  quantity: number;
  shipmentDate: string;
  fabricComposition: string;
  recycledPercent: number;
  supplierIds: string[];
  requiredStandards: CertificateStandard[];
  status: StyleStatus;
  passportId?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface ExtractedCertData {
  certNumber: string;
  standard: CertificateStandard;
  facilityName: string;
  validFrom?: string;
  validUntil: string;
  issuer: string;
  scopeSummary: string;
  confidence: number;
  extractionEngine?: "ai_vision" | "pdf_text" | "spreadsheet_telemetry" | "metadata_fallback";
  warnings?: string[];
}

export interface CertificateDoc {
  id: string;
  orgId: string;
  supplierId: string;
  styleId?: string;
  standard: CertificateStandard;
  certNumber: string;
  issuer: string;
  validFrom: string;
  validUntil: string;
  status: CertificateStatus;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256: string;
  storageKey?: string;
  storageProvider?: "vercel_blob" | "local_disk";
  fileUrl?: string;
  source: "dashboard" | "whatsapp_portal" | "demo_seed";
  extracted: ExtractedCertData;
  utilityMetrics?: UtilityTelemetryMetrics;
  notes?: string;
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
}

export interface PassportChainNode {
  stage: string;
  tier: "Tier 3" | "Tier 2" | "Tier 1" | "Export";
  facilityName: string;
  location: string;
  standard?: CertificateStandard;
  certNumber?: string;
  status: "verified" | "pending";
}

export interface DigitalPassport {
  id: string;
  orgId: string;
  styleId: string;
  styleCode: string;
  buyerName: string;
  buyerPo: string;
  productName: string;
  manufacturerName: string;
  manufacturerCity: string;
  bgmeaId: string;
  originCountry: string;
  destinationPort: string;
  quantity: number;
  composition: string;
  recycledContentPercent: number;
  waterLitersPerUnit: number;
  energyKwhPerUnit: number;
  estimatedCo2eKgPerUnit: number;
  esprSchemaVersion: string;
  status: "verified" | "revoked";
  proofHash: string;
  chainOfCustody: PassportChainNode[];
  certificateIds: string[];
  mintedAt: string;
  mintedBy: string;
  revokedAt?: string;
}

export interface Invoice {
  id: string;
  orgId: string;
  invoiceNumber: string;
  plan: PlanTier;
  currency: "BDT" | "USD";
  amount: number;
  status: "paid" | "pending_transfer" | "failed" | "refunded" | "void";
  method: "bank_transfer" | "sslcommerz_card" | "export_lc";
  mode: BillingMode;
  reference: string;
  issuedAt: string;
  dueAt: string;
  paidAt?: string;
}

export interface WebhookEvent {
  id: string;
  orgId: string;
  eventType:
    | "trial.started"
    | "subscription.upgraded"
    | "payment.succeeded"
    | "payment.failed"
    | "payment.refunded";
  mode: BillingMode;
  idempotencyKey: string;
  signatureVerified: boolean;
  payloadSummary: string;
  status: "processed" | "duplicate_ignored" | "rejected";
  receivedAt: string;
}

export interface NotificationItem {
  id: string;
  orgId: string;
  channel: "in_app" | "email" | "whatsapp";
  severity: "info" | "warning" | "critical" | "success";
  title: string;
  body: string;
  href?: string;
  read: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  orgId: string;
  actorId: string;
  actorEmail: string;
  actorRole: UserRole | "system" | "supplier_portal" | "webhook";
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  ip?: string;
  createdAt: string;
}

export interface DatabaseSchema {
  version: number;
  organizations: Organization[];
  users: User[];
  passwordResetTokens: PasswordResetToken[];
  emailVerificationTokens?: EmailVerificationToken[];
  suppliers: Supplier[];
  styles: StyleOrder[];
  certificates: CertificateDoc[];
  passports: DigitalPassport[];
  invoices: Invoice[];
  webhookEvents: WebhookEvent[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
  idempotencyKeys: Record<string, { createdAt: string; responseStatus: number; resourceId: string }>;
  emailOutbox?: OutboxEmail[];
}

export interface SessionPayload {
  userId: string;
  orgId: string;
  email: string;
  role: UserRole;
  name: string;
}
