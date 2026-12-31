import { NextResponse, type NextRequest } from "next/server";
import { checkRateLimit, getClientIp } from "@/lib/security";
import { processSignedWebhookRequest } from "./_processor";

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rl = checkRateLimit(`webhook:payment:${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Webhook rate limit exceeded" },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const rawBody = await req.text();
  if (!rawBody || rawBody.length > 64_000) {
    return NextResponse.json(
      { error: "Webhook payload empty or too large" },
      { status: 400 }
    );
  }

  const result = await processSignedWebhookRequest({
    rawBody,
    signatureHeader: req.headers.get("x-tracerail-signature"),
    idempotencyKeyHeader: req.headers.get("idempotency-key"),
    ip,
  });

  return NextResponse.json(result.body, { status: result.httpStatus });
}
