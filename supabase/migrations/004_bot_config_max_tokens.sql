-- ─── Update bot_config: maxTokens 1024 → 8192 ─────────────
-- Run migration 003 first if you haven't (adds ai_model column).
-- This migration: updates default + backfills existing bots.

-- 1. New default for bot_config (affects INSERTs only)
ALTER TABLE public.bots
  ALTER COLUMN bot_config SET DEFAULT '{"maxTokens": 8192, "temperature": 0.7, "systemPrompt": "You are a helpful AI assistant.", "accessMode": "private", "allowedUserIds": []}'::jsonb;

-- 2. Update existing bots: set maxTokens to 8192 where it's 1024 or missing
UPDATE public.bots
SET bot_config = jsonb_set(
  COALESCE(bot_config, '{}'::jsonb),
  '{maxTokens}',
  '8192'::jsonb
)
WHERE bot_config->>'maxTokens' IS NULL
   OR (bot_config->>'maxTokens' ~ '^[0-9]+$' AND (bot_config->>'maxTokens')::int < 8192);
