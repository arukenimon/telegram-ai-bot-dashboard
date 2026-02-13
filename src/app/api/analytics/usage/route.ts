import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";
import type { UsageTrend } from "@/types";

/**
 * GET /api/analytics/usage?days=30&botId=optional
 * Returns daily usage trends for the authenticated user's bots.
 *
 * Data sources (in order of preference):
 *   1. bot_usage_daily — pre-aggregated (best)
 *   2. chat_messages — per-message data
 *   3. bot_logs + usage — fallback from existing tables
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const days = Math.min(parseInt(searchParams.get("days") || "30", 10), 90);
  const botId = searchParams.get("botId");

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const startDate = new Date(); // today
    startDate.setDate(startDate.getDate() - days);
    const startDateStr = startDate.toISOString();

    // Get user's bot IDs
    const { data: bots } = await supabase
      .from("bots")
      .select("id")
      .eq("user_id", user.id)
      .not("status", "eq", "deleted");

    const botIds = (bots || []).map((b) => b.id);

    if (botIds.length === 0) {
      return NextResponse.json({ success: true, data: [] });
    }

    const targetBotIds = botId && botIds.includes(botId) ? [botId] : botIds;

    // Initialize all dates in range with zeros
    const dateMap = new Map<string, UsageTrend>();
    for (let d = new Date(startDate); d <= new Date(); d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split("T")[0];
      dateMap.set(dateStr, {
        date: dateStr,
        messages: 0,
        inputTokens: 0,
        outputTokens: 0,
        uniqueUsers: 0,
      });
    }

    let dataFound = false;

    // ── 1. bot_usage_daily (pre-aggregated from webhook) ───
    try {
      const startDateOnly = startDate.toISOString().split("T")[0];
      const { data: usageData, error: usageError } = await supabase
        .from("bot_usage_daily")
        .select("date, total_messages, total_input_tokens, total_output_tokens, unique_users")
        .gte("date", startDateOnly)
        .in("bot_id", targetBotIds)
        .order("date", { ascending: true });

      if (usageError) throw usageError;

      if (usageData && usageData.length > 0) {
        dataFound = true;
        for (const row of usageData) {
          const existing = dateMap.get(row.date);
          if (existing) {
            existing.messages += row.total_messages || 0;
            existing.inputTokens += row.total_input_tokens || 0;
            existing.outputTokens += row.total_output_tokens || 0;
            existing.uniqueUsers += row.unique_users || 0;
          }
        }
      }
    } catch {
      // bot_usage_daily empty or issue — try next
    }

    // ── 2. chat_messages (merge/add — may have newer data if webhook RPC failed) ─
    // Always check chat_messages and take MAX to avoid missing today when bot_usage_daily
    // has old data but chat_messages has today's inserts (e.g. RPC failed for today)
    try {
      const { data: msgData, error: msgError } = await supabase
        .from("chat_messages")
        .select("created_at, input_tokens, output_tokens, telegram_user_id")
        .gte("created_at", startDateStr)
        .in("bot_id", targetBotIds)
        .order("created_at", { ascending: true });

      if (msgError) throw msgError;

      if (msgData && msgData.length > 0) {
        dataFound = true;
        const usersByDay = new Map<string, Set<string>>();
        const chatByDay = new Map<
          string,
          { messages: number; inputTokens: number; outputTokens: number }
        >();
        for (const row of msgData) {
          const dateStr = new Date(row.created_at).toISOString().split("T")[0];
          if (!chatByDay.has(dateStr)) {
            chatByDay.set(dateStr, { messages: 0, inputTokens: 0, outputTokens: 0 });
          }
          const day = chatByDay.get(dateStr)!;
          day.messages += 1;
          day.inputTokens += row.input_tokens || 0;
          day.outputTokens += row.output_tokens || 0;
          if (row.telegram_user_id) {
            if (!usersByDay.has(dateStr)) usersByDay.set(dateStr, new Set());
            usersByDay.get(dateStr)!.add(row.telegram_user_id);
          }
        }
        // Merge: use chat_messages when it has MORE than bot_usage_daily (catches missed RPC updates)
        for (const [dateStr, day] of chatByDay) {
          const existing = dateMap.get(dateStr);
          if (existing) {
            existing.messages = Math.max(existing.messages, day.messages);
            existing.inputTokens = Math.max(existing.inputTokens, day.inputTokens);
            existing.outputTokens = Math.max(existing.outputTokens, day.outputTokens);
            const users = usersByDay.get(dateStr);
            if (users && users.size > existing.uniqueUsers) {
              existing.uniqueUsers = users.size;
            }
          }
        }
      }
    } catch {
      // chat_messages empty or issue
    }

    // ── 3. bot_logs (fallback when both above empty) ────────
    if (!dataFound) {
      // Message counts from bot_logs (entries with "Handled message")
      try {
        const { data: logData } = await supabase
          .from("bot_logs")
          .select("created_at, message")
          .gte("created_at", startDateStr)
          .in("bot_id", targetBotIds)
          .ilike("message", "%Handled message%")
          .order("created_at", { ascending: true });

        if (logData && logData.length > 0) {
          dataFound = true;
          const usersByDay = new Map<string, Set<string>>();

          for (const row of logData) {
            const dateStr = new Date(row.created_at).toISOString().split("T")[0];
            const existing = dateMap.get(dateStr);
            if (existing) {
              existing.messages += 1;
            }
            // Extract username from "Handled message from X"
            const match = row.message?.match(/Handled message from (.+)/i);
            if (match?.[1]) {
              if (!usersByDay.has(dateStr)) usersByDay.set(dateStr, new Set());
              usersByDay.get(dateStr)!.add(match[1].trim());
            }
          }

          for (const [dateStr, users] of usersByDay) {
            const existing = dateMap.get(dateStr);
            if (existing) existing.uniqueUsers = users.size;
          }
        }
      } catch {
        // bot_logs issue
      }

      // Token data from usage table
      try {
        const { data: usageRows } = await supabase
          .from("usage")
          .select("token_used, created_at")
          .eq("user_id", user.id)
          .gte("created_at", startDateStr)
          .order("created_at", { ascending: true });

        if (usageRows && usageRows.length > 0) {
          for (const row of usageRows) {
            const dateStr = new Date(row.created_at).toISOString().split("T")[0];
            const existing = dateMap.get(dateStr);
            if (existing && row.token_used) {
              // Split roughly 40/60 input/output
              existing.inputTokens += Math.round(row.token_used * 0.4);
              existing.outputTokens += Math.round(row.token_used * 0.6);
            }
          }
        }
      } catch {
        // usage table issue — ignore
      }
    }

    const trends = Array.from(dateMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    return NextResponse.json({ success: true, data: trends });
  } catch (err) {
    console.error("[analytics/usage] Error:", err);
    return NextResponse.json({ error: "Failed to fetch usage data" }, { status: 500 });
  }
}
