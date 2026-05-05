-- system_settings: global key-value config store (used by Julieta and other agents)
CREATE TABLE IF NOT EXISTS system_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Default: Julieta active
INSERT INTO system_settings (key, value)
VALUES ('julieta_active', 'true')
ON CONFLICT (key) DO NOTHING;
