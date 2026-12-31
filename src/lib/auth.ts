import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { isRoleAllowed, readDb } from "./db";
import type { SessionPayload, UserRole } from "./types";

export const SESSION_COOKIE_NAME = "tracerail_session";

function getJwtSecret(): Uint8Array {
  const secret =
    process.env.TRACERAIL_JWT_SECRET ||
    "dev-tracerail-local-jwt-secret-key-2026-change-in-prod-9f8e7d6c";
  return new TextEncoder().encode(secret);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (
      typeof payload.userId === "string" &&
      typeof payload.orgId === "string" &&
      typeof payload.email === "string" &&
      typeof payload.role === "string" &&
      typeof payload.name === "string"
    ) {
      return {
        userId: payload.userId,
        orgId: payload.orgId,
        email: payload.email,
        role: payload.role as UserRole,
        name: payload.name,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function attachSessionCookie(response: NextResponse, token: string): NextResponse {
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return response;
}

export function clearSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}

export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;
  return verifySessionToken(raw);
}

export async function requireAuth(
  req: NextRequest,
  allowedRoles?: UserRole[]
): Promise<{ session: SessionPayload } | { error: NextResponse }> {
  const raw = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) {
    return {
      error: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }

  const session = await verifySessionToken(raw);
  if (!session) {
    return {
      error: NextResponse.json({ error: "Invalid or expired session" }, { status: 401 }),
    };
  }

  const db = await readDb();
  const user = db.users.find(
    (u) => u.id === session.userId && u.orgId === session.orgId && !u.deletedAt
  );
  if (!user) {
    return {
      error: NextResponse.json({ error: "Account not found" }, { status: 401 }),
    };
  }

  if (!isRoleAllowed(user.role, allowedRoles)) {
    return {
      error: NextResponse.json(
        { error: `Role '${user.role}' is not permitted for this action` },
        { status: 403 }
      ),
    };
  }

  return {
    session: {
      userId: user.id,
      orgId: user.orgId,
      email: user.email,
      role: user.role,
      name: user.name,
    },
  };
}
