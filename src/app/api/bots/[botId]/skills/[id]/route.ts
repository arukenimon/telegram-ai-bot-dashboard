import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";

/**
 * PATCH /api/bots/[botId]/skills/[id]
 * Update a skill. Requires auth + ownership.
 */
export async function PATCH(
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

  const body = await request.json();
  const updates: Record<string, unknown> = {};

  if (typeof body.skill_name === "string" && body.skill_name.trim()) updates.skill_name = body.skill_name.trim();
  if (typeof body.description === "string") updates.description = body.description.trim();
  if (Array.isArray(body.trigger_patterns)) updates.trigger_patterns = body.trigger_patterns.filter((t: unknown) => typeof t === "string");
  if (typeof body.instructions === "string") updates.instructions = body.instructions.trim();
  if (typeof body.enabled === "boolean") updates.enabled = body.enabled;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ success: false, error: "No valid fields to update" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("bot_skills")
    .update(updates)
    .eq("id", id)
    .eq("bot_id", botId)
    .select()
    .single();

  if (error) {
    console.error("[bots/skills] PATCH error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, data });
}

/**
 * DELETE /api/bots/[botId]/skills/[id]
 * Delete a skill. Requires auth + ownership.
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
    .from("bot_skills")
    .delete()
    .eq("id", id)
    .eq("bot_id", botId);

  if (error) {
    console.error("[bots/skills] DELETE error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
