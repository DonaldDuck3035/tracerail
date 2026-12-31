import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { appendAuditLog, makeId, readDb, withDbTransaction, withOrgScope } from "@/lib/db";
import {
  getClientIp,
  sanitizeText,
  signWebhookPayload,
  verifySameOrigin,
} from "@/lib/security";
import type { BillingMode, Invoice, PlanTier } from "@/lib/types";
import {
  PLAN_CATALOG,
  SUPPORTED_WEBHOOK_EVENTS,
  processSignedWebhookRequest,
  type SupportedWebhookEventType,
} from "../webhooks/payment/_processor";

const VALID_METHODS = new Set<Invoice["method"]>([
  "bank_transfer",
  "sslcommerz_card",
  "export_lc",
]);

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const scope = await withOrgScope(auth.session.orgId);
  if (!scope.org) {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }

  return NextResponse.json({
    org: scope.org,
    billing: {
      plan: scope.org.plan,
      billingMode: scope.org.billingMode,
      subscriptionStatus: scope.org.subscriptionStatus,
      trialEndsAt: scope.org.trialEndsAt,
      validUntil: scope.org.validUntil,
      quotas: scope.org.quotas,
    },
    invoices: [...scope.invoices].sort((a, b) => b.issuedAt.localeCompare(a.issuedAt)),
    webhookEvents: [...scope.webhookEvents].sort((a, b) =>
      b.receivedAt.localeCompare(a.receivedAt)
    ),
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const auth = await requireAuth(req, ["owner", "admin"]);
  if ("error" in auth) return auth.error;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const action = sanitizeText(body.action, 32);
  const ip = getClientIp(req);

  // Mode toggle (either explicit action="toggle_mode" or direct billingMode field)
  if (
    action === "toggle_mode" ||
    action === "set_mode" ||
    (!action && (body.billingMode === "test" || body.billingMode === "live"))
  ) {
    const nextMode: BillingMode =
      body.mode === "live" || body.billingMode === "live" ? "live" : "test";

    const org = await withDbTransaction((db) => {
      const target = db.organizations.find(
        (o) => o.id === auth.session.orgId && !o.deletedAt
      );
      if (!target) return null;

      target.billingMode = nextMode;
      target.updatedAt = new Date().toISOString();

      appendAuditLog(db, {
        orgId: target.id,
        actorId: auth.session.userId,
        actorEmail: auth.session.email,
        actorRole: auth.session.role,
        action: "billing.mode_changed",
        targetType: "organization",
        targetId: target.id,
        summary: `Switched billing mode to ${nextMode.toUpperCase()}`,
        ip,
      });
      return target;
    });

    if (!org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    return NextResponse.json({ org, billingMode: org.billingMode });
  }

  // Server-signed simulated webhook routed through the exact HMAC verifier & processor
  if (action === "simulate_webhook") {
    const eventType = sanitizeText(
      body.eventType,
      48
    ) as SupportedWebhookEventType;
    if (!SUPPORTED_WEBHOOK_EVENTS.has(eventType)) {
      return NextResponse.json(
        { error: "Invalid eventType for webhook simulation" },
        { status: 400 }
      );
    }

    const db = await readDb();
    const org = db.organizations.find(
      (o) => o.id === auth.session.orgId && !o.deletedAt
    );
    if (!org) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    const idempotencyKey =
      sanitizeText(body.idempotencyKey, 128) ||
      `sim_${eventType.replace(/\./g, "_")}_${crypto.randomBytes(4).toString("hex")}`;
    const planRaw = sanitizeText(body.plan, 32) as PlanTier;
    const plan: PlanTier = Object.prototype.hasOwnProperty.call(PLAN_CATALOG, planRaw)
      ? planRaw
      : org.plan === "pilot"
        ? "factory"
        : "buying_house";
    const invoiceId = sanitizeText(body.invoiceId, 64) || undefined;

    const rawBody = JSON.stringify({
      eventType,
      orgId: org.id,
      mode: org.billingMode,
      plan,
      invoiceId,
      idempotencyKey,
      simulatedAt: new Date().toISOString(),
    });

    const timestamp = String(Math.floor(Date.now() / 1000));
    const signatureHeader = signWebhookPayload(rawBody, timestamp);

    const result = await processSignedWebhookRequest({
      rawBody,
      signatureHeader,
      idempotencyKeyHeader: idempotencyKey,
      ip,
    });

    return NextResponse.json(
      {
        ...result.body,
        signatureHeaderPreview: `${signatureHeader.slice(0, 32)}...`,
        idempotencyKey,
      },
      { status: result.httpStatus }
    );
  }

  // Create BDT bank transfer or USD export LC invoice
  if (action === "create_invoice" || !action) {
    const planRaw = sanitizeText(body.plan, 32) as PlanTier;
    const plan: PlanTier = Object.prototype.hasOwnProperty.call(PLAN_CATALOG, planRaw)
      ? planRaw
      : "factory";
    const currency: "BDT" | "USD" = body.currency === "USD" ? "USD" : "BDT";
    const methodRaw = sanitizeText(body.method, 32) as Invoice["method"];
    const method: Invoice["method"] = VALID_METHODS.has(methodRaw)
      ? methodRaw
      : currency === "USD"
        ? "export_lc"
        : "bank_transfer";

    const spec = PLAN_CATALOG[plan];
    const amount = currency === "USD" ? spec.priceUsd : spec.priceBdt;
    if (amount <= 0) {
      return NextResponse.json(
        { error: "Select a paid plan (factory, buying_house, or enterprise) to generate an invoice." },
        { status: 400 }
      );
    }

    const invoice = await withDbTransaction((db) => {
      const org = db.organizations.find(
        (o) => o.id === auth.session.orgId && !o.deletedAt
      );
      if (!org) return null;

      const now = Date.now();
      const invoiceNumber = `TR-INV-${new Date().getFullYear()}-${String(
        Math.floor(1000 + Math.random() * 9000)
      )}`;
      const reference =
        sanitizeText(body.reference, 80) ||
        `${currency === "BDT" ? "RTGS" : "LC"}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

      const nextInvoice: Invoice = {
        id: makeId("inv"),
        orgId: org.id,
        invoiceNumber,
        plan,
        currency,
        amount,
        status: "pending_transfer",
        method,
        mode: org.billingMode,
        reference,
        issuedAt: new Date(now).toISOString(),
        dueAt: new Date(now + 30 * 86_400_000).toISOString(),
      };

      db.invoices.unshift(nextInvoice);
      appendAuditLog(db, {
        orgId: org.id,
        actorId: auth.session.userId,
        actorEmail: auth.session.email,
        actorRole: auth.session.role,
        action: "billing.invoice_created",
        targetType: "invoice",
        targetId: nextInvoice.id,
        summary: `Generated ${nextInvoice.invoiceNumber} for ${plan} (${currency} ${amount.toLocaleString("en-US")}) via ${method}`,
        ip,
      });

      return nextInvoice;
    });

    if (!invoice) {
      return NextResponse.json({ error: "Organization not found" }, { status: 404 });
    }

    return NextResponse.json({ invoice }, { status: 201 });
  }

  return NextResponse.json(
    { error: "Unknown billing action" },
    { status: 400 }
  );
}
