create table public.bot_usage_daily (
  id uuid not null default gen_random_uuid (),
  bot_id uuid not null,
  date date not null,
  total_messages integer null default 0,
  inbound_messages integer null default 0,
  outbound_messages integer null default 0,
  unique_users integer null default 0,
  total_input_tokens integer null default 0,
  total_output_tokens integer null default 0,
  total_sessions integer null default 0,
  avg_response_time_ms integer null default 0,
  error_count integer null default 0,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint bot_usage_daily_pkey primary key (id),
  constraint bot_usage_daily_bot_id_date_key unique (bot_id, date),
  constraint bot_usage_daily_bot_id_fkey foreign KEY (bot_id) references bots (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_bot_usage_daily_bot_date on public.bot_usage_daily using btree (bot_id, date desc) TABLESPACE pg_default;

create index IF not exists idx_bot_usage_daily_date on public.bot_usage_daily using btree (date desc) TABLESPACE pg_default;