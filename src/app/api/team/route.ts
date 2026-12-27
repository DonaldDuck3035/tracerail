import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { hashPassword, requireAuth } from "@/lib/auth";
import {
  appendAuditLog,
  makeId,
  pushNotification,
  readDb,
  toSafeUser,
  withOrgScope,
  writeDb,
} from "@/lib/db";
import {
  getClientIp,
  isValidEmail,
  sanitizeText,
  verifySameOrigin,
} from "@/lib/security";
import type { User, UserRole } from "@/lib/types";

const VALID_ROLES = new Set<UserRole>(["owner", "admin", "member", "auditor"]);

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const scope = withOrgScope(auth.session.orgId);
  const users = scope.users.map(toSafeUser);
  return NextResponse.json({ users });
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

  const name = sanitizeText(body.name, 100);
  const email = sanitizeText(body.email, 160).toLowerCase();
  const title = sanitizeText(body.title, 80) || "Compliance Team Member";
  const roleRaw = sanitizeText(body.role, 24) as UserRole;
  const role: UserRole = VALID_ROLES.has(roleRaw) ? roleRaw : "member";

  if (!name || name.length < 2) {
    return NextResponse.json({ error: "Member name is required" }, { status: 400 });
  }
  if (!isValidEmail(email)) {
    return NextResponse.json({ error: "Valid email address is required" }, { status: 400 });
  }
  if (role === "owner" && auth.session.role !== "owner") {
    return NextResponse.json(
      { error: "Only an organization owner can invite another owner" },
      { status: 403 }
    );
  }

  const db = readDb();
  const exists = db.users.some((u) => u.email.toLowerCase() === email && !u.deletedAt);
  if (exists) {
    return NextResponse.json(
      { error: "A user with this email already exists" },
      { status: 409 }
    );
  }

  // Generate unpredictable one-time initial password hash (user resets via email link)
  const tempPassword = crypto.randomBytes(18).toString("base64url");
  const newUser: User = {
    id: makeId("usr"),
    orgId: auth.session.orgId,
    name,
    email,
    passwordHash: hashPassword(tempPassword),
    role,
    title,
    emailVerified: false,
    createdAt: new Date().toISOString(),
  };

  db.users.push(newUser);

  pushNotification(db, {
    orgId: auth.session.orgId,
    channel: "email",
    severity: "info",
    title: `Invited ${name} (${role})`,
    body: `Workspace invitation prepared for ${email}. They can activate access via password reset.`,
    href: "/dashboard/settings",
  });

  appendAuditLog(db, {
    orgId: auth.session.orgId,
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    action: "team.member_invited",
    targetType: "user",
    targetId: newUser.id,
    summary: `Invited ${email} with role ${role}`,
    ip: getClientIp(req),
  });
  writeDb(db);

  return NextResponse.json({ user: toSafeUser(newUser) }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const auth = await requireAuth(req, ["owner"]);
  if ("error" in auth) return auth.error;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const userId = sanitizeText(body.userId, 64);
  const role = sanitizeText(body.role, 24) as UserRole;
  if (!userId || !VALID_ROLES.has(role)) {
    return NextResponse.json(
      { error: "Valid userId and role (owner | admin | member | auditor) are required" },
      { status: 400 }
    );
  }

  const db = readDb();
  const target = db.users.find(
    (u) => u.id === userId && u.orgId === auth.session.orgId && !u.deletedAt
  );
  if (!target) {
    return NextResponse.json({ error: "Team member not found" }, { status: 404 });
  }

  if (target.role === "owner" && role !== "owner") {
    const activeOwners = db.users.filter(
      (u) => u.orgId === auth.session.orgId && u.role === "owner" && !u.deletedAt
    );
    if (activeOwners.length <= 1) {
      return NextResponse.json(
        { error: "Cannot demote the last active owner of this workspace" },
        { status: 400 }
      );
    }
  }

  const previousRole = target.role;
  target.role = role;

  appendAuditLog(db, {
    orgId: auth.session.orgId,
    actorId: auth.session.userId,
    actorEmail: auth.session.email,
    actorRole: auth.session.role,
    action: "team.role_changed",
    targetType: "user",
    targetId: target.id,
    summary: `Changed role for ${target.email} from ${previousRole} to ${role}`,
    ip: getClientIp(req),
  });
  writeDb(db);

  return NextResponse.json({ user: toSafeUser(target) });
}
