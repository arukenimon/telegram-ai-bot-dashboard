import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import type { WebhookMessagePayload } from "@/types";

/**
 * POST /api/webhook/message
 * Called by the bot host whenever a message is sent/received.
 * Logs the message and updates usage counters.
 *
 * Authentication: x-api-key header must match BOT_HOST_API_KEY.
 *
 * Data paths (each step is independent — failures don't block others):
 *   1. chat_messages — individual message log
 *   2. bot_usage_daily — daily aggregated counters (via RPC)
 *   3. bots — increment aggregate counters directly
 *   4. bot_sessions — conversation session tracking
 */
export async function POST(request: Request) {
  const apiKey = request.headers.get("x-api-key");
  const expectedKey = process.env.DASHBOARD_WEBHOOK_API_KEY;

  if (!expectedKey) {
    return NextResponse.json(
      { error: "Webhook not configured" },
      { status: 500 },
    );
  }

  if (!apiKey || apiKey !== expectedKey) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as WebhookMessagePayload;

    if (!body.botId || !body.telegramChatId || !body.direction) {
      return NextResponse.json(
        { error: "Missing required fields: botId, telegramChatId, direction" },
        { status: 400 }
      );
    }

    const supabase = createAdminClient();
    const inputTokens = body.inputTokens ?? 0;
    const outputTokens = body.outputTokens ?? 0;

    // Log when outbound message has no tokens (helps debug token tracking)
    if (body.direction === "outbound" && inputTokens === 0 && outputTokens === 0) {
      console.warn(
        "[webhook/message] Outbound message with 0 tokens — bot host may not be sending usageMetadata",
        { botId: body.botId, model: body.model }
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
        console.error("[webhook/message] Insert chat_messages error:", msgError.message);
      }
    } catch (err) {
      console.error("[webhook/message] chat_messages table may not exist:", err);
    }

    // ── 2. Upsert daily usage ───────────────────────────────
    try {
      const today = new Date().toISOString().split("T")[0];
      const { error: usageError } = await supabase.rpc("upsert_bot_usage_daily", {
        p_bot_id: body.botId,
        p_date: today,
        p_inbound: body.direction === "inbound" ? 1 : 0,
        p_outbound: body.direction === "outbound" ? 1 : 0,
        p_input_tokens: inputTokens,
        p_output_tokens: outputTokens,
        p_unique_users: 0,
        p_error_count: 0,
        p_avg_response_time_ms: body.responseTimeMs || 0,
      });

      if (usageError) {
        console.error("[webhook/message] upsert_bot_usage_daily error:", usageError.message);
      }
    } catch (err) {
      console.error("[webhook/message] upsert_bot_usage_daily RPC may not exist:", err);
    }

    // ── 3. Increment bot aggregate counters (direct SQL) ────
    // Uses raw SQL to atomically increment counters on the bots table.
    // This avoids race conditions and doesn't need a separate RPC function.
    try {
      const { error: incrError } = await supabase.rpc("increment_bot_counters", {
        p_bot_id: body.botId,
        p_messages: 1,
        p_input_tokens: inputTokens,
        p_output_tokens: outputTokens,
      });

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
              total_input_tokens: (currentBot.total_input_tokens || 0) + inputTokens,
              total_output_tokens: (currentBot.total_output_tokens || 0) + outputTokens,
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
      { status: 500 }
    );
  }
}
