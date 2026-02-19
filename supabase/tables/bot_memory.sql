create table public.bot_memory (
  id uuid not null default gen_random_uuid (),
  bot_id uuid not null,
  chat_id text null,
  memory_type text not null,
  content text not null,
  importance integer null default 5,
  source_conversation_id uuid null,
  created_at timestamp with time zone null default now(),
  expires_at timestamp with time zone null,
  constraint bot_memory_pkey primary key (id),
  constraint bot_memory_bot_id_fkey foreign KEY (bot_id) references bots (id) on delete CASCADE,
  constraint bot_memory_source_conversation_id_fkey foreign KEY (source_conversation_id) references bot_conversations (id),
  constraint bot_memory_importance_check check (
    (
      (importance >= 1)
      and (importance <= 10)
    )
  ),
  constraint bot_memory_memory_type_check check (
    (
      memory_type = any (
        array[
          'fact'::text,
          'preference'::text,
          'decision'::text,
          'context'::text,
          'skill_learned'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_memory_lookup on public.bot_memory using btree (bot_id, chat_id, importance desc) TABLESPACE pg_default;