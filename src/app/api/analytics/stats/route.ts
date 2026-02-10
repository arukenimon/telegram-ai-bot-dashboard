import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import type { DashboardStats } from "@/types";

/**
 * GET /api/analytics/stats
 * Returns aggregated dashboard statistics for the authenticated user.
 *
 * Data sources (actual Supabase tables):
 *   - bots: bot count, status
 *   - bot_logs: event_type + message — count message events, extract unique users,
 *               check metadata JSONB for token usage
 *   - usage: token_used per user — sum for token totals
 *   - chat_messages: if populated, used for detailed analytics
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
    // ── 1. Bot basics ─────────────────────────────────────────
    const { data: bots } = await supabase
      .from("bots")
      .select("id, status")
      .eq("user_id", user.id)
      .not("status", "eq", "deleted");

    const botList = bots || [];
    const botIds = botList.map((b) => b.id);

    const totalBots = botList.length;
    const runningBots = botList.filter((b) => b.status === "running").length;

    let totalMessages = 0;
    let totalInputTokens = 0;
    let totalOutputTokens = 0;
    let uniqueUsers = 0;
    let messagesLast24h = 0;
    let tokensLast24h = 0;
    let avgResponseTime = 0;
    let hasTokenData = false;

    if (botIds.length === 0) {
      return NextResponse.json({
        success: true,
        data: {
          totalBots: 0,
          runningBots: 0,
          totalMessages: 0,
          totalTokens: 0,
          totalInputTokens: 0,
          totalOutputTokens: 0,
          uniqueUsers: 0,
          avgResponseTime: 0,
          messagesLast24h: 0,
          tokensLast24h: 0,
          hasTokenData: false,
        } satisfies DashboardStats,
      });
    }

    // ── 2. Messages + unique users + token metadata from bot_logs ─
    const { data: allMsgLogs } = await supabase
      .from("bot_logs")
      .select("message, metadata, created_at")
      .in("bot_id", botIds)
      .ilike("message", "%Handled message%");

    const yesterday = new Date(Date.now() - 86_400_000).toISOString();
    const userNames = new Set<string>();

    if (allMsgLogs && allMsgLogs.length > 0) {
      totalMessages = allMsgLogs.length;
      messagesLast24h = allMsgLogs.filter(
        (l) => l.created_at && l.created_at >= yesterday
      ).length;

      for (const log of allMsgLogs) {
        // Extract unique users
        const match = log.message?.match(/Handled message from (.+)/i);
        if (match?.[1]) userNames.add(match[1].trim());

        // Check metadata for token info
        if (log.metadata && typeof log.metadata === "object") {
          const meta = log.metadata as Record<string, unknown>;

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
            totalInputTokens += inputTk;
            totalOutputTokens += outputTk;
            hasTokenData = true;
          } else if (combinedTk > 0) {
            totalInputTokens += Math.round(combinedTk * 0.4);
            totalOutputTokens += Math.round(combinedTk * 0.6);
            hasTokenData = true;
          }

          // Nested usage object (common in OpenAI-style responses)
          if (meta.usage && typeof meta.usage === "object") {
            const usage = meta.usage as Record<string, unknown>;
            const uIn =
              (usage.prompt_tokens as number) ||
              (usage.input_tokens as number) ||
              0;
            const uOut =
              (usage.completion_tokens as number) ||
              (usage.output_tokens as number) ||
              0;
            if (uIn > 0 || uOut > 0) {
              totalInputTokens += uIn;
              totalOutputTokens += uOut;
              hasTokenData = true;
            }
          }

          // Check for response time in metadata
          const respTime =
            (meta.response_time_ms as number) ||
            (meta.responseTime as number) ||
            (meta.latency as number) ||
            0;
          if (respTime > 0) {
            // Accumulate for averaging later
            avgResponseTime += respTime;
          }
        }
      }

      uniqueUsers = userNames.size;

      // Average response time (if any were found in metadata)
      if (avgResponseTime > 0) {
        // avgResponseTime currently holds the SUM — divide by count of logs
        // (only those with response time, but we used += so it's cumulative)
        const logsWithRespTime = allMsgLogs.filter((l) => {
          const meta = l.metadata as Record<string, unknown> | null;
          if (!meta) return false;
          return (
            (meta.response_time_ms as number) > 0 ||
            (meta.responseTime as number) > 0 ||
            (meta.latency as number) > 0
          );
        }).length;
        if (logsWithRespTime > 0) {
          avgResponseTime = Math.round(avgResponseTime / logsWithRespTime);
        }
      }
    }

    // ── 3. Token usage from `usage` table (fallback) ──────────
    if (!hasTokenData) {
      try {
        const { data: usageRows } = await supabase
          .from("usage")
          .select("token_used, created_at")
          .eq("user_id", user.id);

        if (usageRows && usageRows.length > 0) {
          const totalTokensFromUsage = usageRows.reduce(
            (s, r) => s + (r.token_used || 0),
            0
          );

          if (totalTokensFromUsage > 0) {
            totalInputTokens = Math.round(totalTokensFromUsage * 0.4);
            totalOutputTokens = totalTokensFromUsage - totalInputTokens;
            hasTokenData = true;

            // Last 24h tokens from usage
            tokensLast24h = usageRows
              .filter((r) => r.created_at && r.created_at >= yesterday)
              .reduce((s, r) => s + (r.token_used || 0), 0);
          }
        }
      } catch {
        // usage table might not exist — ignore
      }
    }

    // ── 4. chat_messages (highest fidelity, if populated) ─────
    try {
      const { count: chatMsgCount } = await supabase
        .from("chat_messages")
        .select("*", { count: "exact", head: true })
        .in("bot_id", botIds);

      if (chatMsgCount && chatMsgCount > 0) {
        totalMessages = Math.max(totalMessages, chatMsgCount);

        const { data: tokenSums } = await supabase
          .from("chat_messages")
          .select("input_tokens, output_tokens")
          .in("bot_id", botIds);

        if (tokenSums) {
          const chatInput = tokenSums.reduce(
            (s, r) => s + (r.input_tokens || 0),
            0
          );
          const chatOutput = tokenSums.reduce(
            (s, r) => s + (r.output_tokens || 0),
            0
          );
          if (chatInput + chatOutput > 0) {
            totalInputTokens = chatInput;
            totalOutputTokens = chatOutput;
            hasTokenData = true;
          }
        }

        const { data: chatUsers } = await supabase
          .from("chat_messages")
          .select("telegram_user_id")
          .in("bot_id", botIds)
          .not("telegram_user_id", "is", null);

        if (chatUsers) {
          const chatUniqueUsers = new Set(
            chatUsers.map((u) => u.telegram_user_id)
          ).size;
          uniqueUsers = Math.max(uniqueUsers, chatUniqueUsers);
        }

        // Avg response time from chat_messages
        const { data: responseTimes } = await supabase
          .from("chat_messages")
          .select("response_time_ms")
          .in("bot_id", botIds)
          .eq("direction", "outbound")
          .not("response_time_ms", "is", null)
          .order("created_at", { ascending: false })
          .limit(100);

        if (responseTimes && responseTimes.length > 0) {
          const validTimes = responseTimes
            .map((r) => r.response_time_ms)
            .filter((t): t is number => t !== null && t > 0);
          if (validTimes.length > 0) {
            avgResponseTime = Math.round(
              validTimes.reduce((a, b) => a + b, 0) / validTimes.length
            );
          }
        }
      }
    } catch {
      // chat_messages might be empty or not exist
    }

    const stats: DashboardStats = {
      totalBots,
      runningBots,
      totalMessages,
      totalTokens: totalInputTokens + totalOutputTokens,
      totalInputTokens,
      totalOutputTokens,
      uniqueUsers,
      avgResponseTime,
      messagesLast24h,
      tokensLast24h,
      hasTokenData,
    };

    return NextResponse.json({ success: true, data: stats });
  } catch (err) {
    console.error("[analytics/stats] Error:", err);
    return NextResponse.json(
      { error: "Failed to fetch stats" },
      { status: 500 }
    );
  }
}
