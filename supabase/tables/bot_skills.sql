create table public.bot_skills (
  id uuid not null default gen_random_uuid (),
  bot_id uuid not null,
  skill_name text not null,
  description text not null,
  trigger_patterns text[] null default '{}'::text[],
  instructions text not null,
  enabled boolean null default true,
  created_at timestamp with time zone null default now(),
  constraint bot_skills_pkey primary key (id),
  constraint bot_skills_bot_id_fkey foreign KEY (bot_id) references bots (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_skills_bot on public.bot_skills using btree (bot_id, enabled) TABLESPACE pg_default;