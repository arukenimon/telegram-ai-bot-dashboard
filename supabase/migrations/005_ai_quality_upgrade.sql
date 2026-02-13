-- ─── AI Quality Upgrade: New tables for persistent memory, soul, skills, search cache ───
-- Run this migration in your Supabase SQL editor or via CLI.
-- Prerequisite: bots table must exist.

-- ─── bot_conversations: Session memory for multi-turn context ─────────────────────────
CREATE TABLE IF NOT EXISTS public.bot_conversations (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  bot_id UUID NOT NULL REFERENCES public.bots(id) ON DELETE CASCADE,
  chat_id TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user', 'model', 'system')),
  content TEXT NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_conversations_lookup ON public.bot_conversations(bot_id, chat_id, created_at DESC);

-- ─── bot_memory: Long-term memory (facts, preferences, decisions) ───────────────────
CREATE TABLE IF NOT EXISTS public.bot_memory (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  bot_id UUID NOT NULL REFERENCES public.bots(id) ON DELETE CASCADE,
  chat_id TEXT,
  memory_type TEXT NOT NULL CHECK (memory_type IN ('fact', 'preference', 'decision', 'context', 'skill_learned')),
  content TEXT NOT NULL,
  importance INTEGER DEFAULT 5 CHECK (importance BETWEEN 1 AND 10),
  source_conversation_id UUID REFERENCES public.bot_conversations(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_memory_lookup ON public.bot_memory(bot_id, chat_id, importance DESC);

-- ─── bot_soul: Personality and response configuration ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.bot_soul (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  bot_id UUID NOT NULL REFERENCES public.bots(id) ON DELETE CASCADE UNIQUE,
  personality TEXT NOT NULL DEFAULT '',
  communication_style JSONB DEFAULT '{}',
  response_rules TEXT DEFAULT '',
  knowledge_domains TEXT[] DEFAULT '{}',
  boundaries TEXT DEFAULT '',
  custom_instructions TEXT DEFAULT '',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── bot_skills: Capabilities per bot ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.bot_skills (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  bot_id UUID NOT NULL REFERENCES public.bots(id) ON DELETE CASCADE,
  skill_name TEXT NOT NULL,
  description TEXT NOT NULL,
  trigger_patterns TEXT[] DEFAULT '{}',
  instructions TEXT NOT NULL,
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_skills_bot ON public.bot_skills(bot_id, enabled);

-- ─── bot_search_cache: Web search result cache ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.bot_search_cache (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  bot_id UUID NOT NULL REFERENCES public.bots(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  results JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT NOW() + INTERVAL '1 hour'
);

CREATE INDEX IF NOT EXISTS idx_search_cache ON public.bot_search_cache(bot_id, query, expires_at);

-- ─── Row Level Security ─────────────────────────────────────────────────────────────
ALTER TABLE public.bot_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_soul ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_search_cache ENABLE ROW LEVEL SECURITY;

-- bot_conversations: Users read own; bot writes via service role (bypasses RLS)
CREATE POLICY "Users can read own bot conversations"
  ON public.bot_conversations FOR SELECT
  USING (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

-- bot_memory: Users read and delete own; bot writes via service role
CREATE POLICY "Users can read own bot memory"
  ON public.bot_memory FOR SELECT
  USING (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

CREATE POLICY "Users can delete own bot memory"
  ON public.bot_memory FOR DELETE
  USING (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

-- bot_soul: Users full CRUD for own bots
CREATE POLICY "Users can read own bot soul"
  ON public.bot_soul FOR SELECT
  USING (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

CREATE POLICY "Users can insert own bot soul"
  ON public.bot_soul FOR INSERT
  WITH CHECK (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

CREATE POLICY "Users can update own bot soul"
  ON public.bot_soul FOR UPDATE
  USING (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

-- bot_skills: Users full CRUD for own bots
CREATE POLICY "Users can read own bot skills"
  ON public.bot_skills FOR SELECT
  USING (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

CREATE POLICY "Users can insert own bot skills"
  ON public.bot_skills FOR INSERT
  WITH CHECK (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

CREATE POLICY "Users can update own bot skills"
  ON public.bot_skills FOR UPDATE
  USING (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

CREATE POLICY "Users can delete own bot skills"
  ON public.bot_skills FOR DELETE
  USING (bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid()));

-- bot_search_cache: No user policies; bot accesses via service role (bypasses RLS)
