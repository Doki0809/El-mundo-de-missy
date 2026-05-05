-- Migration 008: add cache token columns to messages_log
ALTER TABLE public.messages_log
  ADD COLUMN IF NOT EXISTS cache_creation_tokens INTEGER,
  ADD COLUMN IF NOT EXISTS cache_read_tokens     INTEGER;
