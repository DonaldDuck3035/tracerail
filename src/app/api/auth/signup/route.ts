import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { attachSessionCookie, hashPassword, signSessionToken } from "@/lib/auth";
import {
  appendAuditLog,
  createEmailVerificationToken,
  makeId,
  pushNotification,
  recordOutboxEmail,
  toSafeUser,
  withDbTransaction,
} from "@/lib/db";
import { sendEmailVerificationEmail } from "@/lib/email";
import {
  checkRateLimit,
  getClientIp,
  isValidEmail,
  sanitizeText,
  sha256Hex,
  verifySameOrigin,
} from "@/lib/security";
import type { Organization, Supplier, User } from "@/lib/types";
import { getAppUrl } from "@/lib/utils";

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "factory"
  );
}

const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`auth:signup:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many signup attempts. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const name = sanitizeText(body.name, 100);
  const email = sanitizeText(body.email, 160).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  const orgName = sanitizeText(body.orgName, 140);
  const city = sanitizeText(body.city, 80) || "Gazipur";
  const bgmeaId = sanitizeText(body.bgmeaId, 40) || `BGMEA-${Math.floor(1000 + Math.random() * 9000)}`;

  if (!name || name.length < 2) {
    return NextResponse.json({ error: "Full name is required" }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Please provide a valid work email" }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "Password must be between 8 and 128 characters" },
      { status: 400 }
    );
  }
  if (!orgName || orgName.length < 2) {
    return NextResponse.json({ error: "Factory or organization name is required" }, { status: 400 });
  }

  const passwordHash = hashPassword(password);

  const outcome = await withDbTransaction((db) => {
    const existingUser = db.users.find((u) => u.email.toLowerCase() === email && !u.deletedAt);
    if (existingUser) {
      return { kind: "conflict" as const };
    }

    const now = new Date().toISOString();
    const trialEndsAt = new Date(Date.now() + 14 * 86_400_000).toISOString();
    const orgId = makeId("org");
    const userId = makeId("usr");
    const slugBase = slugify(orgName);
    const slug = db.organizations.some((o) => o.slug === slugBase)
      ? `${slugBase}-${crypto.randomBytes(2).toString("hex")}`
      : slugBase;

    const org: Organization = {
      id: orgId,
      name: orgName,
      slug,
      city,
      country: "Bangladesh",
      bgmeaId,
      plan: "pilot",
      billingMode: "test",
      subscriptionStatus: "trialing",
      trialEndsAt,
      validUntil: trialEndsAt,
      quotas: {
        ocrScansUsed: 0,
        ocrScansLimit: 100,
        whatsappChasesUsed: 0,
        whatsappChasesLimit: 100,
        supplierLimit: 10,
      },
      createdAt: now,
      updatedAt: now,
    };

    const user: User = {
      id: userId,
      orgId,
      name,
      email,
      passwordHash,
      role: "owner",
      title: "Account Owner",
      emailVerified: false,
      createdAt: now,
      lastLoginAt: now,
    };

    const sampleSupplier: Supplier = {
      id: makeId("sup"),
      orgId,
      name: "Sample Dyeing Partner Ltd.",
      banglaName: "নমুনা ডাইং পার্টনার লিঃ",
      tier: "tier_2_dyeing",
      city,
      contactName: "Factory Compliance Desk",
      whatsappNumber: "+8801700000000",
      uploadToken: `${slug.slice(0, 12)}-${crypto.randomBytes(4).toString("hex")}`,
      status: "invited",
      createdAt: now,
    };

    db.organizations.push(org);
    db.users.push(user);
    db.suppliers.push(sampleSupplier);

    pushNotification(db, {
      orgId,
      channel: "in_app",
      severity: "info",
      title: "Welcome to TraceRail",
      body: `Your 14-day pilot workspace for ${orgName} is ready. Share your sample supplier link to collect your first certificate.`,
      href: "/dashboard/suppliers",
    });

    appendAuditLog(db, {
      orgId,
      actorId: userId,
      actorEmail: email,
      actorRole: "owner",
      action: "auth.signup",
      targetType: "organization",
      targetId: orgId,
      summary: `Created workspace ${orgName} (${bgmeaId}) on Pilot trial`,
      ip,
    });

    return { kind: "ok" as const, user, org };
  });

  if (outcome.kind === "conflict") {
    return NextResponse.json(
      { error: "An account with this email already exists" },
      { status: 409 }
    );
  }

  const { user, org } = outcome;

  try {
    const rawVerifyToken = crypto.randomBytes(24).toString("hex");
    const verifyTokenHash = sha256Hex(rawVerifyToken);
    const expiresAt = new Date(Date.now() + EMAIL_VERIFY_TTL_MS).toISOString();
    await createEmailVerificationToken(user.id, verifyTokenHash, expiresAt);

    const verifyUrl = `${getAppUrl()}/api/auth/verify-email?token=${encodeURIComponent(rawVerifyToken)}`;
    const emailResult = await sendEmailVerificationEmail({
      toEmail: user.email,
      userName: user.name,
      orgName: org.name,
      verifyUrl,
    });
    await recordOutboxEmail({
      orgId: org.id,
      toEmail: emailResult.toEmail,
      subject: emailResult.subject,
      template: emailResult.template,
      htmlBody: emailResult.htmlBody,
      textBody: emailResult.textBody,
      provider: emailResult.provider,
      providerMessageId: emailResult.messageId,
      previewUrl: emailResult.previewUrl,
      status: emailResult.status,
    });
  } catch (err) {
    console.warn(
      "[TraceRail Signup] Failed to dispatch verification email:",
      err instanceof Error ? err.message : "unknown error"
    );
  }

  const token = await signSessionToken({
    userId: user.id,
    orgId: org.id,
    email: user.email,
    role: user.role,
    name: user.name,
  });

  const response = NextResponse.json(
    { user: toSafeUser(user), org },
    { status: 201 }
  );
  return attachSessionCookie(response, token);
}
