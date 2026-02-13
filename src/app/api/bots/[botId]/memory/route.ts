import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";

/**
 * GET /api/bots/[botId]/memory
 * List bot memories. Requires auth + ownership.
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
  const limit = Math.min(parseInt(searchParams.get("limit") || "50", 10), 200);

  let query = supabase
    .from("bot_memory")
    .select("id, chat_id, memory_type, content, importance, created_at")
    .eq("bot_id", botId)
    .order("importance", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(limit);

  if (chatId) {
    query = query.or(`chat_id.eq.${chatId},chat_id.is.null`);
  }

  const { data, error } = await query;

  if (error) {
    console.error("[bots/memory] GET error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, data: data ?? [] });
}

/**
 * DELETE /api/bots/[botId]/memory?all=true
 * Clear all memories for the bot. Requires auth + ownership.
 */
export async function DELETE(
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
  if (searchParams.get("all") !== "true") {
    return NextResponse.json(
      { success: false, error: "Add ?all=true to confirm clearing all memories" },
      { status: 400 }
    );
  }

  const { error } = await supabase
    .from("bot_memory")
    .delete()
    .eq("bot_id", botId);

  if (error) {
    console.error("[bots/memory] DELETE all error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
