create table public.bot_search_cache (
  id uuid not null default gen_random_uuid (),
  bot_id uuid not null,
  query text not null,
  results jsonb not null,
  created_at timestamp with time zone null default now(),
  expires_at timestamp with time zone null default (now() + '01:00:00'::interval),
  constraint bot_search_cache_pkey primary key (id),
  constraint bot_search_cache_bot_id_fkey foreign KEY (bot_id) references bots (id) on delete CASCADE
) TABLESPACE pg_default;

create index IF not exists idx_search_cache on public.bot_search_cache using btree (bot_id, query, expires_at) TABLESPACE pg_default;