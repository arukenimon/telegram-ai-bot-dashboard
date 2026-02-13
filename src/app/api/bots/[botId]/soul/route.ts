import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";

/**
 * PATCH /api/bots/[botId]/soul
 * Update soul/personality config. Requires auth + ownership.
 */
export async function PATCH(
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

  const body = await request.json();
  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  if (typeof body.personality === "string") updates.personality = body.personality;
  if (body.communication_style && typeof body.communication_style === "object") {
    updates.communication_style = body.communication_style;
  }
  if (typeof body.response_rules === "string") updates.response_rules = body.response_rules;
  if (Array.isArray(body.knowledge_domains)) updates.knowledge_domains = body.knowledge_domains;
  if (typeof body.boundaries === "string") updates.boundaries = body.boundaries;
  if (typeof body.custom_instructions === "string") updates.custom_instructions = body.custom_instructions;

  const { data: existing } = await supabase
    .from("bot_soul")
    .select("id")
    .eq("bot_id", botId)
    .maybeSingle();

  let result;

  if (existing) {
    const { data, error } = await supabase
      .from("bot_soul")
      .update(updates)
      .eq("bot_id", botId)
      .select()
      .single();

    if (error) {
      console.error("[bots/soul] PATCH error:", error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
    result = data;
  } else {
    const { data, error } = await supabase
      .from("bot_soul")
      .insert({
        bot_id: botId,
        ...updates,
      })
      .select()
      .single();

    if (error) {
      console.error("[bots/soul] PATCH insert error:", error);
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
    result = data;
  }

  return NextResponse.json({ success: true, data: result });
}
