import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";

/**
 * GET /api/bots/[botId]/conversations
 * List conversations (grouped by chat_id). Requires auth + ownership.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ botId: string }> }
) {
  const { botId } = await params;
  const supabase = createAdminClient();

  const authHeader = request.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const token = authHeader.split(" ")[1];
  const { data: { user } } = await supabase.auth.getUser(token);
  if (!user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  const { data: bot } = await supabase
    .from("bots")
    .select("id")
    .eq("id", botId)
    .eq("user_id", user.id)
    .single();

  if (!bot) {
    return NextResponse.json({ success: false, error: "Bot not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const chatId = searchParams.get("chatId") ?? null;
  const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 100);

  if (chatId) {
    const { data, error } = await supabase
      .from("bot_conversations")
      .select("id, chat_id, role, content, created_at")
      .eq("bot_id", botId)
      .eq("chat_id", chatId)
      .order("created_at", { ascending: true })
      .limit(limit);

    if (error) {
      console.error("[bots/conversations] GET error:", error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: data ?? [], chatId });
  }

  const { data: chatIds, error } = await supabase
    .from("bot_conversations")
    .select("chat_id")
    .eq("bot_id", botId);

  if (error) {
    console.error("[bots/conversations] GET error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  const uniqueChats = [...new Set((chatIds ?? []).map((r) => r.chat_id))];
  const conversations = uniqueChats.slice(0, limit).map((cid) => ({ chat_id: cid }));

  return NextResponse.json({ success: true, data: conversations });
}
