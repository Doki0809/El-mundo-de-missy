-- Weekly content approvals table
-- Stores the full week calendar pending Jean's approval each Sunday

CREATE TABLE IF NOT EXISTS weekly_approvals (
  id           BIGSERIAL PRIMARY KEY,
  week_start   DATE NOT NULL UNIQUE,        -- Monday of the week (YYYY-MM-DD)
  status       TEXT NOT NULL DEFAULT 'pending', -- pending | approved | rejected
  tasks_json   TEXT,                        -- JSON array of all week tasks
  trends_json  TEXT,                        -- JSON of Tim's trend research
  created_at   TIMESTAMPTZ DEFAULT NOW(),
  approved_at  TIMESTAMPTZ
);

-- Index for fast latest-pending lookup
CREATE INDEX IF NOT EXISTS weekly_approvals_status_idx ON weekly_approvals(status, created_at DESC);
