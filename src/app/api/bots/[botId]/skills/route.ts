import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";

/**
 * GET /api/bots/[botId]/skills
 * List bot skills. Requires auth + ownership.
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

  const { data, error } = await supabase
    .from("bot_skills")
    .select("id, skill_name, description, trigger_patterns, instructions, enabled, created_at")
    .eq("bot_id", botId)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[bots/skills] GET error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, data: data ?? [] });
}

/**
 * POST /api/bots/[botId]/skills
 * Create a new skill. Requires auth + ownership.
 */
export async function POST(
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
  const { skill_name, description, trigger_patterns, instructions } = body as {
    skill_name?: string;
    description?: string;
    trigger_patterns?: string[];
    instructions?: string;
  };

  if (!skill_name?.trim() || !description?.trim() || !instructions?.trim()) {
    return NextResponse.json(
      { success: false, error: "skill_name, description, and instructions are required" },
      { status: 400 }
    );
  }

  const triggers = Array.isArray(trigger_patterns)
    ? trigger_patterns.filter((t) => typeof t === "string" && t.trim())
    : [];

  const { data, error } = await supabase
    .from("bot_skills")
    .insert({
      bot_id: botId,
      skill_name: skill_name.trim(),
      description: description.trim(),
      trigger_patterns: triggers,
      instructions: instructions.trim(),
      enabled: true,
    })
    .select()
    .single();

  if (error) {
    console.error("[bots/skills] POST error:", error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, data });
}
