import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import {
  appendAuditLog,
  consumeEmailVerificationToken,
  createEmailVerificationToken,
  readDb,
  recordOutboxEmail,
  withDbTransaction,
} from "@/lib/db";
import { sendEmailVerificationEmail } from "@/lib/email";
import {
  checkRateLimit,
  getClientIp,
  sanitizeText,
  sha256Hex,
  verifySameOrigin,
} from "@/lib/security";
import { getAppUrl } from "@/lib/utils";

const VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function acceptsJsonExplicitly(req: NextRequest): boolean {
  const accept = (req.headers.get("accept") ?? "").toLowerCase();
  return accept.includes("application/json") && !accept.includes("text/html");
}

export async function GET(req: NextRequest) {
  const wantsJson = acceptsJsonExplicitly(req);
  const appUrl = getAppUrl();
  const rawToken = sanitizeText(req.nextUrl.searchParams.get("token"), 128);

  if (!rawToken || rawToken.length < 16) {
    if (wantsJson) {
      return NextResponse.json(
        { ok: false, error: "Invalid verification token." },
        { status: 400 }
      );
    }
    return NextResponse.redirect(`${appUrl}/dashboard/settings?verified=error`, 307);
  }

  const tokenHash = sha256Hex(rawToken);
  const consumed = await consumeEmailVerificationToken(tokenHash);

  if (!consumed.ok) {
    if (wantsJson) {
      return NextResponse.json(
        { ok: false, error: consumed.error },
        { status: 400 }
      );
    }
    return NextResponse.redirect(`${appUrl}/dashboard/settings?verified=error`, 307);
  }

  const ip = getClientIp(req);
  await withDbTransaction((db) => {
    const user = db.users.find((u) => u.id === consumed.userId && !u.deletedAt);
    if (!user) return;
    user.emailVerified = true;
    appendAuditLog(db, {
      orgId: user.orgId,
      actorId: user.id,
      actorEmail: user.email,
      actorRole: user.role,
      action: "auth.email_verified",
      targetType: "user",
      targetId: user.id,
      summary: "Verified account email address via single-use verification token",
      ip,
    });
  });

  if (wantsJson) {
    return NextResponse.json({ ok: true, userId: consumed.userId });
  }
  return NextResponse.redirect(`${appUrl}/dashboard/settings?verified=1`, 307);
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`auth:verify-email:${ip}`, 10, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many verification email requests. Please wait briefly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const db = await readDb();
  const user = db.users.find(
    (u) => u.id === auth.session.userId && u.orgId === auth.session.orgId && !u.deletedAt
  );
  const org = db.organizations.find(
    (o) => o.id === auth.session.orgId && !o.deletedAt
  );

  if (!user || !org) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  const rawToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + VERIFY_TTL_MS).toISOString();

  await createEmailVerificationToken(user.id, tokenHash, expiresAt);

  const verifyUrl = `${getAppUrl()}/api/auth/verify-email?token=${encodeURIComponent(rawToken)}`;
  const result = await sendEmailVerificationEmail({
    toEmail: user.email,
    userName: user.name,
    orgName: org.name,
    verifyUrl,
  });

  await recordOutboxEmail({
    orgId: org.id,
    toEmail: result.toEmail,
    subject: result.subject,
    template: result.template,
    htmlBody: result.htmlBody,
    textBody: result.textBody,
    provider: result.provider,
    providerMessageId: result.messageId,
    previewUrl: result.previewUrl,
    status: result.status,
  });

  const includePreview = process.env.NODE_ENV !== "production" || Boolean(user.isDemo);

  return NextResponse.json({
    ok: true,
    provider: result.provider,
    status: result.status,
    ...(includePreview ? { previewUrl: verifyUrl } : {}),
  });
}
