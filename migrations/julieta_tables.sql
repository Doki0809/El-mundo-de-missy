-- Julieta: conversation history
CREATE TABLE IF NOT EXISTS julieta_conversations (
  id          BIGSERIAL PRIMARY KEY,
  contact_id  TEXT NOT NULL,
  role        TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content     TEXT NOT NULL,
  intent      TEXT,
  channel     TEXT DEFAULT 'WhatsApp',
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_julieta_convos_contact ON julieta_conversations(contact_id, created_at DESC);

-- Julieta: scraped prospects tracker
CREATE TABLE IF NOT EXISTS julieta_prospects (
  id            BIGSERIAL PRIMARY KEY,
  contact_id    TEXT UNIQUE,
  phone         TEXT,
  email         TEXT,
  business_name TEXT,
  type          TEXT, -- dealer | rentcar | motos
  city          TEXT,
  source        TEXT DEFAULT 'scraping',
  status        TEXT DEFAULT 'pending', -- pending | contacted | responded | lost | future
  contacted_at  TIMESTAMPTZ,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_julieta_prospects_status ON julieta_prospects(status);
CREATE INDEX IF NOT EXISTS idx_julieta_prospects_phone  ON julieta_prospects(phone);

-- Julieta: follow-up scheduler
CREATE TABLE IF NOT EXISTS julieta_followups (
  id             BIGSERIAL PRIMARY KEY,
  contact_id     TEXT NOT NULL,
  opportunity_id TEXT,
  follow_up_at   TIMESTAMPTZ NOT NULL,
  reason         TEXT, -- cliente-futuro | no-respuesta | seguimiento
  notes          TEXT,
  status         TEXT DEFAULT 'pending', -- pending | done | cancelled
  done_at        TIMESTAMPTZ,
  created_at     TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(contact_id)
);
CREATE INDEX IF NOT EXISTS idx_julieta_followups_pending ON julieta_followups(follow_up_at) WHERE status = 'pending';
