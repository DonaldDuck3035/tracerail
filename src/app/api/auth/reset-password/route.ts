import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { hashPassword } from "@/lib/auth";
import {
  appendAuditLog,
  makeId,
  readDb,
  recordOutboxEmail,
  withDbTransaction,
} from "@/lib/db";
import { sendPasswordResetEmail } from "@/lib/email";
import {
  checkRateLimit,
  getClientIp,
  isValidEmail,
  sanitizeText,
  sha256Hex,
  verifySameOrigin,
} from "@/lib/security";
import { getAppUrl } from "@/lib/utils";

const RESET_TTL_MS = 15 * 60 * 1000; // 15 minutes

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`auth:reset:${ip}`, 15, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many password reset attempts. Please try again later." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const action = sanitizeText(body.action, 20);

  if (action === "request") {
    const email = sanitizeText(body.email, 160).toLowerCase();
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 });
    }

    const rawToken = crypto.randomBytes(24).toString("hex");
    const tokenHash = sha256Hex(rawToken);
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + RESET_TTL_MS).toISOString();

    const matchedUser = await withDbTransaction((db) => {
      const user = db.users.find((u) => u.email.toLowerCase() === email && !u.deletedAt);
      if (!user) return null;

      // Invalidate any prior unused tokens for this user
      for (const existing of db.passwordResetTokens) {
        if (existing.userId === user.id && !existing.usedAt) {
          existing.usedAt = now;
        }
      }

      db.passwordResetTokens.push({
        id: makeId("rst"),
        userId: user.id,
        tokenHash,
        expiresAt,
        createdAt: now,
      });

      appendAuditLog(db, {
        orgId: user.orgId,
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: "auth.password_reset_requested",
        targetType: "user",
        targetId: user.id,
        summary: "Generated 15-minute SHA-256 hashed password reset token",
        ip,
      });

      return user;
    });

    let previewUrl: string | undefined;
    if (matchedUser) {
      const relativePreviewUrl = `/auth?tab=reset&token=${encodeURIComponent(rawToken)}`;
      const absoluteResetUrl = `${getAppUrl()}${relativePreviewUrl}`;

      try {
        const emailResult = await sendPasswordResetEmail({
          toEmail: matchedUser.email,
          userName: matchedUser.name,
          resetUrl: absoluteResetUrl,
          expiresInMinutes: 15,
        });
        await recordOutboxEmail({
          orgId: matchedUser.orgId,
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
          "[TraceRail Reset] Failed to dispatch reset email:",
          err instanceof Error ? err.message : "unknown error"
        );
      }

      if (process.env.NODE_ENV !== "production" || matchedUser.isDemo) {
        previewUrl = relativePreviewUrl;
      }
    }

    return NextResponse.json({
      ok: true,
      message:
        "If an active account matches that email, a 15-minute password reset link has been generated.",
      ...(previewUrl ? { previewUrl } : {}),
    });
  }

  if (action === "confirm") {
    const rawToken = sanitizeText(body.token, 128);
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

    if (!rawToken || rawToken.length < 16) {
      return NextResponse.json({ error: "Invalid reset token" }, { status: 400 });
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return NextResponse.json(
        { error: "New password must be between 8 and 128 characters" },
        { status: 400 }
      );
    }

    const tokenHash = sha256Hex(rawToken);
    const dbCheck = await readDb();
    const recordCheck = dbCheck.passwordResetTokens.find((t) => t.tokenHash === tokenHash);
    if (!recordCheck) {
      return NextResponse.json({ error: "Reset token not found or invalid" }, { status: 400 });
    }
    if (recordCheck.usedAt) {
      return NextResponse.json({ error: "Reset token has already been used" }, { status: 400 });
    }
    if (new Date(recordCheck.expiresAt).getTime() < Date.now()) {
      return NextResponse.json({ error: "Reset token has expired" }, { status: 400 });
    }

    const nextPasswordHash = hashPassword(newPassword);

    const outcome = await withDbTransaction((db) => {
      const record = db.passwordResetTokens.find((t) => t.tokenHash === tokenHash);
      if (!record) return { kind: "not_found" as const };
      if (record.usedAt) return { kind: "used" as const };
      if (new Date(record.expiresAt).getTime() < Date.now()) return { kind: "expired" as const };

      const user = db.users.find((u) => u.id === record.userId && !u.deletedAt);
      if (!user) return { kind: "no_user" as const };

      record.usedAt = new Date().toISOString();
      user.passwordHash = nextPasswordHash;

      appendAuditLog(db, {
        orgId: user.orgId,
        actorId: user.id,
        actorEmail: user.email,
        actorRole: user.role,
        action: "auth.password_reset_confirmed",
        targetType: "user",
        targetId: user.id,
        summary: "Password updated via verified single-use reset token",
        ip,
      });

      return { kind: "ok" as const };
    });

    if (outcome.kind === "not_found") {
      return NextResponse.json({ error: "Reset token not found or invalid" }, { status: 400 });
    }
    if (outcome.kind === "used") {
      return NextResponse.json({ error: "Reset token has already been used" }, { status: 400 });
    }
    if (outcome.kind === "expired") {
      return NextResponse.json({ error: "Reset token has expired" }, { status: 400 });
    }
    if (outcome.kind === "no_user") {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      message: "Your password has been updated. You can now sign in.",
    });
  }

  return NextResponse.json(
    { error: "Invalid action. Expected 'request' or 'confirm'." },
    { status: 400 }
  );
}
