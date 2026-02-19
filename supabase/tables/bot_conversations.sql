create table public.bot_conversations (
  id uuid not null default gen_random_uuid (),
  bot_id uuid not null,
  chat_id text not null,
  role text not null,
  content text not null,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone null default now(),
  constraint bot_conversations_pkey primary key (id),
  constraint bot_conversations_bot_id_fkey foreign KEY (bot_id) references bots (id) on delete CASCADE,
  constraint bot_conversations_role_check check (
    (
      role = any (
        array['user'::text, 'model'::text, 'system'::text]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_conversations_lookup on public.bot_conversations using btree (bot_id, chat_id, created_at desc) TABLESPACE pg_default;