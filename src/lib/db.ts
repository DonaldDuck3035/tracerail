import crypto from "crypto";
import fs from "fs";
import path from "path";
import type {
  AuditLogEntry,
  CertificateDoc,
  DatabaseSchema,
  DigitalPassport,
  Invoice,
  NotificationItem,
  Organization,
  StyleOrder,
  Supplier,
  User,
  UserRole,
} from "./types";

const DB_VERSION = 1;

function getDbFilePath(): string {
  if (process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join("/tmp", "tracerail-db.json");
  }
  return path.join(process.cwd(), ".local-db", "tracerail-db.json");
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
      reviewedBy: "Tanvir Ahmed",
      createdAt: isoDaysFromNow(-7),
      updatedAt: isoDaysFromNow(-7),
    },
  ];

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
  };
}

let memoryCache: DatabaseSchema | null = null;

function ensureDir(filePath: string) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function readDb(): DatabaseSchema {
  if (memoryCache) return memoryCache;

  const filePath = getDbFilePath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, "utf8");
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && parsed.version === DB_VERSION) {
        memoryCache = parsed;
        return memoryCache;
      }
    }
  } catch {
    // Re-seed if corrupted or unreadable
  }

  const seed = buildSeedDb();
  writeDb(seed);
  return seed;
}

export function writeDb(next: DatabaseSchema): void {
  memoryCache = next;
  const filePath = getDbFilePath();
  try {
    ensureDir(filePath);
    const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), "utf8");
    fs.renameSync(tmpPath, filePath);
  } catch {
    // On extreme read-only restrictions, memoryCache still serves the warm instance
  }
}

export function getStorageMode(): "tmp_serverless" | "local_disk" {
  return process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME
    ? "tmp_serverless"
    : "local_disk";
}

/**
 * Row-Level Security (RLS) helper:
 * Guarantees every query/list is strictly scoped to the authenticated organization.
 */
export function withOrgScope(orgId: string) {
  const db = readDb();
  const org = db.organizations.find((o) => o.id === orgId && !o.deletedAt) ?? null;
  return {
    org,
    users: db.users.filter((u) => u.orgId === orgId && !u.deletedAt),
    suppliers: db.suppliers.filter((s) => s.orgId === orgId && !s.deletedAt),
    styles: db.styles.filter((s) => s.orgId === orgId && !s.deletedAt),
    certificates: db.certificates.filter((c) => c.orgId === orgId && !c.deletedAt),
    passports: db.passports.filter((p) => p.orgId === orgId),
    invoices: db.invoices.filter((i) => i.orgId === orgId),
    webhookEvents: db.webhookEvents.filter((w) => w.orgId === orgId),
    notifications: db.notifications.filter((n) => n.orgId === orgId),
    auditLogs: db.auditLogs.filter((a) => a.orgId === orgId),
  };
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
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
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
