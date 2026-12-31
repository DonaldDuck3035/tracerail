import { NextResponse, type NextRequest } from "next/server";
import { requireAuth } from "@/lib/auth";
import { readDb, toSafeUser } from "@/lib/db";

export async function GET(req: NextRequest) {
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
    return NextResponse.json({ error: "Session account not found" }, { status: 401 });
  }

  return NextResponse.json({ user: toSafeUser(user), org });
}
