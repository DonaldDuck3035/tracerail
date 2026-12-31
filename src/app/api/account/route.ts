import { NextResponse, type NextRequest } from "next/server";
import { clearSessionCookie, requireAuth } from "@/lib/auth";
import {
  appendAuditLog,
  readDb,
  toSafeUser,
  withDbTransaction,
  withOrgScope,
} from "@/lib/db";
import { getClientIp, sanitizeText, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, ["owner", "admin"]);
  if ("error" in auth) return auth.error;

  const scope = await withOrgScope(auth.session.orgId);
  if (!scope.org) {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }

  const exportFormat = req.nextUrl.searchParams.get("export");
  if (exportFormat === "json") {
    const dbSnapshot = await readDb();
    const payload = {
      exportedAt: new Date().toISOString(),
      schemaVersion: dbSnapshot.version,
      organization: scope.org,
      users: scope.users.map(toSafeUser),
      suppliers: scope.suppliers,
      styles: scope.styles,
      certificates: scope.certificates,
      passports: scope.passports,
      invoices: scope.invoices,
      webhookEvents: scope.webhookEvents,
      notifications: scope.notifications,
      auditLogs: scope.auditLogs,
    };

    await withDbTransaction((db) => {
      appendAuditLog(db, {
        orgId: auth.session.orgId,
        actorId: auth.session.userId,
        actorEmail: auth.session.email,
        actorRole: auth.session.role,
        action: "account.exported",
        targetType: "organization",
        targetId: auth.session.orgId,
        summary: "Downloaded full org-scoped workspace JSON export",
        ip: getClientIp(req),
      });
    });

    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `tracerail-export-${scope.org.slug}-${dateStamp}.json`;

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  const currentUser = scope.users.find((u) => u.id === auth.session.userId);
  return NextResponse.json({
    org: scope.org,
    user: currentUser ? toSafeUser(currentUser) : null,
  });
}

export async function PATCH(req: NextRequest) {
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

  const result = await withDbTransaction((db) => {
    const org = db.organizations.find(
      (o) => o.id === auth.session.orgId && !o.deletedAt
    );
    if (!org) {
      return { kind: "not_found" as const };
    }

    const changes: string[] = [];
    if (typeof body.name === "string") {
      const clean = sanitizeText(body.name, 140);
      if (clean.length < 2) {
        return { kind: "short_name" as const };
      }
      org.name = clean;
      changes.push("name");
    }
    if (typeof body.city === "string") {
      const clean = sanitizeText(body.city, 80);
      if (clean.length >= 2) {
        org.city = clean;
        changes.push("city");
      }
    }
    if (typeof body.bgmeaId === "string") {
      const clean = sanitizeText(body.bgmeaId, 48);
      if (clean.length >= 2) {
        org.bgmeaId = clean;
        changes.push("bgmeaId");
      }
    }

    if (changes.length === 0) {
      return { kind: "no_fields" as const };
    }

    org.updatedAt = new Date().toISOString();
    appendAuditLog(db, {
      orgId: org.id,
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: "account.updated",
      targetType: "organization",
      targetId: org.id,
      summary: `Updated organization settings (${changes.join(", ")})`,
      ip: getClientIp(req),
    });

    return { kind: "ok" as const, org };
  });

  if (result.kind === "not_found") {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }
  if (result.kind === "short_name") {
    return NextResponse.json({ error: "Organization name is too short" }, { status: 400 });
  }
  if (result.kind === "no_fields") {
    return NextResponse.json(
      { error: "No valid fields provided to update" },
      { status: 400 }
    );
  }

  return NextResponse.json({ org: result.org });
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const auth = await requireAuth(req, ["owner"]);
  if ("error" in auth) return auth.error;

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Confirmation flag required to delete workspace" },
      { status: 400 }
    );
  }

  const confirmed =
    body.confirm === true ||
    body.confirmDelete === true ||
    body.confirmText === "DELETE";

  if (!confirmed) {
    return NextResponse.json(
      { error: "Explicit confirmation ({ confirm: true }) is required" },
      { status: 400 }
    );
  }

  const result = await withDbTransaction((db) => {
    const org = db.organizations.find(
      (o) => o.id === auth.session.orgId && !o.deletedAt
    );
    if (!org) {
      return { kind: "not_found" as const };
    }

    if (org.id === "org_apex_knitwear") {
      return { kind: "demo_protected" as const };
    }

    const now = new Date().toISOString();
    org.deletedAt = now;
    org.updatedAt = now;
    org.subscriptionStatus = "canceled";

    for (const user of db.users) {
      if (user.orgId === org.id && !user.deletedAt) {
        user.deletedAt = now;
      }
    }

    appendAuditLog(db, {
      orgId: org.id,
      actorId: auth.session.userId,
      actorEmail: auth.session.email,
      actorRole: auth.session.role,
      action: "account.soft_deleted",
      targetType: "organization",
      targetId: org.id,
      summary: `Soft-deleted workspace ${org.name} and associated accounts`,
      ip: getClientIp(req),
    });

    return { kind: "ok" as const };
  });

  if (result.kind === "not_found") {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }
  if (result.kind === "demo_protected") {
    return NextResponse.json(
      {
        error:
          "The shared Apex Knitwear demo workspace is protected from deletion. Create a fresh factory account to test soft-delete.",
      },
      { status: 403 }
    );
  }

  const response = NextResponse.json({
    ok: true,
    message: "Workspace scheduled for deletion and session ended.",
  });
  return clearSessionCookie(response);
}
