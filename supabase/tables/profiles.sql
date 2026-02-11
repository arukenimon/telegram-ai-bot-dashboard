create table public.profiles (
  id uuid not null,
  email text not null,
  display_name text null,
  subscription_tier text null default 'free'::text,
  created_at timestamp with time zone null default now(),
  updated_at timestamp with time zone null default now(),
  constraint profiles_pkey primary key (id),
  constraint profiles_id_fkey foreign KEY (id) references auth.users (id) on delete CASCADE,
  constraint profiles_subscription_tier_check check (
    (
      subscription_tier = any (
        array[
          'free'::text,
          'starter'::text,
          'pro'::text,
          'enterprise'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;