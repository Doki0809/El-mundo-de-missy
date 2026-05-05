-- Run this in Supabase SQL Editor (project: missy)
-- Table to store GHL OAuth tokens for the agency installation

create table if not exists ghl_tokens (
  id text primary key default 'agency',
  access_token text not null,
  refresh_token text not null,
  expires_at bigint not null,        -- unix timestamp in ms
  company_id text not null,
  location_id text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- Only one row allowed (the agency installation)
-- RLS off — this table is only accessed server-side via service key
alter table ghl_tokens disable row level security;
