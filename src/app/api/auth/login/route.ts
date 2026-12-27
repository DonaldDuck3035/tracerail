import { NextResponse, type NextRequest } from "next/server";
import {
  attachSessionCookie,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { appendAuditLog, readDb, toSafeUser, writeDb } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  isValidEmail,
  sanitizeText,
  verifySameOrigin,
} from "@/lib/security";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`auth:login:${ip}`, 20, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait and try again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const email = sanitizeText(body.email, 160).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";

  if (!isValidEmail(email) || !password) {
    return NextResponse.json(
      { error: "Valid email and password are required" },
      { status: 400 }
    );
  }

  const db = readDb();
  const user = db.users.find((u) => u.email.toLowerCase() === email && !u.deletedAt);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return NextResponse.json(
      { error: "Invalid email or password" },
      { status: 401 }
    );
  }

  const org = db.organizations.find((o) => o.id === user.orgId && !o.deletedAt);
  if (!org) {
    return NextResponse.json(
      { error: "Organization workspace is no longer active" },
      { status: 403 }
    );
  }

  user.lastLoginAt = new Date().toISOString();
  appendAuditLog(db, {
    orgId: org.id,
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: "auth.login",
    targetType: "user",
    targetId: user.id,
    summary: `Signed in as ${user.role}`,
    ip,
  });
  writeDb(db);

  const token = await signSessionToken({
    userId: user.id,
    orgId: org.id,
    email: user.email,
    role: user.role,
    name: user.name,
  });

  const response = NextResponse.json({ user: toSafeUser(user), org });
  return attachSessionCookie(response, token);
}
