-- ═══════════════════════════════════════════════════════════════════
-- Run this in Supabase SQL Editor if you haven't applied migrations
-- or want a single script for all schema updates.
-- ═══════════════════════════════════════════════════════════════════

-- ─── 1. ai_model column (003) ─────────────────────────────
ALTER TABLE public.bots
  ADD COLUMN IF NOT EXISTS ai_model TEXT DEFAULT 'google/gemini-2.5-flash';

UPDATE public.bots
SET ai_model = COALESCE(bot_config->>'model', 'google/gemini-2.5-flash');

COMMENT ON COLUMN public.bots.ai_model IS 'AI model ref in provider/model format (e.g. google/gemini-2.5-flash)';

-- ─── 2. maxTokens default and backfill (004) ───────────────
ALTER TABLE public.bots
  ALTER COLUMN bot_config SET DEFAULT '{"maxTokens": 8192, "temperature": 0.7, "systemPrompt": "You are a helpful AI assistant.", "accessMode": "private", "allowedUserIds": []}'::jsonb;

UPDATE public.bots
SET bot_config = jsonb_set(
  COALESCE(bot_config, '{}'::jsonb),
  '{maxTokens}',
  '8192'::jsonb
)
WHERE bot_config->>'maxTokens' IS NULL
   OR (bot_config->>'maxTokens' ~ '^[0-9]+$' AND (bot_config->>'maxTokens')::int < 8192);
