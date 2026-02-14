import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { startBot, stopBot, restartBot, deleteBot, statusBot } from "@/lib/bot-host";
import type { ApiResponse, BotAction } from "@/types";
import { DEFAULT_MODEL, IMAGE_MODEL } from "@/lib/ai-models";
import { randomBytes } from "crypto";

const VALID_ACTIONS: BotAction[] = ["start", "stop", "restart", "delete", "status"];

/**
 * POST /api/bots/[botId]/action
 *
 * Performs a lifecycle action (start, stop, restart, delete) on a bot.
 * Validates ownership, communicates with the Bot Manager, and updates Supabase.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ botId: string }> },
): Promise<NextResponse<ApiResponse>> {
  const { botId } = await params;
  const supabase = createAdminClient();

  // ─── Authenticate ─────────────────────────────────
  const authHeader = request.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  const token = authHeader.split(" ")[1];
  const {
    data: { user },
  } = await supabase.auth.getUser(token);

  if (!user) {
    return NextResponse.json(
      { success: false, error: "Unauthorized" },
      { status: 401 },
    );
  }

  // ─── Validate Ownership ─────────────────────────────
  const { data: bot } = await supabase
    .from("bots")
    .select("*")
    .eq("id", botId)
    .eq("user_id", user.id)
    .single();

  if (!bot) {
    return NextResponse.json(
      { success: false, error: "Bot not found" },
      { status: 404 },
    );
  }

  let botApiKey = bot.api_key;
  if (!botApiKey) {
    const newKey = randomBytes(32).toString("hex");
    await supabase
      .from("bots")
      .update({ api_key: newKey, updated_at: new Date().toISOString() })
      .eq("id", bot.id);
    botApiKey = newKey;
  }

  // ─── Parse & Validate Action ────────────────────────
  const body = await request.json();
  const { action } = body as { action?: string };

  if (!action || !VALID_ACTIONS.includes(action as BotAction)) {
    return NextResponse.json(
      {
        success: false,
        error: `Invalid action. Must be one of: ${VALID_ACTIONS.join(", ")}`,
      },
      { status: 400 },
    );
  }

  // ─── Execute Action ─────────────────────────────────
  try {
    switch (action as BotAction) {
      case "start":
        await startBot({
          botId: bot.id,
          botName: bot.name,
          telegramToken: bot.telegram_token,
          botApiKey: botApiKey,
          botConfig: {
            ...(bot.bot_config ?? {}),
            model: bot.ai_model ?? bot.bot_config?.model ?? DEFAULT_MODEL,
            imageModel: IMAGE_MODEL,
            systemPrompt: bot.bot_config?.systemPrompt ?? "You are a helpful AI assistant.",
            temperature: bot.bot_config?.temperature ?? 0.7,
            maxTokens: bot.bot_config?.maxTokens ?? 8192,
            accessMode: bot.bot_config?.accessMode ?? "private",
            allowedUserIds: bot.bot_config?.allowedUserIds ?? [],
          },
        });
        await supabase
          .from("bots")
          .update({
            status: "running",
            updated_at: new Date().toISOString(),
          })
          .eq("id", bot.id);
        break;

      case "stop":
        await stopBot(bot.id);
        await supabase
          .from("bots")
          .update({
            status: "stopped",
            updated_at: new Date().toISOString(),
          })
          .eq("id", bot.id);
        break;

      case "status":
        // Just return the current status from the database — no PM2 call needed
        const response = await statusBot(bot.id);
        console.log(`PM2 status response for bot ${bot.id}:`, response);
        break;
      case "restart":
        try {
          await restartBot(bot.id, {
            botName: bot.name,
            telegramToken: bot.telegram_token,
            botApiKey: botApiKey,
            botConfig: {
              ...(bot.bot_config ?? {}),
              model: bot.ai_model ?? bot.bot_config?.model ?? DEFAULT_MODEL,
              imageModel: IMAGE_MODEL,
              systemPrompt: bot.bot_config?.systemPrompt ?? "You are a helpful AI assistant.",
              temperature: bot.bot_config?.temperature ?? 0.7,
              maxTokens: bot.bot_config?.maxTokens ?? 8192,
              accessMode: bot.bot_config?.accessMode ?? "private",
              allowedUserIds: bot.bot_config?.allowedUserIds ?? [],
            },
          });
        } catch (restartError: unknown) {
          const msg =
            restartError instanceof Error ? restartError.message : "";
          // If PM2 can't find the process, fall back to a full start
          if (
            msg.includes("process or namespace not found") ||
            msg.includes("not found")
          ) {
            console.log(
              `Bot ${bot.id} not found in PM2 — falling back to start`,
            );
                await startBot({
                  botId: bot.id,
                  botName: bot.name,
                  telegramToken: bot.telegram_token,
                  botApiKey: botApiKey,
                  botConfig: {
                  ...(bot.bot_config ?? {}),
                  model: bot.ai_model ?? bot.bot_config?.model ?? DEFAULT_MODEL,
                  imageModel: IMAGE_MODEL,
                  systemPrompt: bot.bot_config?.systemPrompt ?? "You are a helpful AI assistant.",
                  temperature: bot.bot_config?.temperature ?? 0.7,
                  maxTokens: bot.bot_config?.maxTokens ?? 8192,
                  accessMode: bot.bot_config?.accessMode ?? "private",
                  allowedUserIds: bot.bot_config?.allowedUserIds ?? [],
                },
              });
          } else {
            throw restartError;
          }
        }
        await supabase
          .from("bots")
          .update({
            status: "running",
            updated_at: new Date().toISOString(),
          })
          .eq("id", bot.id);
        break;

      case "delete":
        // Try to delete from PM2, but don't fail if it's already gone
        try {
          await deleteBot(bot.id);
        } catch {
          // Bot may already be removed from PM2 — that's fine
        }
        await supabase
          .from("bots")
          .update({
            status: "deleted",
            updated_at: new Date().toISOString(),
          })
          .eq("id", bot.id);
        break;
    }

    // ─── Log the Event ────────────────────────────────
    await supabase.from("bot_logs").insert({
      bot_id: bot.id,
      event_type:
        action === "start"
          ? "started"
          : action === "delete"
            ? "stopped"
            : action === "restart"
              ? "restarted"
              : "stopped",
      message: `Bot ${action} action executed`,
    });

    return NextResponse.json({ success: true, data: { action } });
  } catch (error: unknown) {
    const errorMessage =
      error instanceof Error ? error.message : "Unknown error";

    console.error(`Bot action ${action} failed:`, errorMessage);

    // Update status to error if start/restart fails
    if (action === "start" || action === "restart") {
      await supabase
        .from("bots")
        .update({
          status: "error",
          updated_at: new Date().toISOString(),
        })
        .eq("id", bot.id);

      // Log failed action to bot_logs
      await supabase.from("bot_logs").insert({
        bot_id: bot.id,
        event_type: "error",
        message: `Bot ${action} failed: ${errorMessage}`,
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: `Failed to ${action} bot: ${errorMessage}`,
      },
      { status: 500 },
    );
  }
}
