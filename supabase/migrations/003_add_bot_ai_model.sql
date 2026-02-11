-- ─── Add ai_model column to bots ───────────────────────
-- Stores the provider/model ref (e.g. google/gemini-2.5-flash)
-- so we can easily query and display which AI model each bot uses.
ALTER TABLE public.bots
  ADD COLUMN IF NOT EXISTS ai_model TEXT DEFAULT 'google/gemini-2.5-flash';

-- Backfill from bot_config for existing bots
UPDATE public.bots
SET ai_model = COALESCE(bot_config->>'model', 'google/gemini-2.5-flash');

COMMENT ON COLUMN public.bots.ai_model IS 'AI model ref in provider/model format (e.g. google/gemini-2.5-flash)';
