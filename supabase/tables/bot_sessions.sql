create table public.bot_sessions (
  id uuid not null default gen_random_uuid (),
  bot_id uuid not null,
  telegram_chat_id text not null,
  telegram_user_id text null,
  telegram_username text null,
  session_key text null,
  message_count integer null default 0,
  total_input_tokens integer null default 0,
  total_output_tokens integer null default 0,
  first_message_at timestamp with time zone null default now(),
  last_message_at timestamp with time zone null default now(),
  is_active boolean null default true,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint bot_sessions_pkey primary key (id),
  constraint bot_sessions_bot_id_fkey foreign KEY (bot_id) references bots (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_bot_sessions_bot_id on public.bot_sessions using btree (bot_id) TABLESPACE pg_default;

create index IF not exists idx_bot_sessions_active on public.bot_sessions using btree (bot_id, is_active) TABLESPACE pg_default;

create index IF not exists idx_bot_sessions_last_message on public.bot_sessions using btree (bot_id, last_message_at desc) TABLESPACE pg_default;