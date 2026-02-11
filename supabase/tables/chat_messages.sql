create table public.chat_messages (
  id uuid not null default gen_random_uuid (),
  bot_id uuid not null,
  telegram_chat_id text not null,
  telegram_user_id text null,
  telegram_username text null,
  direction text not null,
  message_text text null,
  message_type text null default 'text'::text,
  input_tokens integer null default 0,
  output_tokens integer null default 0,
  response_time_ms integer null,
  session_key text null,
  metadata jsonb null default '{}'::jsonb,
  created_at timestamp with time zone null default now(),
  constraint chat_messages_pkey primary key (id),
  constraint chat_messages_bot_id_fkey foreign KEY (bot_id) references bots (id) on delete CASCADE,
  constraint chat_messages_direction_check check (
    (
      direction = any (array['inbound'::text, 'outbound'::text])
    )
  ),
  constraint chat_messages_message_type_check check (
    (
      message_type = any (
        array[
          'text'::text,
          'photo'::text,
          'voice'::text,
          'video'::text,
          'document'::text,
          'sticker'::text,
          'command'::text,
          'callback'::text
        ]
      )
    )
  )
) TABLESPACE pg_default;

create index IF not exists idx_chat_messages_bot_id on public.chat_messages using btree (bot_id) TABLESPACE pg_default;

create index IF not exists idx_chat_messages_created_at on public.chat_messages using btree (created_at desc) TABLESPACE pg_default;

create index IF not exists idx_chat_messages_bot_date on public.chat_messages using btree (bot_id, created_at) TABLESPACE pg_default;

create index IF not exists idx_chat_messages_direction on public.chat_messages using btree (bot_id, direction) TABLESPACE pg_default;

create index IF not exists idx_chat_messages_telegram_user on public.chat_messages using btree (bot_id, telegram_user_id) TABLESPACE pg_default;