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


console.log("[bot-host] Initialized with URL:", BOT_HOST_URL);
// ─── Internal Helper ─────────────────────────────────────

async function callBotHost<T>(
  path: string,
  method: string = "POST",
  body?: Record<string, unknown>
): Promise<T> {
  const url = `${BOT_HOST_URL}${path}`;
  console.log(`[bot-host] ${method} ${url}`);

  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": BOT_HOST_API_KEY,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (networkError: unknown) {
    const message =
      networkError instanceof Error ? networkError.message : "Network error";
    console.error(`[bot-host] Network error calling ${url}:`, message);
    throw new Error(`Bot host unreachable: ${message}`);
  }

  if (!res.ok) {
    const errorBody = await res.text().catch(() => "No response body");
    console.error(
      `[bot-host] ${method} ${url} returned ${res.status}:`,
      errorBody
    );
    let errorMessage = `Bot host returned ${res.status}`;
    try {
      const parsed = JSON.parse(errorBody);
      if (parsed.error) errorMessage = parsed.error;
    } catch {
      // Not JSON — extract meaningful text from HTML or use status
      const match = errorBody.match(/<pre>(.*?)<\/pre>/);
      if (match) {
        errorMessage = match[1];
      } else if (res.status === 404) {
        errorMessage = `Route not found: ${method} ${path}`;
      }
    }
    throw new Error(errorMessage);
  }

  return res.json() as Promise<T>;
}

// ─── Public API ──────────────────────────────────────────
// Routes match the openclaw-bot-host Express API:
//   POST   /bots/:botId/start
//   POST   /bots/:botId/stop
//   POST   /bots/:botId/restart
//   GET    /bots/:botId/status
//   GET    /bots

export async function startBot(params: BotHostStartParams) {
  return callBotHost(`/bots/${params.botId}/start`, "POST", {
    botName: params.botName,
    telegramToken: params.telegramToken,
    botConfig: params.botConfig ?? {},
    apiKey: params.apiKey ?? null,
  });
}

export async function stopBot(botId: string) {
  return callBotHost(`/bots/${botId}/stop`, "POST");
}

export async function restartBot(botId: string) {
  return callBotHost(`/bots/${botId}/restart`, "POST");
}

export async function deleteBot(botId: string) {
  // Bot host uses stop to remove the process — there's no separate DELETE route
  return callBotHost(`/bots/${botId}/stop`, "POST");
}

export async function getBotHostStatus(): Promise<BotHostStatusResponse> {
  return callBotHost<BotHostStatusResponse>("/bots", "GET");
}

export async function getHostHealth(): Promise<BotHostHealthResponse> {
  return callBotHost<BotHostHealthResponse>("/health", "GET");
}
