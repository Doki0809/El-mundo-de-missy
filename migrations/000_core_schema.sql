-- ─────────────────────────────────────────────────────────────────────────────
-- CORE SCHEMA MIGRATION (000)
-- 
-- This file defines the base tables and functions required for:
--  1. Dealer Management (whatsapp_groups)
--  2. Chat History (messages_log)
--  3. Metrics (increment_message_count)
-- ─────────────────────────────────────────────────────────────────────────────

-- ─── 1. Dealers ───────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.dealers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id        TEXT UNIQUE NOT NULL,                       -- Twilio/WhatsApp Group ID
  group_name      TEXT NOT NULL,                            -- "GARY MOTORS Carbot"
  dealer_name     TEXT NOT NULL,                            -- Display Name
  ghl_location_id TEXT NOT NULL,                            -- GHL Sub-account ID
  ghl_api_key     TEXT NOT NULL,                            -- GHL API Key
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'disabled')),
  monthly_spend   DECIMAL(10, 2) DEFAULT 0.00,
  message_count   INTEGER DEFAULT 0,
  last_activity   TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for fast lookup by group_id (most frequent query)
CREATE INDEX IF NOT EXISTS dealers_group_id_idx ON public.dealers(group_id);
CREATE INDEX IF NOT EXISTS dealers_status_idx ON public.dealers(status);

-- ─── 2. Messages Log / History ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.messages_log (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealer_id         UUID NOT NULL REFERENCES public.dealers(id) ON DELETE CASCADE,
  from_number       TEXT NOT NULL,
  user_message      TEXT,
  bot_response      TEXT,
  escalated         BOOLEAN DEFAULT FALSE,
  response_time_ms  INTEGER,
  input_tokens      INTEGER,
  output_tokens     INTEGER,
  timestamp         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for logs and history retrieval
CREATE INDEX IF NOT EXISTS messages_log_dealer_id_idx ON public.messages_log(dealer_id);
CREATE INDEX IF NOT EXISTS messages_log_from_number_idx ON public.messages_log(from_number);
CREATE INDEX IF NOT EXISTS messages_log_timestamp_idx ON public.messages_log(timestamp DESC);

-- ─── 3. Skills / Capabilities ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.skills (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL,
  description     TEXT,
  trigger         TEXT NOT NULL DEFAULT 'keyword' CHECK (trigger IN ('keyword', 'regex', 'event', 'always')),
  trigger_value   TEXT,                                       -- Keyword or regex pattern
  system_prompt   TEXT NOT NULL,                            -- Instructions for Claude
  params          JSONB DEFAULT '[]',                       -- [{name, type, required, description}]
  enabled         BOOLEAN DEFAULT TRUE,
  sort_order      INTEGER DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS skills_enabled_idx ON public.skills(enabled);
CREATE INDEX IF NOT EXISTS skills_sort_order_idx ON public.skills(sort_order);

-- ─── 4. Bot Config (Per-Dealer Tweaks) ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.bot_config (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealer_id       UUID REFERENCES public.dealers(id) ON DELETE CASCADE,
  key             TEXT NOT NULL,
  value           JSONB NOT NULL,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(dealer_id, key)
);

-- ─── 5. Form Submissions (New Dealer Requests) ──────────────────────────────
CREATE TABLE IF NOT EXISTS public.form_submissions (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealer_name     TEXT NOT NULL,
  owner_name      TEXT NOT NULL,
  owner_email     TEXT NOT NULL,
  data            JSONB NOT NULL,
  status          TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS form_submissions_status_idx ON public.form_submissions(status);
CREATE INDEX IF NOT EXISTS form_submissions_email_idx ON public.form_submissions(owner_email);

-- ─── 6. Functions & Triggers ────────────────────────────────────────────────

-- Function to increment message count safely (used via RPC)
CREATE OR REPLACE FUNCTION public.increment_message_count(dealer_id UUID)
RETURNS void AS $$
BEGIN
  UPDATE public.dealers
  SET message_count = message_count + 1,
      last_activity = now(),
      updated_at = now()
  WHERE id = dealer_id;
END;
$$ LANGUAGE plpgsql;

-- Auto-update updated_at for all tables
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Helper to apply updated_at trigger to multiple tables
DO $$
DECLARE
    t text;
BEGIN
    FOR t IN 
        SELECT table_name 
        FROM information_schema.tables 
        WHERE table_schema = 'public' 
        AND table_name IN ('dealers', 'messages_log', 'skills', 'bot_config', 'form_submissions')
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at_%I ON public.%I', t, t);
        EXECUTE format('CREATE TRIGGER set_updated_at_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION update_updated_at_column()', t, t);
    END LOOP;
END $$;
