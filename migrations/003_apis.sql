-- Migration 003: APIs table
-- Stores external API connections that the bot can use during conversations.

create table if not exists public.apis (
  id            uuid primary key default gen_random_uuid(),
  name          text        not null,
  description   text,
  base_url      text        not null,
  endpoint      text        not null default '',
  method        text        not null default 'GET'
                check (method in ('GET','POST','PUT','PATCH','DELETE')),
  auth_type     text        not null default 'none'
                check (auth_type in ('none','bearer','api_key','basic','query_param')),
  auth_value    text,                         -- stored secret (token / password)
  auth_header   text        not null default 'Authorization',
  auth_param    text        not null default 'api_key',
  headers       jsonb       not null default '[]',  -- [{key, value}]
  body_template text,                         -- JSON template with {{variable}} placeholders
  response_path text,                         -- dot-path to extract from response (e.g. "data.result")
  enabled       boolean     not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

-- Index for fast listing of enabled APIs (used by the bot at runtime)
create index if not exists apis_enabled_idx on public.apis (enabled, created_at);

-- Row-level security (disabled by default — access controlled at API layer via BOT_SECRET)
alter table public.apis enable row level security;
