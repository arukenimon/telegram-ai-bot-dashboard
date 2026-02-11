create table public.usage (
  id uuid not null default gen_random_uuid (),
  token_used integer null,
  user_id uuid null default auth.uid (),
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone null default now(),
  metadata jsonb null,
  constraint usage_pkey primary key (id),
  constraint usage_user_id_fkey foreign KEY (user_id) references auth.users (id)
) TABLESPACE pg_default;