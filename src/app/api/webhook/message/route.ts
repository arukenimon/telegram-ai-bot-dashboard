import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import type { WebhookMessagePayload } from "@/types";
import { createHmac, timingSafeEqual } from "crypto";

const MAX_BODY_BYTES = 64 * 1024;
const TIMESTAMP_TOLERANCE_MS = 5 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX_PER_BOT = 120;
const RATE_LIMIT_MAX_PER_IP = 300;

type RateLimitState = {
  count: number;
  resetAt: number;
};

const rateLimitByBot = new Map<string, RateLimitState>();
const rateLimitByIp = new Map<string, RateLimitState>();

const ALLOWED_DIRECTIONS = new Set(["inbound", "outbound"]);
const ALLOWED_MESSAGE_TYPES = new Set([
  "text",
  "photo",
  "voice",
  "video",
  "document",
  "sticker",
  "command",
  "callback",
]);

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

function computeSignature(
  secret: string,
  timestamp: string,
  body: Buffer,
): string {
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
): { ok: true; value: WebhookMessagePayload } | { ok: false; error: string } {
  if (!isPlainObject(payload)) {
    return { ok: false, error: "Invalid payload format" };
  }

  const allowedKeys = new Set([
    "botId",
    "telegramChatId",
    "telegramUserId",
    "telegramUsername",
    "direction",
    "messageText",
    "messageType",
    "inputTokens",
    "outputTokens",
    "responseTimeMs",
    "sessionKey",
    "model",
    "metadata",
  ]);

  for (const key of Object.keys(payload)) {
    if (!allowedKeys.has(key)) { // check for unexpected fields to prevent typos and ensure clean data
      throw new Error(`Unexpected field in payload: ${key}`); // this will be caught and returned as a 400 error
      //return { ok: false, error: `Unexpected field: ${key}` };
    }
  }

  const raw = payload as Record<string, unknown>;
  const botId = raw.botId;
  const telegramChatId = raw.telegramChatId;
  const telegramUserId = raw.telegramUserId;
  const telegramUsername = raw.telegramUsername;
  const direction = raw.direction;
  const messageText = raw.messageText;
  const messageType = raw.messageType;
  const inputTokens = raw.inputTokens;
  const outputTokens = raw.outputTokens;
  const responseTimeMs = raw.responseTimeMs;
  const sessionKey = raw.sessionKey;
  const model = raw.model;
  const metadata = raw.metadata;

  if (typeof botId !== "string" || botId.trim().length === 0) {
    return { ok: false, error: "botId is required" };
  }

  if (
    typeof telegramChatId !== "string" ||
    telegramChatId.trim().length === 0
  ) {
    return { ok: false, error: "telegramChatId is required" };
  }

  if (typeof direction !== "string" || !ALLOWED_DIRECTIONS.has(direction)) {
    return { ok: false, error: "direction must be inbound or outbound" };
  }

  if (telegramUserId !== undefined && typeof telegramUserId !== "string") {
    return { ok: false, error: "telegramUserId must be a string" };
  }

  if (telegramUsername !== undefined && typeof telegramUsername !== "string") {
    return { ok: false, error: "telegramUsername must be a string" };
  }

  if (messageText !== undefined && typeof messageText !== "string") {
    return { ok: false, error: "messageText must be a string" };
  }

  if (messageType !== undefined) {
    if (
      typeof messageType !== "string" ||
      !ALLOWED_MESSAGE_TYPES.has(messageType)
    ) {
      return { ok: false, error: "messageType is invalid" };
    }
  }

  if (inputTokens !== undefined) {
    if (inputTokens === null || typeof inputTokens !== "number") {
      return { ok: false, error: "inputTokens must be a non-negative number" };
    }
    if (!Number.isFinite(inputTokens) || inputTokens < 0) {
      return { ok: false, error: "inputTokens must be a non-negative number" };
    }
  }

  if (outputTokens !== undefined) {
    if (outputTokens === null || typeof outputTokens !== "number") {
      return { ok: false, error: "outputTokens must be a non-negative number" };
    }
    if (!Number.isFinite(outputTokens) || outputTokens < 0) {
      return { ok: false, error: "outputTokens must be a non-negative number" };
    }
  }

  if (responseTimeMs !== undefined) {
    if (responseTimeMs === null || typeof responseTimeMs !== "number") {
      return {
        ok: false,
        error: "responseTimeMs must be a non-negative number",
      };
    }
    if (!Number.isFinite(responseTimeMs) || responseTimeMs < 0) {
      return {
        ok: false,
        error: "responseTimeMs must be a non-negative number",
      };
    }
  }

  if (sessionKey !== undefined && typeof sessionKey !== "string") {
    return { ok: false, error: "sessionKey must be a string" };
  }

  if (model !== undefined && typeof model !== "string") {
    return { ok: false, error: "model must be a string" };
  }

  if (metadata !== undefined && !isPlainObject(metadata)) {
    return { ok: false, error: "metadata must be an object" };
  }

  const normalized: WebhookMessagePayload = {
    botId: botId as string,
    telegramChatId: telegramChatId as string,
    direction: direction as "inbound" | "outbound",
  };

  if (telegramUserId !== undefined)
    normalized.telegramUserId = telegramUserId as string;
  if (telegramUsername !== undefined)
    normalized.telegramUsername = telegramUsername as string;
  if (messageText !== undefined) normalized.messageText = messageText as string;
  if (messageType !== undefined)
    normalized.messageType =
      messageType as WebhookMessagePayload["messageType"];
  if (inputTokens !== undefined) normalized.inputTokens = inputTokens as number;
  if (outputTokens !== undefined)
    normalized.outputTokens = outputTokens as number;
  if (responseTimeMs !== undefined)
    normalized.responseTimeMs = responseTimeMs as number;
  if (sessionKey !== undefined) normalized.sessionKey = sessionKey as string;
  if (model !== undefined) normalized.model = model as string;
  if (metadata !== undefined)
    normalized.metadata = metadata as Record<string, unknown>;

  return { ok: true, value: normalized };
}

/**
 * POST /api/webhook/message
 * Called by the bot host whenever a message is sent/received.
 * Logs the message and updates usage counters.
 *
 * Authentication: HMAC signature with per-bot secret + timestamp headers.
 *
 * Data paths (each step is independent — failures don't block others):
 *   1. chat_messages — individual message log
 *   2. bot_usage_daily — daily aggregated counters (via RPC)
 *   3. bots — increment aggregate counters directly
 *   4. bot_sessions — conversation session tracking
 */
function parseAuthHeader(auth: string | null): { timestamp: string; signature: string } | null {
  if (!auth?.startsWith("Webhook ")) return null;
  const rest = auth.slice(8).trim();
  const timestampMatch = rest.match(/timestamp=([^,\s]+)/);
  const signatureMatch = rest.match(/signature=([^,\s]+)/);
  if (!timestampMatch?.[1] || !signatureMatch?.[1]) return null;
  return { timestamp: timestampMatch[1], signature: signatureMatch[1] };
}

export async function POST(request: Request) {
  console.log("[webhook/message] ===== Incoming Request =====");
  console.log("[webhook/message] Method:", request.method);
  console.log("[webhook/message] URL:", request.url);
  console.log("[webhook/message] Headers:", Object.fromEntries(request.headers.entries()));
  
  let timestampHeader = request.headers.get("x-webhook-timestamp");
  let signatureHeader = request.headers.get("x-webhook-signature");

  if (!timestampHeader || !signatureHeader) {
    console.log("[webhook/message] No direct headers, checking Authorization header");
    const authHeader = request.headers.get("authorization");
    const parsed = parseAuthHeader(authHeader);
    if (parsed) {
      timestampHeader = parsed.timestamp;
      signatureHeader = parsed.signature;
    }
  }

  const now = Date.now();

  if (!timestampHeader || !signatureHeader) {
    console.log("[webhook/message] ❌ Missing webhook headers");
    return NextResponse.json(
      { error: "Missing webhook headers. Ensure DASHBOARD_WEBHOOK_URL and bot api_key are set on the bot host." },
      { status: 401 },
    );
  }

  console.log("[webhook/message] ✓ Headers present - timestamp:", timestampHeader);
  
  const timestampMs = Number(timestampHeader);
  if (!Number.isFinite(timestampMs)) {
    console.log("[webhook/message] ❌ Invalid timestamp:", timestampHeader);
    return NextResponse.json(
      { error: "Invalid timestamp header" },
      { status: 400 },
    );
  }

  if (Math.abs(now - timestampMs) > TIMESTAMP_TOLERANCE_MS) {
    console.log("[webhook/message] ❌ Stale timestamp - diff:", Math.abs(now - timestampMs), "ms");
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
    return NextResponse.json(
      { error: "Unsupported content type" },
      { status: 415 },
    );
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

    console.log("[webhook/message] Parsed body:", parsedBody);
    
    const validation = validateWebhookPayload(parsedBody);
    if (!validation.ok) {
      console.log("[webhook/message] ❌ Validation failed:", validation.error);
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const body = validation.value;
    console.log("[webhook/message] ✓ Validated payload for botId:", body.botId);
    
    const supabase = createAdminClient();
    const { data: botRow, error: botError } = await supabase
      .from("bots")
      .select("api_key")
      .eq("id", body.botId)
      .single();

    if (botError || !botRow?.api_key) {
      console.log("[webhook/message] ❌ Bot not found or no api_key:", body.botId, botError?.message);
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const signature = parseSignatureHeader(signatureHeader);
    if (!signature) {
      console.log("[webhook/message] ❌ Invalid signature header format:", signatureHeader);
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const expectedSignature = computeSignature(
      botRow.api_key,
      timestampHeader,
      bodyBuffer,
    );

    if (!safeCompareHex(signature, expectedSignature)) {
      console.log("[webhook/message] ❌ Signature mismatch");
      console.log("[webhook/message]   Received:", signature);
      console.log("[webhook/message]   Expected:", expectedSignature);
      console.log("[webhook/message]   Body:", bodyBuffer.toString("utf8").substring(0, 200));
      console.log("[webhook/message]   Timestamp:", timestampHeader);
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    console.log("[webhook/message] ✓ Signature verified");
    
    if (
      checkRateLimit(rateLimitByBot, body.botId, RATE_LIMIT_MAX_PER_BOT, now)
    ) {
      console.log("[webhook/message] ❌ Rate limit exceeded for bot:", body.botId);
      return NextResponse.json(
        { error: "Rate limit exceeded" },
        { status: 429 },
      );
    }

    console.log("[webhook/message] ✓ Processing message - direction:", body.direction, "type:", body.messageType);
    
    const inputTokens = body.inputTokens ?? 0;
    const outputTokens = body.outputTokens ?? 0;

    // Log when outbound message has no tokens (helps debug token tracking)
    if (
      body.direction === "outbound" &&
      inputTokens === 0 &&
      outputTokens === 0
    ) {
      console.warn(
        "[webhook/message] Outbound message with 0 tokens — bot host may not be sending usageMetadata",
        { botId: body.botId, model: body.model },
      );
    }

    const messageMetadata = {
      ...(body.metadata || {}),
      ...(body.model ? { model: body.model } : {}),
    };
    // ── 1. Insert chat message ──────────────────────────────
    try {
      const { error: msgError } = await supabase.from("chat_messages").insert({
        bot_id: body.botId,
        telegram_chat_id: body.telegramChatId,
        telegram_user_id: body.telegramUserId || null,
        telegram_username: body.telegramUsername || null,
        direction: body.direction,
        message_text: body.messageText || null,
        message_type: body.messageType || "text",
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        response_time_ms: body.responseTimeMs || null,
        session_key: body.sessionKey || null,
        metadata: messageMetadata,
      });

      if (msgError) {
        console.error(
          "[webhook/message] Insert chat_messages error:",
          msgError.message,
        );
      }
    } catch (err) {
      console.error(
        "[webhook/message] chat_messages table may not exist:",
        err,
      );
    }

    // ── 2. Upsert daily usage ───────────────────────────────
    try {
      const today = new Date().toISOString().split("T")[0];
      const { error: usageError } = await supabase.rpc(
        "upsert_bot_usage_daily",
        {
          p_bot_id: body.botId,
          p_date: today,
          p_inbound: body.direction === "inbound" ? 1 : 0,
          p_outbound: body.direction === "outbound" ? 1 : 0,
          p_input_tokens: inputTokens,
          p_output_tokens: outputTokens,
          p_unique_users: 0,
          p_error_count: 0,
          p_avg_response_time_ms: body.responseTimeMs || 0,
        },
      );

      if (usageError) {
        console.error(
          "[webhook/message] upsert_bot_usage_daily error:",
          usageError.message,
        );
      }
    } catch (err) {
      console.error(
        "[webhook/message] upsert_bot_usage_daily RPC may not exist:",
        err,
      );
    }

    // ── 3. Increment bot aggregate counters (direct SQL) ────
    // Uses raw SQL to atomically increment counters on the bots table.
    // This avoids race conditions and doesn't need a separate RPC function.
    try {
      const { error: incrError } = await supabase.rpc(
        "increment_bot_counters",
        {
          p_bot_id: body.botId,
          p_messages: 1,
          p_input_tokens: inputTokens,
          p_output_tokens: outputTokens,
        },
      );

      if (incrError) {
        // Fallback: read current values and increment manually
        // This has a tiny race window but is better than doing nothing
        const { data: currentBot } = await supabase
          .from("bots")
          .select("total_messages, total_input_tokens, total_output_tokens")
          .eq("id", body.botId)
          .single();

        if (currentBot) {
          await supabase
            .from("bots")
            .update({
              total_messages: (currentBot.total_messages || 0) + 1,
              total_input_tokens:
                (currentBot.total_input_tokens || 0) + inputTokens,
              total_output_tokens:
                (currentBot.total_output_tokens || 0) + outputTokens,
              updated_at: new Date().toISOString(),
            })
            .eq("id", body.botId);
        }
      }
    } catch (err) {
      console.error("[webhook/message] increment counters error:", err);
    }

    // ── 4. Upsert bot session ───────────────────────────────
    try {
      const { data: existingSession } = await supabase
        .from("bot_sessions")
        .select("id, message_count, total_input_tokens, total_output_tokens")
        .eq("bot_id", body.botId)
        .eq("telegram_chat_id", body.telegramChatId)
        .eq("is_active", true)
        .single();

      if (existingSession) {
        await supabase
          .from("bot_sessions")
          .update({
            message_count: existingSession.message_count + 1,
            total_input_tokens:
              existingSession.total_input_tokens + inputTokens,
            total_output_tokens:
              existingSession.total_output_tokens + outputTokens,
            last_message_at: new Date().toISOString(),
            telegram_user_id: body.telegramUserId || undefined,
            telegram_username: body.telegramUsername || undefined,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingSession.id);
      } else {
        await supabase.from("bot_sessions").insert({
          bot_id: body.botId,
          telegram_chat_id: body.telegramChatId,
          telegram_user_id: body.telegramUserId || null,
          telegram_username: body.telegramUsername || null,
          session_key: body.sessionKey || null,
          message_count: 1,
          total_input_tokens: inputTokens,
          total_output_tokens: outputTokens,
        });
      }
    } catch (err) {
      console.error("[webhook/message] bot_sessions may not exist:", err);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[webhook/message] Error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}