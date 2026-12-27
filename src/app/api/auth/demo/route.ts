import { NextResponse, type NextRequest } from "next/server";
import { attachSessionCookie, signSessionToken } from "@/lib/auth";
import { appendAuditLog, readDb, toSafeUser, writeDb } from "@/lib/db";
import { checkRateLimit, getClientIp, verifySameOrigin } from "@/lib/security";

const DEMO_ROLE_EMAIL: Record<"owner" | "admin" | "auditor", string> = {
  owner: "owner@apexknitwear.bd",
  admin: "admin@apexknitwear.bd",
  auditor: "auditor@nordic-retail.eu",
};

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const ip = getClientIp(req);
  const rl = checkRateLimit(`auth:demo:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many demo login attempts. Please wait briefly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let requestedRole: "owner" | "admin" | "auditor" = "owner";
  try {
    const body = (await req.json()) as Record<string, unknown>;
    if (body.role === "admin" || body.role === "auditor" || body.role === "owner") {
      requestedRole = body.role;
    }
  } catch {
    // Allow empty POST body defaulting to owner
  }

  const targetEmail = DEMO_ROLE_EMAIL[requestedRole];
  const db = readDb();
  const user = db.users.find(
    (u) => u.email.toLowerCase() === targetEmail && !u.deletedAt
  );
  if (!user) {
    return NextResponse.json(
      { error: "Seeded demo account is unavailable" },
      { status: 404 }
    );
  }

  const org = db.organizations.find((o) => o.id === user.orgId && !o.deletedAt);
  if (!org) {
    return NextResponse.json(
      { error: "Seeded demo organization is unavailable" },
      { status: 404 }
    );
  }

  user.lastLoginAt = new Date().toISOString();
  appendAuditLog(db, {
    orgId: org.id,
    actorId: user.id,
    actorEmail: user.email,
    actorRole: user.role,
    action: "auth.demo_login",
    targetType: "user",
    targetId: user.id,
    summary: `Started 1-click demo session as ${requestedRole} (${user.email})`,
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
