create table public.bot_logs (
  id bigserial not null,
  bot_id uuid not null,
  event_type text not null,
  message text null,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone null default now(),
  constraint bot_logs_pkey primary key (id),
  constraint bot_logs_bot_id_fkey foreign KEY (bot_id) references bots (id) on delete CASCADE
) TABLESPACE pg_default;