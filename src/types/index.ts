// ─── Database Types ──────────────────────────────────────

export interface Profile {
  id: string;
  email: string;
  display_name: string | null;
  plan: "free" | "starter" | "pro" | "enterprise";
  created_at: string;
  updated_at: string;
}


export interface PlanFeature {
  name: string;
  included: boolean;
}

export interface PlanDetails {
  id: Plan;
  name: string;
  price: string;
  period: string;
  description: string;
  maxBots: number;
  features: PlanFeature[];
  highlighted?: boolean;
}

export type AllowedUserId = {
  provider: "telegram" | "whatsapp" | "discord";
  label?: string;
  id: string;
}

export interface BotConfig {
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  accessMode?: "public" | "private";
  allowedUserIds?: AllowedUserId[];
  /** OpenClaw-style: provider/model (e.g. google/gemini-2.5-flash) — for TEXT only */
  model?: string;
  /** Image model — hardcoded, auto-used for image requests. Not user-selectable. */
  imageModel?: string;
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
  total_messages: number;
  total_input_tokens: number;
  total_output_tokens: number;
  unique_users: number;
  gateway_url: string | null;
  gateway_token: string | null;
  /** AI model ref in provider/model format (e.g. google/gemini-2.5-flash) */
  ai_model: string | null;
  last_health_check: string | null;
  error_message: string | null;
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

// ─── Analytics Types ────────────────────────────────────

export interface ChatMessage {
  id: string;
  bot_id: string;
  telegram_chat_id: string;
  telegram_user_id: string | null;
  telegram_username: string | null;
  direction: "inbound" | "outbound";
  message_text: string | null;
  message_type: MessageType;
  input_tokens: number;
  output_tokens: number;
  response_time_ms: number | null;
  session_key: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface BotUsageDaily {
  id: string;
  bot_id: string;
  date: string;
  total_messages: number;
  inbound_messages: number;
  outbound_messages: number;
  unique_users: number;
  total_input_tokens: number;
  total_output_tokens: number;
  total_sessions: number;
  avg_response_time_ms: number;
  error_count: number;
  created_at: string;
  updated_at: string;
}

export interface BotSession {
  id: string;
  bot_id: string;
  telegram_chat_id: string;
  telegram_user_id: string | null;
  telegram_username: string | null;
  session_key: string | null;
  message_count: number;
  total_input_tokens: number;
  total_output_tokens: number;
  first_message_at: string;
  last_message_at: string;
  is_active: boolean;
  metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

// ─── Dashboard Analytics Types ──────────────────────────

export interface DashboardStats {
  totalBots: number;
  runningBots: number;
  totalMessages: number;
  totalTokens: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  uniqueUsers: number;
  avgResponseTime: number;
  messagesLast24h: number;
  tokensLast24h: number;
  /** true when real token data was found; false means no token tracking */
  hasTokenData: boolean;
}

export interface UsageTrend {
  date: string;
  messages: number;
  inputTokens: number;
  outputTokens: number;
  uniqueUsers: number;
}

export interface BotOverview {
  id: string;
  name: string;
  status: BotStatus;
  telegram_bot_username: string | null;
  total_messages: number;
  total_input_tokens: number;
  total_output_tokens: number;
  unique_users: number;
  created_at: string;
  last_health_check: string | null;
}

export interface RecentActivity {
  id: string;
  bot_id: string;
  bot_name: string;
  event: string;
  message: string | null;
  metadata?: Record<string, unknown>;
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

export type BotAction = "start" | "stop" | "restart" | "delete" | "status";

export type Plan = "free" | "pro" | "enterprise";



export type MessageType =
  | "text"
  | "photo"
  | "voice"
  | "video"
  | "document"
  | "sticker"
  | "command"
  | "callback";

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
  temperature?: number;
  accessMode?: "public" | "private";
  allowedUserIds?: string[];
}

export interface BotActionRequest {
  action: BotAction;
}

export interface UpdateBotConfigRequest {
  name?: string;
  bot_config?: Partial<BotConfig>;
}

export interface WebhookMessagePayload {
  botId: string;
  telegramChatId: string;
  telegramUserId?: string;
  telegramUsername?: string;
  direction: "inbound" | "outbound";
  messageText?: string;
  messageType?: MessageType;
  inputTokens?: number;
  outputTokens?: number;
  responseTimeMs?: number;
  sessionKey?: string;
  /** Provider/model used for this message (e.g. google/gemini-2.5-flash) */
  model?: string;
  metadata?: Record<string, unknown>;
}

export interface WebhookBotEventPayload {
  botId: string;
  eventType: string;
  message?: string;
  metadata?: Record<string, unknown>;
}

export interface WebhookBotConfigRequest {
  botId: string;
}

export interface WebhookBotConfigResponse {
  success: boolean;
  botConfig?: BotConfig | null;
  error?: string;
}

// ─── Bot Host Types (GCP VM API) ─────────────────────────

export interface BotHostSoul {
  personality: string;
  communicationStyle?: {
    responseLength?: number;
    tone?: number;
    technicalDepth?: number;
    creativity?: number;
  };
  responseRules?: string;
  knowledgeDomains?: string[];
  boundaries?: string;
  customInstructions?: string;
}

export interface BotHostModelConfig {
  model: string;
  temperature?: number;
  maxOutputTokens?: number;
  topP?: number;
}

export interface BotHostFeatures {
  memoryEnabled?: boolean;
  webSearchEnabled?: boolean;
  skillsEnabled?: boolean;
  memoryFlushInterval?: number;
}

export interface BotHostSkill {
  name: string;
  description: string;
  triggerPatterns: string[];
  instructions: string;
}

export interface BotStartPayload {
  botId: string;
  telegramToken: string;
  soul?: BotHostSoul;
  modelConfig?: BotHostModelConfig;
  features?: BotHostFeatures;
  skills?: BotHostSkill[];
  supabaseUrl?: string;
  supabaseServiceKey?: string;
}

export interface BotHostStartParams {
  botId: string;
  botName: string;
  telegramToken: string;
  botConfig?: Record<string, unknown>;
  /** Per-bot webhook signing key (bots.api_key) */
  botApiKey?: string | null;
  geminiApiKey?: string | null;
  /** Full AI config for enhanced bot-runner */
  soul?: BotHostSoul;
  modelConfig?: BotHostModelConfig;
  features?: BotHostFeatures;
  skills?: BotHostSkill[];
  supabaseUrl?: string;
  supabaseServiceKey?: string;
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
