-- ─────────────────────────────────────────────────────────────────────────────
-- Knowledge Base Migration
--
-- Two tables:
--   1. knowledge_base     → global bot knowledge (shared across all dealers)
--   2. dealer_knowledge   → per-dealer knowledge (who they are, inventory, rules)
--
-- Source types: 'text' | 'pdf' | 'table' | 'scraping' | 'url'
-- Full-text search via tsvector for keyword retrieval (no vector DB needed)
-- ─────────────────────────────────────────────────────────────────────────────

-- ─── 1. Global knowledge base ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS knowledge_base (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title         TEXT NOT NULL,
  content       TEXT NOT NULL,
  source_type   TEXT NOT NULL CHECK (source_type IN ('text', 'pdf', 'table', 'scraping', 'url')),
  source_url    TEXT,                          -- URL origin if scraped/URL type
  tags          TEXT[] DEFAULT '{}',           -- free-form tags for filtering
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  search_vector TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('spanish', coalesce(title, '') || ' ' || coalesce(content, ''))
  ) STORED,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS knowledge_base_search_idx ON knowledge_base USING GIN(search_vector);
CREATE INDEX IF NOT EXISTS knowledge_base_active_idx ON knowledge_base(is_active);
CREATE INDEX IF NOT EXISTS knowledge_base_source_type_idx ON knowledge_base(source_type);

-- ─── 2. Per-dealer knowledge ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS dealer_knowledge (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  dealer_id     UUID NOT NULL REFERENCES dealers(id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  content       TEXT NOT NULL,
  source_type   TEXT NOT NULL CHECK (source_type IN ('text', 'pdf', 'table', 'scraping', 'url')),
  source_url    TEXT,
  tags          TEXT[] DEFAULT '{}',
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  search_vector TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('spanish', coalesce(title, '') || ' ' || coalesce(content, ''))
  ) STORED,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS dealer_knowledge_dealer_idx   ON dealer_knowledge(dealer_id);
CREATE INDEX IF NOT EXISTS dealer_knowledge_search_idx   ON dealer_knowledge USING GIN(search_vector);
CREATE INDEX IF NOT EXISTS dealer_knowledge_active_idx   ON dealer_knowledge(is_active);

-- ─── 3. Auto-update updated_at ────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS knowledge_base_updated_at ON knowledge_base;
CREATE TRIGGER knowledge_base_updated_at
  BEFORE UPDATE ON knowledge_base
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS dealer_knowledge_updated_at ON dealer_knowledge;
CREATE TRIGGER dealer_knowledge_updated_at
  BEFORE UPDATE ON dealer_knowledge
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ─── 4. Full-text search functions ────────────────────────────────────────────

-- Search global knowledge base
CREATE OR REPLACE FUNCTION search_knowledge_base(query TEXT, max_results INT DEFAULT 5)
RETURNS TABLE(id UUID, title TEXT, content TEXT, source_type TEXT, tags TEXT[], rank REAL) AS $$
BEGIN
  RETURN QUERY
  SELECT
    kb.id,
    kb.title,
    kb.content,
    kb.source_type,
    kb.tags,
    ts_rank(kb.search_vector, plainto_tsquery('spanish', query)) AS rank
  FROM knowledge_base kb
  WHERE kb.is_active = TRUE
    AND kb.search_vector @@ plainto_tsquery('spanish', query)
  ORDER BY rank DESC
  LIMIT max_results;
END;
$$ LANGUAGE plpgsql;

-- Search dealer-specific knowledge
CREATE OR REPLACE FUNCTION search_dealer_knowledge(
  p_dealer_id UUID,
  query TEXT,
  max_results INT DEFAULT 5
)
RETURNS TABLE(id UUID, title TEXT, content TEXT, source_type TEXT, tags TEXT[], rank REAL) AS $$
BEGIN
  RETURN QUERY
  SELECT
    dk.id,
    dk.title,
    dk.content,
    dk.source_type,
    dk.tags,
    ts_rank(dk.search_vector, plainto_tsquery('spanish', query)) AS rank
  FROM dealer_knowledge dk
  WHERE dk.dealer_id = p_dealer_id
    AND dk.is_active = TRUE
    AND dk.search_vector @@ plainto_tsquery('spanish', query)
  ORDER BY rank DESC
  LIMIT max_results;
END;
$$ LANGUAGE plpgsql;

-- Get dealer identity summary (always included, no query needed)
CREATE OR REPLACE FUNCTION get_dealer_identity(p_dealer_id UUID)
RETURNS TABLE(id UUID, title TEXT, content TEXT, source_type TEXT) AS $$
BEGIN
  RETURN QUERY
  SELECT
    dk.id,
    dk.title,
    dk.content,
    dk.source_type
  FROM dealer_knowledge dk
  WHERE dk.dealer_id = p_dealer_id
    AND dk.is_active = TRUE
    AND 'identity' = ANY(dk.tags)
  ORDER BY dk.created_at ASC
  LIMIT 3;
END;
$$ LANGUAGE plpgsql;
