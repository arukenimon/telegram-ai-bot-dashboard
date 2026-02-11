-- ─── OpenClaw Dashboard: Analytics Schema ─────────────────
-- Adds analytics tracking for chat messages, token usage,
-- session data, and daily aggregated bot usage stats.

-- ─── Chat Messages Table ──────────────────────────────────
-- Logs individual chat messages between Telegram users and bots.
-- Used for message analytics, conversation history, and token tracking.
CREATE TABLE public.chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id UUID NOT NULL REFERENCES public.bots(id) ON DELETE CASCADE,
  telegram_chat_id TEXT NOT NULL,
  telegram_user_id TEXT,
  telegram_username TEXT,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  message_text TEXT,
  message_type TEXT DEFAULT 'text' CHECK (message_type IN ('text', 'photo', 'voice', 'video', 'document', 'sticker', 'command', 'callback')),
  input_tokens INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  response_time_ms INTEGER,
  session_key TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ─── Bot Usage Daily Table ────────────────────────────────
-- Pre-aggregated daily stats per bot for fast dashboard queries.
-- Updated incrementally by the webhook or a cron job.
CREATE TABLE public.bot_usage_daily (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id UUID NOT NULL REFERENCES public.bots(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  total_messages INTEGER DEFAULT 0,
  inbound_messages INTEGER DEFAULT 0,
  outbound_messages INTEGER DEFAULT 0,
  unique_users INTEGER DEFAULT 0,
  total_input_tokens INTEGER DEFAULT 0,
  total_output_tokens INTEGER DEFAULT 0,
  total_sessions INTEGER DEFAULT 0,
  avg_response_time_ms INTEGER DEFAULT 0,
  error_count INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(bot_id, date)
);

-- ─── Bot Sessions Table ───────────────────────────────────
-- Tracks conversation sessions for each bot.
CREATE TABLE public.bot_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id UUID NOT NULL REFERENCES public.bots(id) ON DELETE CASCADE,
  telegram_chat_id TEXT NOT NULL,
  telegram_user_id TEXT,
  telegram_username TEXT,
  session_key TEXT,
  message_count INTEGER DEFAULT 0,
  total_input_tokens INTEGER DEFAULT 0,
  total_output_tokens INTEGER DEFAULT 0,
  first_message_at TIMESTAMPTZ DEFAULT now(),
  last_message_at TIMESTAMPTZ DEFAULT now(),
  is_active BOOLEAN DEFAULT true,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ─── Indexes ──────────────────────────────────────────────
CREATE INDEX idx_chat_messages_bot_id ON public.chat_messages(bot_id);
CREATE INDEX idx_chat_messages_created_at ON public.chat_messages(created_at DESC);
CREATE INDEX idx_chat_messages_bot_date ON public.chat_messages(bot_id, created_at);
CREATE INDEX idx_chat_messages_direction ON public.chat_messages(bot_id, direction);
CREATE INDEX idx_chat_messages_telegram_user ON public.chat_messages(bot_id, telegram_user_id);

CREATE INDEX idx_bot_usage_daily_bot_date ON public.bot_usage_daily(bot_id, date DESC);
CREATE INDEX idx_bot_usage_daily_date ON public.bot_usage_daily(date DESC);

CREATE INDEX idx_bot_sessions_bot_id ON public.bot_sessions(bot_id);
CREATE INDEX idx_bot_sessions_active ON public.bot_sessions(bot_id, is_active);
CREATE INDEX idx_bot_sessions_last_message ON public.bot_sessions(bot_id, last_message_at DESC);

-- ─── Row Level Security ───────────────────────────────────
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_usage_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_sessions ENABLE ROW LEVEL SECURITY;

-- Chat Messages: users can read messages for their own bots
CREATE POLICY "Users can read own bot messages"
  ON public.chat_messages FOR SELECT
  USING (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

-- Bot Usage Daily: users can read usage for their own bots
CREATE POLICY "Users can read own bot usage"
  ON public.bot_usage_daily FOR SELECT
  USING (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

-- Bot Sessions: users can read sessions for their own bots
CREATE POLICY "Users can read own bot sessions"
  ON public.bot_sessions FOR SELECT
  USING (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

-- ─── Service Role Insert Policies ─────────────────────────
-- These allow the bot host webhook (using service role key) to insert data.
-- The service role bypasses RLS, but we add explicit policies for documentation.
CREATE POLICY "Service can insert chat messages"
  ON public.chat_messages FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Service can insert/update bot usage"
  ON public.bot_usage_daily FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Service can update bot usage"
  ON public.bot_usage_daily FOR UPDATE
  USING (true);

CREATE POLICY "Service can insert bot sessions"
  ON public.bot_sessions FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Service can update bot sessions"
  ON public.bot_sessions FOR UPDATE
  USING (true);

-- ─── Helper Function: Upsert Daily Usage ──────────────────
-- Called by the webhook to increment daily counters atomically.
CREATE OR REPLACE FUNCTION public.upsert_bot_usage_daily(
  p_bot_id UUID,
  p_date DATE,
  p_inbound INTEGER DEFAULT 0,
  p_outbound INTEGER DEFAULT 0,
  p_input_tokens INTEGER DEFAULT 0,
  p_output_tokens INTEGER DEFAULT 0,
  p_unique_users INTEGER DEFAULT 0,
  p_error_count INTEGER DEFAULT 0,
  p_avg_response_time_ms INTEGER DEFAULT 0
)
RETURNS void AS $$
BEGIN
  INSERT INTO public.bot_usage_daily (
    bot_id, date, total_messages, inbound_messages, outbound_messages,
    unique_users, total_input_tokens, total_output_tokens,
    total_sessions, error_count, avg_response_time_ms
  )
  VALUES (
    p_bot_id, p_date, p_inbound + p_outbound, p_inbound, p_outbound,
    p_unique_users, p_input_tokens, p_output_tokens,
    0, p_error_count, p_avg_response_time_ms
  )
  ON CONFLICT (bot_id, date)
  DO UPDATE SET
    total_messages = bot_usage_daily.total_messages + (p_inbound + p_outbound),
    inbound_messages = bot_usage_daily.inbound_messages + p_inbound,
    outbound_messages = bot_usage_daily.outbound_messages + p_outbound,
    total_input_tokens = bot_usage_daily.total_input_tokens + p_input_tokens,
    total_output_tokens = bot_usage_daily.total_output_tokens + p_output_tokens,
    error_count = bot_usage_daily.error_count + p_error_count,
    updated_at = now();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─── Helper Function: Increment Bot Counters ────────────────
-- Called by the webhook to atomically increment aggregate counters on the bots table.
CREATE OR REPLACE FUNCTION public.increment_bot_counters(
  p_bot_id UUID,
  p_messages INTEGER DEFAULT 0,
  p_input_tokens INTEGER DEFAULT 0,
  p_output_tokens INTEGER DEFAULT 0
)
RETURNS void AS $$
BEGIN
  UPDATE public.bots
  SET
    total_messages = COALESCE(total_messages, 0) + p_messages,
    total_input_tokens = COALESCE(total_input_tokens, 0) + p_input_tokens,
    total_output_tokens = COALESCE(total_output_tokens, 0) + p_output_tokens,
    updated_at = now()
  WHERE id = p_bot_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ─── Add columns to bots table for enhanced tracking ──────
ALTER TABLE public.bots
  ADD COLUMN IF NOT EXISTS total_messages INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_input_tokens INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_output_tokens INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS unique_users INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS gateway_url TEXT,
  ADD COLUMN IF NOT EXISTS gateway_token TEXT;
