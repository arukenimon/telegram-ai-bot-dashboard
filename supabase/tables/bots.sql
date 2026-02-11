create table public.bots (
  id uuid not null default gen_random_uuid (),
  user_id uuid not null,
  name text not null,
  status text null default 'stopped'::text,
  telegram_token text null,
  telegram_bot_username text null,
  bot_config jsonb null default '{"maxTokens": 8192, "temperature": 0.7, "systemPrompt": "You are a helpful AI assistant.", "accessMode": "private", "allowedUserIds": []}'::jsonb,
  api_key text null default encode(extensions.gen_random_bytes (32), 'hex'::text),
  host_server text null default 'openclaw-bot-host'::text,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  total_messages integer null default 0,
  total_input_tokens integer null default 0,
  total_output_tokens integer null default 0,
  unique_users integer null default 0,
  gateway_url text null,
  gateway_token text null,
  ai_model text null default 'google/gemini-2.5-flash'::text,
  constraint bots_pkey primary key (id),
  constraint bots_user_id_fkey foreign KEY (user_id) references profiles (id) on delete CASCADE,
  constraint bots_status_check check (
    (
      status = any (
        array[
          'running'::text,
          'stopped'::text,
          'error'::text,
          'deleted'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;
