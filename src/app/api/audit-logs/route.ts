import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { withOrgScope } from "@/lib/db";
import { sanitizeText } from "@/lib/security";

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req);
  if ("error" in auth) return auth.error;

  const q = sanitizeText(req.nextUrl.searchParams.get("q"), 120).toLowerCase();
  const scope = await withOrgScope(auth.session.orgId);

  let logs = [...scope.auditLogs].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt)
  );

  if (q) {
    logs = logs.filter(
      (entry) =>
        entry.actorEmail.toLowerCase().includes(q) ||
        entry.actorRole.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.targetType.toLowerCase().includes(q) ||
        entry.targetId.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q)
    );
  }

  return NextResponse.json({ auditLogs: logs, total: logs.length });
}
