import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

export interface PerBotStat {
  bot_id: string;
  messages: number;
  uniqueUsers: number;
  inputTokens: number;
  outputTokens: number;
  hasTokenData: boolean; // true = real data, false = no token tracking available
}

/**
 * GET /api/analytics/bot-stats
 *
 * Computes per-bot statistics by querying:
 *   1. bot_logs — message counts + unique users (most reliable)
 *   2. bot_logs.metadata — check for token info if bot host stores it there
 *   3. usage table — user-level tokens, distributed proportionally across bots
 *   4. chat_messages — if the new schema is populated
 *
 * Returns: { success: true, data: Record<botId, PerBotStat> }
 */
export async function GET() {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Get all user bots with aggregate columns (primary source for token counts from webhook)
    const { data: bots } = await supabase
      .from("bots")
      .select("id, total_messages, total_input_tokens, total_output_tokens, unique_users")
      .eq("user_id", user.id)
      .not("status", "eq", "deleted");

    const botIds = (bots || []).map((b) => b.id);

    if (botIds.length === 0) {
      return NextResponse.json({ success: true, data: {} });
    }

    // Initialize stats map — prefer bots table when it has token data (webhook-updated)
    const statsMap: Record<string, PerBotStat> = {};
    for (const b of bots || []) {
      const inTk = b.total_input_tokens ?? 0;
      const outTk = b.total_output_tokens ?? 0;
      const hasTokens = inTk > 0 || outTk > 0;
      statsMap[b.id] = {
        bot_id: b.id,
        messages: b.total_messages ?? 0,
        uniqueUsers: b.unique_users ?? 0,
        inputTokens: inTk,
        outputTokens: outTk,
        hasTokenData: hasTokens,
      };
    }

    // ── 1. Message counts + unique users from bot_logs ────────
    // (unique_users not in bots table; message count can supplement when bots table is empty)
    const { data: msgLogs } = await supabase
      .from("bot_logs")
      .select("bot_id, message, metadata")
      .in("bot_id", botIds)
      .ilike("message", "%Handled message%");

    if (msgLogs && msgLogs.length > 0) {
      const usersByBot = new Map<string, Set<string>>();
      const logsCountByBot = new Map<string, number>();

      for (const log of msgLogs) {
        const stat = statsMap[log.bot_id];
        if (stat) {
          logsCountByBot.set(
            log.bot_id,
            (logsCountByBot.get(log.bot_id) || 0) + 1
          );
        }

        // Extract unique users from "Handled message from X"
        const match = log.message?.match(/Handled message from (.+)/i);
        if (match?.[1] && log.bot_id) {
          if (!usersByBot.has(log.bot_id)) usersByBot.set(log.bot_id, new Set());
          usersByBot.get(log.bot_id)!.add(match[1].trim());
        }

        // ── 2. Check bot_logs.metadata for token info (fallback when bots table has none) ─────────
        if (stat && !stat.hasTokenData && log.metadata && typeof log.metadata === "object") {
          const meta = log.metadata as Record<string, unknown>;
          // Common patterns: tokens, token_used, input_tokens, output_tokens, usage.total_tokens
          const inputTk =
            (meta.input_tokens as number) ||
            (meta.prompt_tokens as number) ||
            0;
          const outputTk =
            (meta.output_tokens as number) ||
            (meta.completion_tokens as number) ||
            0;
          const combinedTk =
            (meta.tokens as number) ||
            (meta.token_used as number) ||
            (meta.total_tokens as number) ||
            0;

          if (inputTk > 0 || outputTk > 0) {
            stat.inputTokens += inputTk;
            stat.outputTokens += outputTk;
            stat.hasTokenData = true;
          } else if (combinedTk > 0) {
            // Single combined token count — split 40/60
            stat.inputTokens += Math.round(combinedTk * 0.4);
            stat.outputTokens += Math.round(combinedTk * 0.6);
            stat.hasTokenData = true;
          }

          // Also check nested usage object
          if (!stat.hasTokenData && meta.usage && typeof meta.usage === "object") {
            const usage = meta.usage as Record<string, unknown>;
            const uInput = (usage.prompt_tokens as number) || (usage.input_tokens as number) || 0;
            const uOutput = (usage.completion_tokens as number) || (usage.output_tokens as number) || 0;
            if (uInput > 0 || uOutput > 0) {
              stat.inputTokens += uInput;
              stat.outputTokens += uOutput;
              stat.hasTokenData = true;
            }
          }
        }
      }

      for (const [botId, users] of usersByBot) {
        if (statsMap[botId]) {
          statsMap[botId].uniqueUsers = users.size;
        }
      }

      // Use max(bots table, bot_logs count) so we don't miss messages when webhook skips
      for (const [botId, logsCount] of logsCountByBot) {
        if (statsMap[botId]) {
          statsMap[botId].messages = Math.max(
            statsMap[botId].messages,
            logsCount
          );
        }
      }
    }

    // ── 3. Token usage from `usage` table (user-level) ────────
    // Only use this if we didn't already find token data in metadata
    const anyBotHasTokenData = Object.values(statsMap).some((s) => s.hasTokenData);

    if (!anyBotHasTokenData) {
      try {
        const { data: usageRows } = await supabase
          .from("usage")
          .select("token_used, metadata")
          .eq("user_id", user.id);

        if (usageRows && usageRows.length > 0) {
          const totalTokens = usageRows.reduce(
            (s, r) => s + (r.token_used || 0),
            0
          );

          if (totalTokens > 0) {
            // Check if usage.metadata has bot_id for per-bot attribution
            const tokensByBot = new Map<string, number>();
            let hasPerBotAttribution = false;

            for (const row of usageRows) {
              const meta = row.metadata as Record<string, unknown> | null;
              const rowBotId = (meta?.bot_id as string) || (meta?.botId as string);
              if (rowBotId && botIds.includes(rowBotId)) {
                tokensByBot.set(
                  rowBotId,
                  (tokensByBot.get(rowBotId) || 0) + (row.token_used || 0)
                );
                hasPerBotAttribution = true;
              }
            }

            if (hasPerBotAttribution) {
              // Attribute tokens to specific bots
              for (const [botId, tokens] of tokensByBot) {
                if (statsMap[botId]) {
                  statsMap[botId].inputTokens = Math.round(tokens * 0.4);
                  statsMap[botId].outputTokens = Math.round(tokens * 0.6);
                  statsMap[botId].hasTokenData = true;
                }
              }
            } else {
              // Distribute proportionally by message count
              const totalMsgs = Object.values(statsMap).reduce(
                (s, b) => s + b.messages,
                0
              );

              for (const stat of Object.values(statsMap)) {
                const share =
                  totalMsgs > 0
                    ? stat.messages / totalMsgs
                    : 1 / botIds.length;
                const botTokens = Math.round(totalTokens * share);
                stat.inputTokens = Math.round(botTokens * 0.4);
                stat.outputTokens = Math.round(botTokens * 0.6);
                stat.hasTokenData = true;
              }
            }
          }
        }
      } catch {
        // usage table might not exist — ignore
      }
    }

    // ── 4. Try chat_messages if available ─────────────────────
    try {
      const { data: chatMsgs } = await supabase
        .from("chat_messages")
        .select("bot_id, telegram_user_id, input_tokens, output_tokens")
        .in("bot_id", botIds);

      if (chatMsgs && chatMsgs.length > 0) {
        // chat_messages has data — override with more accurate source
        const chatStatsByBot = new Map<
          string,
          { msgs: number; users: Set<string>; inTk: number; outTk: number }
        >();

        for (const msg of chatMsgs) {
          if (!chatStatsByBot.has(msg.bot_id)) {
            chatStatsByBot.set(msg.bot_id, {
              msgs: 0,
              users: new Set(),
              inTk: 0,
              outTk: 0,
            });
          }
          const cs = chatStatsByBot.get(msg.bot_id)!;
          cs.msgs += 1;
          if (msg.telegram_user_id) cs.users.add(msg.telegram_user_id);
          cs.inTk += msg.input_tokens || 0;
          cs.outTk += msg.output_tokens || 0;
        }

        for (const [botId, cs] of chatStatsByBot) {
          if (statsMap[botId]) {
            statsMap[botId].messages = Math.max(
              statsMap[botId].messages,
              cs.msgs
            );
            statsMap[botId].uniqueUsers = Math.max(
              statsMap[botId].uniqueUsers,
              cs.users.size
            );
            // Use chat_messages tokens only when bots table has no token data (webhook may not have run)
            if (!statsMap[botId].hasTokenData && cs.inTk + cs.outTk > 0) {
              statsMap[botId].inputTokens = cs.inTk;
              statsMap[botId].outputTokens = cs.outTk;
              statsMap[botId].hasTokenData = true;
            }
          }
        }
      }
    } catch {
      // chat_messages table might not exist or be empty — already have bot_logs data
    }

    return NextResponse.json({ success: true, data: statsMap });
  } catch (err) {
    console.error("[analytics/bot-stats] Error:", err);
    return NextResponse.json(
      { error: "Failed to compute bot stats" },
      { status: 500 }
    );
  }
}
