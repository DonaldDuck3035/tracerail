import {
  appendAuditLog,
  getIdempotencyRecord,
  makeId,
  pushNotification,
  saveIdempotencyRecord,
  withDbTransaction,
} from "@/lib/db";
import { sanitizeText, verifyWebhookSignature } from "@/lib/security";
import type { BillingMode, PlanTier, WebhookEvent } from "@/lib/types";

export const PLAN_CATALOG: Record<
  PlanTier,
  {
    priceBdt: number;
    priceUsd: number;
    ocrScansLimit: number;
    whatsappChasesLimit: number;
    supplierLimit: number;
  }
> = {
  pilot: {
    priceBdt: 0,
    priceUsd: 0,
    ocrScansLimit: 100,
    whatsappChasesLimit: 100,
    supplierLimit: 10,
  },
  factory: {
    priceBdt: 60000,
    priceUsd: 500,
    ocrScansLimit: 1000,
    whatsappChasesLimit: 500,
    supplierLimit: 50,
  },
  buying_house: {
    priceBdt: 180000,
    priceUsd: 1500,
    ocrScansLimit: 5000,
    whatsappChasesLimit: 2500,
    supplierLimit: 250,
  },
  enterprise: {
    priceBdt: 480000,
    priceUsd: 4000,
    ocrScansLimit: 25000,
    whatsappChasesLimit: 10000,
    supplierLimit: 1000,
  },
};

export type SupportedWebhookEventType = WebhookEvent["eventType"];

export const SUPPORTED_WEBHOOK_EVENTS = new Set<SupportedWebhookEventType>([
  "trial.started",
  "subscription.upgraded",
  "payment.succeeded",
  "payment.failed",
  "payment.refunded",
]);

export interface WebhookProcessResult {
  httpStatus: number;
  body: Record<string, unknown>;
}

export async function processSignedWebhookRequest(params: {
  rawBody: string;
  signatureHeader: string | null;
  idempotencyKeyHeader: string | null;
  ip?: string;
}): Promise<WebhookProcessResult> {
  const { rawBody, signatureHeader, idempotencyKeyHeader, ip } = params;

  const signatureVerified = verifyWebhookSignature(rawBody, signatureHeader);
  if (!signatureVerified) {
    return {
      httpStatus: 401,
      body: { error: "Invalid or expired HMAC webhook signature" },
    };
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>;
  } catch {
    return {
      httpStatus: 400,
      body: { error: "Invalid JSON webhook payload" },
    };
  }

  const eventType = sanitizeText(payload.eventType, 48) as SupportedWebhookEventType;
  if (!SUPPORTED_WEBHOOK_EVENTS.has(eventType)) {
    return {
      httpStatus: 400,
      body: { error: `Unsupported webhook eventType: ${eventType || "missing"}` },
    };
  }

  const orgId = sanitizeText(payload.orgId, 64);
  const idempotencyKey =
    sanitizeText(idempotencyKeyHeader, 128) ||
    sanitizeText(payload.idempotencyKey, 128) ||
    `evt_${Date.now()}`;
  const mode: BillingMode = payload.mode === "live" ? "live" : "test";
  const invoiceId = sanitizeText(payload.invoiceId, 64) || undefined;
  const planInput = sanitizeText(payload.plan, 32) as PlanTier;
  const validPlan: PlanTier | undefined = Object.prototype.hasOwnProperty.call(
    PLAN_CATALOG,
    planInput
  )
    ? planInput
    : undefined;

  return withDbTransaction((db) => {
    const org = db.organizations.find((o) => o.id === orgId && !o.deletedAt);
    if (!org) {
      return {
        httpStatus: 404,
        body: { error: "Target organization not found" },
      };
    }

    const namespacedKey = `webhook:${idempotencyKey}`;
    const existing = getIdempotencyRecord(db, namespacedKey);
    if (existing) {
      const dupEvent: WebhookEvent = {
        id: makeId("wh"),
        orgId: org.id,
        eventType,
        mode,
        idempotencyKey,
        signatureVerified: true,
        payloadSummary: `Duplicate ${eventType} safely ignored (key: ${idempotencyKey})`,
        status: "duplicate_ignored",
        receivedAt: new Date().toISOString(),
      };
      db.webhookEvents.unshift(dupEvent);
      return {
        httpStatus: 200,
        body: {
          ok: true,
          duplicate: true,
          event: dupEvent,
        },
      };
    }

    const now = new Date();
    const nowIso = now.toISOString();
    let summary = "";

    const matchedInvoice = invoiceId
      ? db.invoices.find((i) => i.id === invoiceId && i.orgId === org.id)
      : undefined;

    switch (eventType) {
      case "trial.started": {
        const trialEnd = new Date(now.getTime() + 14 * 86_400_000).toISOString();
        org.subscriptionStatus = "trialing";
        org.trialEndsAt = trialEnd;
        org.validUntil = trialEnd;
        summary = `14-day trial activated until ${trialEnd.slice(0, 10)}`;
        break;
      }
      case "subscription.upgraded": {
        const nextPlan: PlanTier = validPlan ?? "buying_house";
        const spec = PLAN_CATALOG[nextPlan];
        org.plan = nextPlan;
        org.subscriptionStatus = "active";
        org.quotas.ocrScansLimit = Math.max(org.quotas.ocrScansLimit, spec.ocrScansLimit);
        org.quotas.whatsappChasesLimit = Math.max(
          org.quotas.whatsappChasesLimit,
          spec.whatsappChasesLimit
        );
        org.quotas.supplierLimit = Math.max(org.quotas.supplierLimit, spec.supplierLimit);
        org.validUntil = new Date(now.getTime() + 365 * 86_400_000).toISOString();
        summary = `Upgraded subscription to ${nextPlan} (${spec.ocrScansLimit.toLocaleString("en-US")} OCR scans/mo)`;
        break;
      }
      case "payment.succeeded": {
        org.subscriptionStatus = "active";
        org.validUntil = new Date(now.getTime() + 365 * 86_400_000).toISOString();
        if (matchedInvoice) {
          matchedInvoice.status = "paid";
          matchedInvoice.paidAt = nowIso;
          summary = `Settled invoice ${matchedInvoice.invoiceNumber} (${matchedInvoice.currency} ${matchedInvoice.amount.toLocaleString("en-US")})`;
        } else {
          summary = `Payment settled in ${mode} mode; subscription active for 12 months`;
        }
        break;
      }
      case "payment.failed": {
        org.subscriptionStatus = "grace_period";
        if (matchedInvoice) {
          matchedInvoice.status = "failed";
          summary = `Payment failed for ${matchedInvoice.invoiceNumber}; moved to grace period`;
        } else {
          summary = `Payment failed in ${mode} mode; org placed in 7-day grace period`;
        }
        break;
      }
      case "payment.refunded": {
        org.subscriptionStatus = "refunded";
        if (matchedInvoice) {
          matchedInvoice.status = "refunded";
          summary = `Refunded invoice ${matchedInvoice.invoiceNumber}`;
        } else {
          summary = `Refund processed in ${mode} mode; status updated to refunded`;
        }
        break;
      }
    }

    org.updatedAt = nowIso;

    const event: WebhookEvent = {
      id: makeId("wh"),
      orgId: org.id,
      eventType,
      mode,
      idempotencyKey,
      signatureVerified: true,
      payloadSummary: summary,
      status: "processed",
      receivedAt: nowIso,
    };

    db.webhookEvents.unshift(event);
    if (db.webhookEvents.length > 200) {
      db.webhookEvents = db.webhookEvents.slice(0, 200);
    }

    saveIdempotencyRecord(db, namespacedKey, 200, event.id);

    pushNotification(db, {
      orgId: org.id,
      channel: "in_app",
      severity:
        eventType === "payment.failed"
          ? "warning"
          : eventType === "payment.refunded"
            ? "info"
            : "success",
      title: `Billing event: ${eventType}`,
      body: summary,
      href: "/dashboard/billing",
    });

    appendAuditLog(db, {
      orgId: org.id,
      actorId: "webhook",
      actorEmail: "webhooks@tracerail.bd",
      actorRole: "webhook",
      action: `billing.webhook.${eventType}`,
      targetType: "organization",
      targetId: org.id,
      summary: `Verified HMAC webhook (${mode}): ${summary}`,
      ip,
    });

    return {
      httpStatus: 200,
      body: {
        ok: true,
        event,
        org,
      },
    };
  });
}
