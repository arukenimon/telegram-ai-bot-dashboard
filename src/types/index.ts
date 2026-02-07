// ─── Database Types ──────────────────────────────────────

export interface Profile {
  id: string;
  email: string;
  display_name: string | null;
  plan: "free" | "pro" | "enterprise";
  max_bots: number;
  created_at: string;
  updated_at: string;
}

export interface BotConfig {
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
}

export interface Bot {
  id: string;
  user_id: string;
  name: string;
  status: BotStatus;
  telegram_token: string;
  telegram_bot_username: string | null;
  bot_config: BotConfig;
  api_key: string | null;
  host_server: string | null;
  created_at: string;
  updated_at: string;
}

export interface BotLog {
  id: string;
  bot_id: string;
  event: BotEvent;
  message: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

// ─── Enums / Unions ──────────────────────────────────────

export type BotStatus = "running" | "stopped" | "error" | "deleted";

export type BotEvent =
  | "started"
  | "stopped"
  | "error"
  | "health_check"
  | "restarted";

export type BotAction = "start" | "stop" | "restart" | "delete";

export type Plan = "free" | "pro" | "enterprise";

// ─── Plan Limits ─────────────────────────────────────────

export const PLAN_LIMITS: Record<Plan, number> = {
  free: 1,
  pro: 10,
  enterprise: 50,
} as const;

// ─── API Request/Response Types ──────────────────────────

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface CreateBotRequest {
  name: string;
  telegramToken: string;
  personality?: string;
}

export interface BotActionRequest {
  action: BotAction;
}

export interface UpdateBotConfigRequest {
  name?: string;
  bot_config?: Partial<BotConfig>;
}

// ─── Bot Host Types (GCP VM API) ─────────────────────────

export interface BotHostStartParams {
  botId: string;
  botName: string;
  telegramToken: string;
  botConfig?: Record<string, unknown>;
}

export interface BotHostStatusResponse {
  bots: Array<{
    processName: string;
    botId: string;
    status: string;
    pid: number;
    memory: number;
    cpu: number;
    restarts: number;
  }>;
  count: number;
}

export interface BotHostHealthResponse {
  status: string;
  timestamp?: string;
  totalBots?: number;
  onlineBots?: number;
  uptime: number;
  error?: string;
}
