import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

/**
 * GET /api/analytics/activity?limit=20&botId=uuid&before=ISO8601
 * Returns recent activity feed (bot logs) for the user.
 * Optional botId: filter to a specific bot.
 * Optional before: ISO8601 timestamp — fetch logs older than this (for scroll-to-load).
 *
 * Matches the actual bot_logs schema:
 *   id (bigserial), bot_id, event_type, message, metadata, created_at
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 500);
  const botId = searchParams.get("botId")?.trim() || null;
  const before = searchParams.get("before")?.trim() || null;

  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    // Get user's bot IDs and names
    const { data: bots } = await supabase
      .from("bots")
      .select("id, name")
      .eq("user_id", user.id)
      .not("status", "eq", "deleted");

    const botList = bots || [];
    const botIds = botList.map((b) => b.id);
    const botNameMap = new Map(botList.map((b) => [b.id, b.name]));

    if (botIds.length === 0) {
      return NextResponse.json({ success: true, data: [], bots: botList });
    }

    // If botId specified, ensure it belongs to user
    const effectiveBotIds = botId && botIds.includes(botId) ? [botId] : botIds;

    // Fetch recent bot logs — using event_type (actual column name), include metadata for Bot Logs tab
    // before: cursor for loading older logs (scroll-to-fetch)
    let query = supabase
      .from("bot_logs")
      .select("id, bot_id, event_type, message, metadata, created_at")
      .in("bot_id", effectiveBotIds)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (before) {
      const beforeDate = new Date(before);
      if (!isNaN(beforeDate.getTime())) {
        query = query.lt("created_at", beforeDate.toISOString());
      }
    }

    const { data: logs, error } = await query;

    if (error) throw error;

    const activity = (logs || []).map((log) => ({
      id: String(log.id),
      bot_id: log.bot_id,
      bot_name: botNameMap.get(log.bot_id) || "Unknown Bot",
      event: log.event_type,
      message: log.message,
      metadata: log.metadata ?? {},
      created_at: log.created_at,
    }));

    return NextResponse.json({ success: true, data: activity, bots: botList });
  } catch (err) {
    console.error("[analytics/activity] Error:", err);
    return NextResponse.json(
      { error: "Failed to fetch activity" },
      { status: 500 },
    );
  }
}
