-- ─── OpenClaw Dashboard: Initial Schema ─────────────────
-- Run this migration in your Supabase SQL editor or via CLI.

-- ─── Profiles Table ─────────────────────────────────────
-- Extends Supabase Auth — stores user metadata and plan info.
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT,
  plan TEXT DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'enterprise')),
  max_bots INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ─── Bots Table ─────────────────────────────────────────
-- Each row represents a user's Telegram bot instance.
CREATE TABLE public.bots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  bot_name TEXT NOT NULL,
  telegram_token TEXT NOT NULL,
  telegram_username TEXT,
  personality TEXT NOT NULL DEFAULT 'You are a helpful assistant.',
  status TEXT DEFAULT 'stopped' CHECK (status IN ('starting', 'running', 'stopped', 'error', 'deleted')),
  error_message TEXT,
  pm2_process_name TEXT,
  last_health_check TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- ─── Bot Logs Table ─────────────────────────────────────
-- Activity log for auditing and monitoring.
CREATE TABLE public.bot_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id UUID REFERENCES public.bots(id) ON DELETE CASCADE,
  event TEXT NOT NULL,
  message TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ─── Indexes ────────────────────────────────────────────
CREATE INDEX idx_bots_user_id ON public.bots(user_id);
CREATE INDEX idx_bots_status ON public.bots(status);
CREATE INDEX idx_bot_logs_bot_id ON public.bot_logs(bot_id);
CREATE INDEX idx_bot_logs_created_at ON public.bot_logs(created_at DESC);

-- ─── Row Level Security ─────────────────────────────────
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_logs ENABLE ROW LEVEL SECURITY;

-- Profiles: users can only access their own profile
CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id);

-- Bots: users can only access their own bots
CREATE POLICY "Users can read own bots"
  ON public.bots FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own bots"
  ON public.bots FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own bots"
  ON public.bots FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own bots"
  ON public.bots FOR DELETE
  USING (auth.uid() = user_id);

-- Bot Logs: users can read logs for their own bots
CREATE POLICY "Users can read own bot logs"
  ON public.bot_logs FOR SELECT
  USING (
    bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid())
  );

-- ─── Auto-Create Profile on Signup ──────────────────────
-- Trigger that creates a profile row whenever a new user signs up.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
