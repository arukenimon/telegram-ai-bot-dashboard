create table public.bot_soul (
  id uuid not null default gen_random_uuid (),
  bot_id uuid not null,
  personality text not null default ''::text,
  communication_style jsonb null default '{}'::jsonb,
  response_rules text null default ''::text,
  knowledge_domains text[] null default '{}'::text[],
  boundaries text null default ''::text,
  custom_instructions text null default ''::text,
  updated_at timestamp with time zone null default now(),
  constraint bot_soul_pkey primary key (id),
  constraint bot_soul_bot_id_key unique (bot_id),
  constraint bot_soul_bot_id_fkey foreign KEY (bot_id) references bots (id) on delete CASCADE
) TABLESPACE pg_default;