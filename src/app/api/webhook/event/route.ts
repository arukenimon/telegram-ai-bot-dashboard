import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import type { WebhookBotEventPayload } from "@/types";
import { createHmac, timingSafeEqual } from "crypto";

const MAX_BODY_BYTES = 32 * 1024;
const TIMESTAMP_TOLERANCE_MS = 5 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_PER_BOT = 300;
const RATE_LIMIT_MAX_PER_IP = 600;

type RateLimitState = {
  count: number;
  resetAt: number;
};

const rateLimitByBot = new Map<string, RateLimitState>();
const rateLimitByIp = new Map<string, RateLimitState>();

function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const [first] = forwardedFor.split(",");
    if (first?.trim()) return first.trim();
  }

  const realIp = request.headers.get("x-real-ip");
  if (realIp?.trim()) return realIp.trim();

  return "unknown";
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSignatureHeader(signatureHeader: string): string | null {
  const trimmed = signatureHeader.trim();
  if (trimmed.length === 0) return null;
  const raw = trimmed.startsWith("sha256=") ? trimmed.slice(7) : trimmed;
  if (!/^[a-f0-9]{64}$/i.test(raw)) return null;
  return raw.toLowerCase();
}

function computeSignature(secret: string, timestamp: string, body: Buffer): string {
  return createHmac("sha256", secret)
    .update(timestamp)
    .update(".")
    .update(body)
    .digest("hex");
}

function safeCompareHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  const aBuf = Buffer.from(a, "hex");
  const bBuf = Buffer.from(b, "hex");
  if (aBuf.length !== bBuf.length) return false;
  return timingSafeEqual(aBuf, bBuf);
}

function checkRateLimit(
  map: Map<string, RateLimitState>,
  key: string,
  limit: number,
  now: number,
): boolean {
  const existing = map.get(key);

  if (!existing || now > existing.resetAt) {
    map.set(key, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }

  if (existing.count >= limit) {
    return true;
  }

  existing.count += 1;
  return false;
}

function validateWebhookPayload(
  payload: unknown,
): { ok: true; value: WebhookBotEventPayload } | { ok: false; error: string } {
  if (!isPlainObject(payload)) {
    return { ok: false, error: "Invalid payload format" };
  }

  const allowedKeys = new Set(["botId", "eventType", "message", "metadata"]);
  for (const key of Object.keys(payload)) {
    if (!allowedKeys.has(key)) {
      return { ok: false, error: `Unexpected field: ${key}` };
    }
  }

  const raw = payload as Record<string, unknown>;
  const botId = raw.botId;
  const eventType = raw.eventType;
  const message = raw.message;
  const metadata = raw.metadata;

  if (typeof botId !== "string" || botId.trim().length === 0) {
    return { ok: false, error: "botId is required" };
  }

  if (typeof eventType !== "string" || eventType.trim().length === 0) {
    return { ok: false, error: "eventType is required" };
  }

  if (message !== undefined && typeof message !== "string") {
    return { ok: false, error: "message must be a string" };
  }

  if (metadata !== undefined && !isPlainObject(metadata)) {
    return { ok: false, error: "metadata must be an object" };
  }

  const normalized: WebhookBotEventPayload = {
    botId: botId as string,
    eventType: eventType as string,
  };

  if (message !== undefined) normalized.message = message as string;
  if (metadata !== undefined) normalized.metadata = metadata as Record<string, unknown>;

  return { ok: true, value: normalized };
}

/**
 * POST /api/webhook/event
 * Logs bot runner events (e.g. bot_online, message_handled, gemini_error).
 *
 * Authentication: HMAC signature with per-bot secret + timestamp headers.
 */
export async function POST(request: Request) {
  const timestampHeader = request.headers.get("x-webhook-timestamp");
  const signatureHeader = request.headers.get("x-webhook-signature");
  const now = Date.now();

  if (!timestampHeader || !signatureHeader) {
    console.log("Missing webhook headers");
    return NextResponse.json({ error: "Missing webhook headers" }, { status: 401 });
  }

  const timestampMs = Number(timestampHeader);
  if (!Number.isFinite(timestampMs)) {
    return NextResponse.json({ error: "Invalid timestamp header" }, { status: 400 });
  }

  if (Math.abs(now - timestampMs) > TIMESTAMP_TOLERANCE_MS) {
    console.log("Stale webhook timestamp");
    return NextResponse.json({ error: "Stale timestamp" }, { status: 401 });
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const contentLength = Number(contentLengthHeader);
    if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }
  }

  const contentType = request.headers.get("content-type") || "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return NextResponse.json({ error: "Unsupported content type" }, { status: 415 });
  }

  const clientIp = getClientIp(request);
  if (checkRateLimit(rateLimitByIp, clientIp, RATE_LIMIT_MAX_PER_IP, now)) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  try {
    const bodyBuffer = Buffer.from(await request.arrayBuffer());
    if (bodyBuffer.length > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(bodyBuffer.toString("utf8"));
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const validation = validateWebhookPayload(parsedBody);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const body = validation.value;
    const supabase = createAdminClient();
    const { data: botRow, error: botError } = await supabase
      .from("bots")
      .select("api_key")
      .eq("id", body.botId)
      .single();

    if (botError || !botRow?.api_key) {
      console.log("[webhook/event] Invalid bot ID:", body.botId);
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const signature = parseSignatureHeader(signatureHeader);
    if (!signature) {
      console.log("[webhook/event] Invalid signature header");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const expectedSignature = computeSignature(
      botRow.api_key,
      timestampHeader,
      bodyBuffer,
    );

    if (!safeCompareHex(signature, expectedSignature)) {
      console.log("[webhook/event] Signature mismatch");
      console.log("[webhook/event]   Received:", signature);
      console.log("[webhook/event]   Expected:", expectedSignature);
      console.log("[webhook/event]   Body length:", bodyBuffer.length);
      console.log("[webhook/event]   Body:", bodyBuffer.toString("utf8"));
      console.log("[webhook/event]   Timestamp:", timestampHeader);
      console.log("[webhook/event]   API Key (first 8 chars):", botRow.api_key.substring(0, 8) + "...");
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (checkRateLimit(rateLimitByBot, body.botId, RATE_LIMIT_MAX_PER_BOT, now)) {
      return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
    }

    try {
      const { error: insertError } = await supabase.from("bot_logs").insert({
        bot_id: body.botId,
        event_type: body.eventType,
        message: body.message || null,
        metadata: body.metadata || {},
      });

      if (insertError) {
        console.error("[webhook/event] Insert bot_logs error:", insertError.message);
      }
    } catch (err) {
      console.error("[webhook/event] bot_logs insert failed:", err);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[webhook/event] Error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
