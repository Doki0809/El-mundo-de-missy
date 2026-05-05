-- Channels table: stores configuration for each messaging channel
-- Supported types: telegram, discord, whatsapp

CREATE TABLE IF NOT EXISTS channels (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type          TEXT NOT NULL UNIQUE CHECK (type IN ('telegram', 'discord', 'whatsapp')),
  name          TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'disconnected' CHECK (status IN ('connected', 'disconnected', 'error')),

  -- Telegram fields
  bot_token     TEXT,
  bot_username  TEXT,
  chat_id       TEXT,

  -- Discord fields
  bot_token_discord  TEXT,
  guild_id           TEXT,
  channel_id         TEXT,
  webhook_url        TEXT,

  -- WhatsApp fields
  phone_number        TEXT,
  business_account_id TEXT,
  access_token        TEXT,

  -- Stats
  message_count  INTEGER NOT NULL DEFAULT 0,
  last_activity  TIMESTAMPTZ,

  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed the three supported channels as disconnected
INSERT INTO channels (type, name, status) VALUES
  ('telegram',  'Telegram',  'disconnected'),
  ('discord',   'Discord',   'disconnected'),
  ('whatsapp',  'WhatsApp',  'disconnected')
ON CONFLICT (type) DO NOTHING;
