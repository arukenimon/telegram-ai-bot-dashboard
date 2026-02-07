import type {
  BotHostStartParams,
  BotHostStatusResponse,
  BotHostHealthResponse,
} from "@/types";

/**
 * HTTP client for communicating with the Bot Manager API on the GCP VM.
 * All calls are server-side only — never import this in client components.
 */

const BOT_HOST_URL = process.env.BOT_HOST_URL!;
const BOT_HOST_API_KEY = process.env.BOT_HOST_API_KEY!;

// ─── Internal Helper ─────────────────────────────────────

async function callBotHost<T>(
  path: string,
  method: string = "POST",
  body?: Record<string, unknown>
): Promise<T> {
  const res = await fetch(`${BOT_HOST_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": BOT_HOST_API_KEY,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(
      (error as { error?: string }).error || `Bot host returned ${res.status}`
    );
  }

  return res.json() as Promise<T>;
}

// ─── Public API ──────────────────────────────────────────

export async function startBot(params: BotHostStartParams) {
  return callBotHost("/bots/start", "POST", {
    botId: params.botId,
    botName: params.botName,
    telegramToken: params.telegramToken,
    botConfig: params.botConfig ?? {},
  });
}

export async function stopBot(botId: string) {
  return callBotHost("/bots/stop", "POST", { botId });
}

export async function restartBot(botId: string) {
  return callBotHost("/bots/restart", "POST", { botId });
}

export async function deleteBot(botId: string) {
  return callBotHost(`/bots/${botId}`, "DELETE");
}

export async function getBotHostStatus(): Promise<BotHostStatusResponse> {
  return callBotHost<BotHostStatusResponse>("/bots/status", "GET");
}

export async function getHostHealth(): Promise<BotHostHealthResponse> {
  return callBotHost<BotHostHealthResponse>("/health", "GET");
}
