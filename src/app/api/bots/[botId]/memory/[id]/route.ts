import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";

/**
 * DELETE /api/bots/[botId]/memory/[id]
 * Delete a specific memory. Requires auth + ownership.
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ botId: string; id: string }> }
) {
  const { botId, id } = await params;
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

  const { error } = await supabase
    .from("bot_memory")
    .delete()
    .eq("id", id)
    .eq("bot_id", botId);

  if (error) {
    console.error("[bots/memory] DELETE error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
