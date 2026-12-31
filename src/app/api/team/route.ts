import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { hashPassword, requireAuth } from "@/lib/auth";
import {
  appendAuditLog,
  makeId,
  pushNotification,
  recordOutboxEmail,
  toSafeUser,
  withDbTransaction,
  withOrgScope,
} from "@/lib/db";
import { sendTeamInviteEmail } from "@/lib/email";
import {
  getClientIp,
  isValidEmail,
  sanitizeText,
  sha256Hex,
  verifySameOrigin,
} from "@/lib/security";
import type { User, UserRole } from "@/lib/types";
import { getAppUrl } from "@/lib/utils";

const VALID_ROLES = new Set<UserRole>(["owner", "admin", "member", "auditor"]);
const INVITE_TTL_MS = 72 * 60 * 60 * 1000; // 72 hours

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const scope = await withOrgScope(auth.session.orgId);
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

  // Generate unpredictable one-time initial password hash (user activates via 72h token)
  const tempPassword = crypto.randomBytes(18).toString("base64url");
  const passwordHash = hashPassword(tempPassword);
  const rawToken = crypto.randomBytes(24).toString("hex");
  const tokenHash = sha256Hex(rawToken);
  const ip = getClientIp(req);

  const outcome = await withDbTransaction((db) => {
    const exists = db.users.some((u) => u.email.toLowerCase() === email && !u.deletedAt);
    if (exists) {
      return { kind: "conflict" as const };
    }

    const org = db.organizations.find((o) => o.id === auth.session.orgId && !o.deletedAt);
    if (!org) {
      return { kind: "no_org" as const };
    }

    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();
    const newUser: User = {
      id: makeId("usr"),
      orgId: org.id,
      name,
      email,
      passwordHash,
      role,
      title,
      emailVerified: false,
      createdAt: now,
    };

    db.users.push(newUser);
    db.passwordResetTokens.push({
      id: makeId("rst"),
      userId: newUser.id,
      tokenHash,
      expiresAt,
      createdAt: now,
    });

    pushNotification(db, {
      orgId: org.id,
      channel: "email",
      severity: "info",
      title: `Invited ${name} (${role})`,
      body: `Workspace invitation prepared for ${email}. They can activate access via their 72-hour activation link.`,
      href: "/dashboard/settings",
    });

    appendAuditLog(db, {
      orgId: org.id,
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: "team.member_invited",
      targetType: "user",
      targetId: newUser.id,
      summary: `Invited ${email} with role ${role}`,
      ip,
    });

    return { kind: "ok" as const, newUser, org };
  });

  if (outcome.kind === "conflict") {
    return NextResponse.json(
      { error: "A user with this email already exists" },
      { status: 409 }
    );
  }
  if (outcome.kind === "no_org") {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }

  const { newUser, org } = outcome;
  const relativePreviewUrl = `/auth?tab=reset&token=${encodeURIComponent(rawToken)}`;
  const activateUrl = `${getAppUrl()}${relativePreviewUrl}`;

  try {
    const emailResult = await sendTeamInviteEmail({
      toEmail: newUser.email,
      userName: newUser.name,
      inviterName: auth.session.name,
      orgName: org.name,
      role: newUser.role,
      activateUrl,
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
      "[TraceRail Team] Failed to dispatch invite email:",
      err instanceof Error ? err.message : "unknown error"
    );
  }

  const includePreview =
    process.env.NODE_ENV !== "production" || org.id === "org_apex_knitwear";

  return NextResponse.json(
    {
      user: toSafeUser(newUser),
      ...(includePreview ? { invitePreviewUrl: relativePreviewUrl } : {}),
    },
    { status: 201 }
  );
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

  const ip = getClientIp(req);
  const outcome = await withDbTransaction((db) => {
    const target = db.users.find(
      (u) => u.id === userId && u.orgId === auth.session.orgId && !u.deletedAt
    );
    if (!target) {
      return { kind: "not_found" as const };
    }

    if (target.role === "owner" && role !== "owner") {
      const activeOwners = db.users.filter(
        (u) => u.orgId === auth.session.orgId && u.role === "owner" && !u.deletedAt
      );
      if (activeOwners.length <= 1) {
        return { kind: "last_owner" as const };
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
      ip,
    });

    return { kind: "ok" as const, target };
  });

  if (outcome.kind === "not_found") {
    return NextResponse.json({ error: "Team member not found" }, { status: 404 });
  }
  if (outcome.kind === "last_owner") {
    return NextResponse.json(
      { error: "Cannot demote the last active owner of this workspace" },
      { status: 400 }
    );
  }

  return NextResponse.json({ user: toSafeUser(outcome.target) });
}
