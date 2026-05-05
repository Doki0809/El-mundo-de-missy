-- ─── Step 1: Add bot_id column ───────────────────────────────────────────────
ALTER TABLE public.channels ADD COLUMN IF NOT EXISTS bot_id UUID REFERENCES public.bots(id) ON DELETE CASCADE;

-- ─── Step 2: Drop the old unique constraint on type alone ────────────────────
-- The old constraint only allows one row per type globally.
-- We need to replace it with (type, bot_id) so each bot can have its own channels.
ALTER TABLE public.channels DROP CONSTRAINT IF EXISTS channels_type_key;
ALTER TABLE public.channels DROP CONSTRAINT IF EXISTS channels_type_unique;

-- ─── Step 3: Add new unique constraint on (type, bot_id) ─────────────────────
ALTER TABLE public.channels ADD CONSTRAINT channels_type_bot_id_key UNIQUE (type, bot_id);

-- ─── Step 4: Index for fast lookup by bot ────────────────────────────────────
CREATE INDEX IF NOT EXISTS channels_bot_id_idx ON public.channels(bot_id);

-- ─── Step 5: Assign existing channels to missy ───────────────────────────────
UPDATE public.channels
SET bot_id = (SELECT id FROM public.bots WHERE name = 'missy')
WHERE bot_id IS NULL;

-- ─── Step 6: Create empty channel rows for lisa ──────────────────────────────
INSERT INTO public.channels (type, name, status, bot_id)
SELECT
  t.type,
  t.name,
  'disconnected',
  (SELECT id FROM public.bots WHERE name = 'lisa')
FROM (VALUES
  ('telegram', 'Telegram'),
  ('whatsapp', 'WhatsApp'),
  ('discord',  'Discord')
) AS t(type, name)
WHERE NOT EXISTS (
  SELECT 1 FROM public.channels c
  WHERE c.type = t.type
  AND c.bot_id = (SELECT id FROM public.bots WHERE name = 'lisa')
);
