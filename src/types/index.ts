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

export interface Bot {
  id: string;
  user_id: string;
  bot_name: string;
  telegram_token: string;
  telegram_username: string | null;
  personality: string;
  status: BotStatus;
  error_message: string | null;
  pm2_process_name: string | null;
  last_health_check: string | null;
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

export type BotStatus = "starting" | "running" | "stopped" | "error";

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
  bot_name?: string;
  personality?: string;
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
    name: string;
    status: string;
    cpu: number;
    memory: number;
    uptime: number;
    restarts: number;
  }>;
  count: number;
}

export interface BotHostHealthResponse {
  status: "healthy" | "unhealthy";
  totalBots: number;
  onlineBots: number;
  uptime: number;
  error?: string;
}
