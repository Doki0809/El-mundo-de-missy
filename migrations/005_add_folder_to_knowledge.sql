-- Migration: Add persistent folder support
-- Objective: Allow empty folders and advanced grouping

-- 1. Create Folders table
CREATE TABLE IF NOT EXISTS knowledge_folders (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  dealer_id   UUID REFERENCES dealers(id) ON DELETE CASCADE, -- NULL means global folder
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- 2. Add folder_id to knowledge tables
ALTER TABLE knowledge_base ADD COLUMN folder_id UUID REFERENCES knowledge_folders(id) ON DELETE SET NULL;
ALTER TABLE dealer_knowledge ADD COLUMN folder_id UUID REFERENCES knowledge_folders(id) ON DELETE SET NULL;

-- 3. Maintain 'folder' (TEXT) for backwards compatibility or easy migration
-- I will keep the 'folder' column created previously but favor 'folder_id'

-- 4. Update Search Functions to include folder info
DROP FUNCTION IF EXISTS search_knowledge_base(TEXT, INT);
CREATE OR REPLACE FUNCTION search_knowledge_base(query TEXT, max_results INT DEFAULT 5)
RETURNS TABLE(id UUID, title TEXT, content TEXT, source_type TEXT, tags TEXT[], folder_id UUID, rank REAL) AS $$
BEGIN
  RETURN QUERY
  SELECT
    kb.id,
    kb.title,
    kb.content,
    kb.source_type,
    kb.tags,
    kb.folder_id,
    ts_rank(kb.search_vector, plainto_tsquery('spanish', query)) AS rank
  FROM knowledge_base kb
  WHERE kb.is_active = TRUE
    AND kb.search_vector @@ plainto_tsquery('spanish', query)
  ORDER BY rank DESC
  LIMIT max_results;
END;
$$ LANGUAGE plpgsql;

