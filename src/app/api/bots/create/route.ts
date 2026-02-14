import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { startBot } from "@/lib/bot-host";
import { isValidTelegramToken, sanitizePersonality } from "@/utils";
import { PLAN_LIMITS } from "@/types";
import type { AllowedUserId, ApiResponse, Plan } from "@/types";
import {
  isValidModel,
  DEFAULT_MODEL,
  IMAGE_MODEL,
} from "@/lib/ai-models";
import { randomBytes } from "crypto";

/**
 * POST /api/bots/create
 *
 * Creates a new bot record in Supabase, then tells the Bot Manager
 * on the GCP VM to start it as a PM2 process.
 */
export async function POST(
  request: NextRequest
): Promise<NextResponse<ApiResponse>> {
  try {
    const supabase = createAdminClient();

    // ─── Authenticate ─────────────────────────────────
    const authHeader = request.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const token = authHeader.split(" ")[1];
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    // ─── Parse & Validate Input ───────────────────────
    const body = await request.json();
    const { name, telegramToken, personality, temperature, accessMode, model, maxTokens, allowedUserIds } = body as {
      name?: string;
      telegramToken?: string;
      personality?: string;
      temperature?: number;
      accessMode?: "public" | "private";
      model?: string;
      maxTokens?: number;
      allowedUserIds?: AllowedUserId[];
    };

    if (!name || !telegramToken) {
      return NextResponse.json(
        { success: false, error: "Bot name and Telegram token are required" },
        { status: 400 }
      );
    }

    if (name.trim().length > 50) {
      return NextResponse.json(
        { success: false, error: "Bot name too long (max 50 characters)" },
        { status: 400 }
      );
    }

    if (!isValidTelegramToken(telegramToken.trim())) {
      return NextResponse.json(
        { success: false, error: "Invalid Telegram token format" },
        { status: 400 }
      );
    }

    const sanitizedPersonality = sanitizePersonality(
      personality || "You are a helpful AI assistant. Be concise and friendly."
    );

    const resolvedModel = model?.trim() || DEFAULT_MODEL;
    if (!isValidModel(resolvedModel)) {
      return NextResponse.json(
        {
          success: false,
          error: `Invalid AI model: ${resolvedModel}. Use a valid provider/model (e.g. google/gemini-2.5-flash).`,
        },
        { status: 400 }
      );
    }
    if (resolvedModel === IMAGE_MODEL) {
      return NextResponse.json(
        {
          success: false,
          error: "Image model cannot be selected for text. It is used automatically for image requests.",
        },
        { status: 400 }
      );
    }

    // ─── Ensure Profile Exists ─────────────────────────
    // The trigger should create a profile on signup, but we
    // defensively upsert here in case it didn't fire.
    let { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("plan")
      .eq("id", user.id)
      .single();

    if (profileError || !profile) {
      console.log("Profile not found for user, creating one:", user.id);
      const { data: newProfile, error: upsertError } = await supabase
        .from("profiles")
        .upsert({
          id: user.id,
          email: user.email ?? "",
        })
        .select("plan")
        .single();

      if (upsertError) {
        console.error("Failed to create profile:", upsertError);
        return NextResponse.json(
          { success: false, error: "Failed to set up user profile. Please try again." },
          { status: 500 }
        );
      }

      profile = newProfile; // Continue with the newly created profile
    }

    const plan: Plan = (profile?.plan as Plan)


    const maxBots = PLAN_LIMITS[plan]; //profile?.max_bots ?? 

    const { count } = await supabase
      .from("bots")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .not("status", "eq", "deleted");

    if ((count ?? 0) >= maxBots) {
      return NextResponse.json(
        {
          success: false,
          error: `Bot limit reached (${maxBots}). Upgrade your plan to add more.`,
        },
        { status: 403 }
      );
    }

    // ─── Insert Bot Record ────────────────────────────
    const normalizedAccessMode =
      accessMode === "public" || accessMode === "private"
        ? accessMode
        : "private";
    const safeAllowedUserIds = Array.isArray(allowedUserIds)
      ? allowedUserIds.map((entry) => ({
        provider:
          entry.provider === "telegram" ? "telegram" : "unknown",
        id: String(entry.id),
        label: entry.label,
      }))
      : [];
    const parsedTemp = typeof temperature === "number" ? temperature : 0.7;
    const safeTemperature = Math.min(Math.max(parsedTemp, 0), 2);
    const parsedMaxTokens = typeof maxTokens === "number" ? maxTokens : 8192;
    const safeMaxTokens = Math.min(Math.max(parsedMaxTokens, 256), 65536);

    const botConfig = {
      systemPrompt: sanitizedPersonality,
      temperature: safeTemperature,
      maxTokens: safeMaxTokens,
      accessMode: normalizedAccessMode,
      allowedUserIds: safeAllowedUserIds,
      model: resolvedModel,
      imageModel: IMAGE_MODEL,
    };

    const { data: bot, error: insertError } = await supabase
      .from("bots")
      .insert({
        user_id: user.id,
        name: name.trim(),
        telegram_token: telegramToken.trim(),
        bot_config: botConfig,
        ai_model: resolvedModel,
        status: "stopped",
      })
      .select()
      .single();

    if (insertError || !bot) {
      console.error("Bot insert error:", JSON.stringify(insertError, null, 2));
      return NextResponse.json(
        {
          success: false,
          error: insertError?.message
            ? `Failed to create bot: ${insertError.message}`
            : "Failed to create bot",
        },
        { status: 500 }
      );
    }

    // Ensure bot api_key exists for webhook auth
    let botApiKey = bot.api_key;
    if (!botApiKey) {
      const newKey = randomBytes(32).toString("hex");
      await supabase
        .from("bots")
        .update({ api_key: newKey, updated_at: new Date().toISOString() })
        .eq("id", bot.id);
      botApiKey = newKey;
    }

    // ─── Try to Start Bot on GCP VM ────────────────────
    let botStatus: "running" | "stopped" = "stopped";

    try {
      await startBot({
        botId: bot.id,
        botName: name.trim(),
        telegramToken: telegramToken.trim(),
        botConfig,
        botApiKey: botApiKey,
      });

      // Update status to running
      await supabase
        .from("bots")
        .update({
          status: "running",
          updated_at: new Date().toISOString(),
        })
        .eq("id", bot.id);

      botStatus = "running";

      // Log the event
      await supabase.from("bot_logs").insert({
        bot_id: bot.id,
        event_type: "started",
        message: `Bot "${name}" created and started successfully`,
      });
    } catch (hostError: unknown) {
      // Bot created in DB but failed to start on VM — that's okay,
      // user can start it later from the dashboard once the host is ready.
      const errorMessage =
        hostError instanceof Error ? hostError.message : "Unknown host error";

      console.warn("Bot host start failed (bot saved to DB):", errorMessage);

      await supabase.from("bot_logs").insert({
        bot_id: bot.id,
        event_type: "error",
        message: `Bot created but failed to start: ${errorMessage}`,
      });
    }

    return NextResponse.json({
      success: true,
      data: {
        id: bot.id,
        name: bot.name,
        status: botStatus,
      },
    });
  } catch (error: unknown) {
    console.error("Create bot error:", error);
    return NextResponse.json(
      { success: false, error: "Internal server error" },
      { status: 500 }
    );
  }
}
