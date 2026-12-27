import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { hashPassword } from "@/lib/auth";
import { appendAuditLog, makeId, readDb, writeDb } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  isValidEmail,
  sanitizeText,
  sha256Hex,
  verifySameOrigin,
} from "@/lib/security";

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
  const db = readDb();

  if (action === "request") {
    const email = sanitizeText(body.email, 160).toLowerCase();
    if (!isValidEmail(email)) {
      return NextResponse.json({ error: "Please enter a valid email address" }, { status: 400 });
    }

    const user = db.users.find((u) => u.email.toLowerCase() === email && !u.deletedAt);
    let previewUrl: string | undefined;

    if (user) {
      const rawToken = crypto.randomBytes(24).toString("hex");
      const tokenHash = sha256Hex(rawToken);
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + RESET_TTL_MS).toISOString();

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

      writeDb(db);

      if (process.env.NODE_ENV !== "production" || user.isDemo) {
        previewUrl = `/auth?tab=reset&token=${encodeURIComponent(rawToken)}`;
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
    const record = db.passwordResetTokens.find((t) => t.tokenHash === tokenHash);
    if (!record) {
      return NextResponse.json({ error: "Reset token not found or invalid" }, { status: 400 });
    }
    if (record.usedAt) {
      return NextResponse.json({ error: "Reset token has already been used" }, { status: 400 });
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      return NextResponse.json({ error: "Reset token has expired" }, { status: 400 });
    }

    const user = db.users.find((u) => u.id === record.userId && !u.deletedAt);
    if (!user) {
      return NextResponse.json({ error: "Account not found" }, { status: 404 });
    }

    record.usedAt = new Date().toISOString();
    user.passwordHash = hashPassword(newPassword);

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

    writeDb(db);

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
