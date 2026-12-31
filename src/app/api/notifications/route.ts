import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { withDbTransaction, withOrgScope } from "@/lib/db";
import { sanitizeText, verifySameOrigin } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const scope = await withOrgScope(auth.session.orgId);
  const notifications = [...scope.notifications].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );
  const unreadCount = notifications.filter((n) => !n.read).length;

  return NextResponse.json({ notifications, unreadCount });
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  }

  const auth = await requireAuth(req, ["owner", "admin", "member"]);
  if ("error" in auth) return auth.error;

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const markAll =
    body.markAllRead === true || body.all === true || body.action === "mark_all_read";
  const targetId = sanitizeText(body.id, 64);

  if (!markAll && !targetId) {
    return NextResponse.json(
      { error: "Provide notification id or markAllRead: true" },
      { status: 400 }
    );
  }

  const result = await withDbTransaction((db) => {
    if (markAll) {
      let updated = 0;
      for (const item of db.notifications) {
        if (item.orgId === auth.session.orgId && !item.read) {
          item.read = true;
          updated += 1;
        }
      }
      return { kind: "all" as const, updated };
    }

    const notification = db.notifications.find(
      (n) => n.id === targetId && n.orgId === auth.session.orgId
    );
    if (!notification) {
      return { kind: "not_found" as const };
    }

    notification.read = true;
    const unreadCount = db.notifications.filter(
      (n) => n.orgId === auth.session.orgId && !n.read
    ).length;

    return { kind: "one" as const, notification, unreadCount };
  });

  if (result.kind === "all") {
    return NextResponse.json({ ok: true, updated: result.updated, unreadCount: 0 });
  }
  if (result.kind === "not_found") {
    return NextResponse.json({ error: "Notification not found" }, { status: 404 });
  }

  return NextResponse.json({
    ok: true,
    notification: result.notification,
    unreadCount: result.unreadCount,
  });
}
