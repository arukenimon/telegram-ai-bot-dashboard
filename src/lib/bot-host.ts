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
// BOT_HOST_API_KEY authenticates dashboard -> bot host requests.
// Per-bot webhook signing key is passed in the payload as botApiKey.
const BOT_HOST_API_KEY = process.env.BOT_HOST_API_KEY!;


console.log("[bot-host] Initialized with URL:", BOT_HOST_URL);
// ─── Internal Helper ─────────────────────────────────────

async function callBotHost<T>(
  path: string,
  method: string = "POST",
  body?: Record<string, unknown>,
  base_url?: string
): Promise<T> {
  const url = `${base_url ?? BOT_HOST_URL}${path}`;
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
// This basically acts as a proxy to the bot host, allowing us to handle host errors gracefully and log them in the dashboard without breaking the user experience.

// This file also includes the getBotHostStatus and getHostHealth functions, which call the bot host's /bots and /health endpoints to retrieve status information for the dashboard.

function buildStartPayload(params: BotHostStartParams): Record<string, unknown> {
  const base = {
    botName: params.botName,
    telegramToken: params.telegramToken,
    botConfig: params.botConfig ?? {},
    botApiKey: params.botApiKey ?? null,
    geminiApiKey: params.geminiApiKey ?? null,
  };
  if (params.soul ?? params.modelConfig ?? params.features ?? params.skills) {
    return {
      ...base,
      soul: params.soul ?? null,
      modelConfig: params.modelConfig ?? null,
      features: params.features ?? null,
      skills: params.skills ?? null,
      supabaseUrl: params.supabaseUrl ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? null,
      supabaseServiceKey: params.supabaseServiceKey ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY ?? null,
    };
  }
  return base;
}

export async function startBot(params: BotHostStartParams) {
  const payload = buildStartPayload(params);
  const [localResult, prodResult] = await Promise.allSettled([
    callBotHost(`/bots/${params.botId}/start`, "POST", payload, "http://localhost:4000"),
    callBotHost(`/bots/${params.botId}/start`, "POST", payload, "https://bothost.ketonu.com"),
  ]);



  // Handle potential failures gracefully
  if (BOT_HOST_URL === 'https://bothost.ketonu.com') {
    if (prodResult.status === 'fulfilled') return prodResult.value;
    if (localResult.status === 'fulfilled') return localResult.value;
    throw prodResult.reason ?? localResult.reason;
  } else {
    if (localResult.status === 'fulfilled') return localResult.value;
    if (prodResult.status === 'fulfilled') return prodResult.value;
    throw localResult.reason ?? prodResult.reason;
  }

  // return callBotHost(`/bots/${params.botId}/start`, "POST", {
  //   botName: params.botName,
  //   telegramToken: params.telegramToken,
  //   botConfig: params.botConfig ?? {},
  // });
}

export async function stopBot(botId: string) {
  // const [local, production] = await Promise.all([
  //   callBotHost(`/bots/${botId}/stop`, "POST", undefined, 'http://localhost:4000'),
  //   callBotHost(`/bots/${botId}/stop`, "POST", undefined, 'https://bothost.ketonu.com'),
  // ]);

  // if (BOT_HOST_URL == 'https://bothost.ketonu.com') {
  //   return production;
  // } else {
  //   return local;
  // }
  const [localResult, prodResult] = await Promise.allSettled([
    callBotHost(`/bots/${botId}/stop`, "POST", undefined, 'http://localhost:4000'),
    callBotHost(`/bots/${botId}/stop`, "POST", undefined, 'https://bothost.ketonu.com'),
  ]);

  // Handle potential failures gracefully
  if (BOT_HOST_URL === 'https://bothost.ketonu.com') {
    if (prodResult.status === 'fulfilled') return prodResult.value;
    if (localResult.status === 'fulfilled') return localResult.value;
    throw prodResult.reason ?? localResult.reason;
  } else {
    if (localResult.status === 'fulfilled') return localResult.value;
    if (prodResult.status === 'fulfilled') return prodResult.value;
    throw localResult.reason ?? prodResult.reason;
  }
}

export async function restartBot(
  botId: string,
  params?: Omit<BotHostStartParams, "botId">
) {

  // const [local, production] = await Promise.all([
  //   callBotHost(`/bots/${botId}/restart`, "POST", undefined, 'http://localhost:4000'),
  //   callBotHost(`/bots/${botId}/restart`, "POST", undefined, 'https://bothost.ketonu.com'),
  // ]);

  // if (BOT_HOST_URL == 'https://bothost.ketonu.com') {
  //   return production;
  // } else {
  //   return local;
  // }
  const body = params
    ? {
        botName: params.botName,
        telegramToken: params.telegramToken,
        botConfig: params.botConfig ?? {},
        botApiKey: params.botApiKey ?? null,
        geminiApiKey: params.geminiApiKey ?? null,
      }
    : undefined;

  const [localResult, prodResult] = await Promise.allSettled([
    callBotHost(`/bots/${botId}/restart`, "POST", body, 'http://localhost:4000'),
    callBotHost(`/bots/${botId}/restart`, "POST", body, 'https://bothost.ketonu.com'),
  ]);

  // Handle potential failures gracefully
  if (BOT_HOST_URL === 'https://bothost.ketonu.com') {
    if (prodResult.status === 'fulfilled') return prodResult.value;
    if (localResult.status === 'fulfilled') return localResult.value;
    throw prodResult.reason ?? localResult.reason;
  } else {
    if (localResult.status === 'fulfilled') return localResult.value;
    if (prodResult.status === 'fulfilled') return prodResult.value;
    throw localResult.reason ?? prodResult.reason;
  }
}

export async function deleteBot(botId: string) {
  // Bot host uses stop to remove the process — there's no separate DELETE route
  //return callBotHost(`/bots/${botId}/stop`, "POST");

  // const [local, production] = await Promise.all([
  //   callBotHost(`/bots/${botId}/stop`, "POST", undefined, 'http://localhost:4000'),
  //   callBotHost(`/bots/${botId}/stop`, "POST", undefined, 'https://bothost.ketonu.com'),
  // ]);
  // if (BOT_HOST_URL == 'https://bothost.ketonu.com') {
  //   return production;
  // } else {
  //   return local;
  // }


  const [localResult, prodResult] = await Promise.allSettled([
    callBotHost(`/bots/${botId}/stop`, "POST", undefined, 'http://localhost:4000'),
    callBotHost(`/bots/${botId}/stop`, "POST", undefined, 'https://bothost.ketonu.com'),
  ]);

  // Handle potential failures gracefully
  if (BOT_HOST_URL === 'https://bothost.ketonu.com') {
    if (prodResult.status === 'fulfilled') return prodResult.value;
    if (localResult.status === 'fulfilled') return localResult.value;
    throw prodResult.reason ?? localResult.reason;
  } else {
    if (localResult.status === 'fulfilled') return localResult.value;
    if (prodResult.status === 'fulfilled') return prodResult.value;
    throw localResult.reason ?? prodResult.reason;
  }
}
export async function statusBot(botId: string) {
  // Bot host uses stop to remove the process — there's no separate DELETE route

  // const [local, production] = await Promise.all([
  //   callBotHost(`/bots/${botId}/status`, "GET", undefined, 'http://localhost:4000'),
  //   callBotHost(`/bots/${botId}/status`, "GET", undefined, 'https://bothost.ketonu.com'),
  // ]);


  // if (BOT_HOST_URL == 'https://bothost.ketonu.com') {
  //   return production;
  // } else {
  //   return local;
  // }
  //return callBotHost(`/bots`, "GET");

  const [localResult, prodResult] = await Promise.allSettled([
    callBotHost(`/bots/${botId}/status`, "GET", undefined, 'http://localhost:4000'),
    callBotHost(`/bots/${botId}/status`, "GET", undefined, 'https://bothost.ketonu.com'),
  ]);

  // Handle potential failures gracefully
  if (BOT_HOST_URL === 'https://bothost.ketonu.com') {
    if (prodResult.status === 'fulfilled') return prodResult.value;
    if (localResult.status === 'fulfilled') return localResult.value;
    throw prodResult.reason ?? localResult.reason;
  } else {
    if (localResult.status === 'fulfilled') return localResult.value;
    if (prodResult.status === 'fulfilled') return prodResult.value;
    throw localResult.reason ?? prodResult.reason;
  }
}

export async function getBotHostStatus(): Promise<BotHostStatusResponse> {


  // const [local, production] = await Promise.all([
  //   callBotHost<BotHostStatusResponse>(`/bots/`, "GET", undefined, 'http://localhost:4000'),
  //   callBotHost<BotHostStatusResponse>(`/bots/`, "GET", undefined, 'https://bothost.ketonu.com'),
  // ]);



  // if (BOT_HOST_URL == 'https://bothost.ketonu.com') {
  //   return production;
  // } else {
  //   return local;
  // }

  const [localResult, prodResult] = await Promise.allSettled([
    callBotHost<BotHostStatusResponse>(`/bots/`, "GET", undefined, 'http://localhost:4000'),
    callBotHost<BotHostStatusResponse>(`/bots/`, "GET", undefined, 'https://bothost.ketonu.com'),
  ]);

  // Handle potential failures gracefully
  if (BOT_HOST_URL === 'https://bothost.ketonu.com') {
    if (prodResult.status === 'fulfilled') return prodResult.value;
    if (localResult.status === 'fulfilled') return localResult.value;
    throw prodResult.reason ?? localResult.reason;
  } else {
    if (localResult.status === 'fulfilled') return localResult.value;
    if (prodResult.status === 'fulfilled') return prodResult.value;
    throw localResult.reason ?? prodResult.reason;
  }

  //return callBotHost<BotHostStatusResponse>("/bots", "GET");
}

export async function getHostHealth(): Promise<BotHostHealthResponse> {

  // return callBotHost<BotHostHealthResponse>(`/health`, "GET"),
  // const [local, production] = await Promise.all([
  //   callBotHost<BotHostHealthResponse>(`/health`, "GET", undefined, 'http://localhost:4000'),
  //   callBotHost<BotHostHealthResponse>(`/health`, "GET", undefined, 'https://bothost.ketonu.com'),
  // ]);

  // if (BOT_HOST_URL == 'https://bothost.ketonu.com') {
  //   return production;
  // } else {
  //   return local;
  // }

  const [localResult, prodResult] = await Promise.allSettled([
    callBotHost<BotHostHealthResponse>(`/health`, "GET", undefined, 'http://localhost:4000'),
    callBotHost<BotHostHealthResponse>(`/health`, "GET", undefined, 'https://bothost.ketonu.com'),
  ]);

  // Handle potential failures gracefully
  if (BOT_HOST_URL === 'https://bothost.ketonu.com') {
    if (prodResult.status === 'fulfilled') return prodResult.value;
    if (localResult.status === 'fulfilled') return localResult.value;
    throw prodResult.reason ?? localResult.reason;
  } else {
    if (localResult.status === 'fulfilled') return localResult.value;
    if (prodResult.status === 'fulfilled') return prodResult.value;
    throw localResult.reason ?? prodResult.reason;
  }
}
