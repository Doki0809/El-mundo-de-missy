-- ─────────────────────────────────────────────────────────────────────────────
-- Extended Sync Schema (FIXED)
-- 
-- This migration ensures all columns exist even if the tables were 
-- created manually with fewer columns.
-- ─────────────────────────────────────────────────────────────────────────────

-- 1. Ensure usuarios exists with all fields
CREATE TABLE IF NOT EXISTS public.usuarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid()
);

ALTER TABLE public.usuarios 
ADD COLUMN IF NOT EXISTS dealer_id UUID REFERENCES public.dealers(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS ghl_user_id TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS name TEXT,
ADD COLUMN IF NOT EXISTS email TEXT,
ADD COLUMN IF NOT EXISTS phone TEXT,
ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'user',
ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'active',
ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now(),
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

CREATE INDEX IF NOT EXISTS usuarios_dealer_id_idx ON public.usuarios(dealer_id);
CREATE INDEX IF NOT EXISTS usuarios_email_idx ON public.usuarios(email);

-- 2. Ensure dealer_custom_values exists with all fields
CREATE TABLE IF NOT EXISTS public.dealer_custom_values (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid()
);

ALTER TABLE public.dealer_custom_values 
ADD COLUMN IF NOT EXISTS dealer_id UUID REFERENCES public.dealers(id) ON DELETE CASCADE,
ADD COLUMN IF NOT EXISTS ghl_id TEXT UNIQUE,
ADD COLUMN IF NOT EXISTS key TEXT,
ADD COLUMN IF NOT EXISTS value TEXT,
ADD COLUMN IF NOT EXISTS label TEXT,
ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now(),
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

CREATE INDEX IF NOT EXISTS dealer_custom_values_dealer_id_idx ON public.dealer_custom_values(dealer_id);
CREATE INDEX IF NOT EXISTS dealer_custom_values_key_idx ON public.dealer_custom_values(key);

-- 3. Ensure Dealers table is fully expanded
ALTER TABLE public.dealers 
ADD COLUMN IF NOT EXISTS address TEXT,
ADD COLUMN IF NOT EXISTS city TEXT,
ADD COLUMN IF NOT EXISTS state TEXT,
ADD COLUMN IF NOT EXISTS country TEXT,
ADD COLUMN IF NOT EXISTS postal_code TEXT,
ADD COLUMN IF NOT EXISTS website TEXT,
ADD COLUMN IF NOT EXISTS timezone TEXT,
ADD COLUMN IF NOT EXISTS company_id TEXT,
ADD COLUMN IF NOT EXISTS owner_name TEXT,
ADD COLUMN IF NOT EXISTS owner_email TEXT,
ADD COLUMN IF NOT EXISTS owner_phone TEXT,
ADD COLUMN IF NOT EXISTS business_hours JSONB,
ADD COLUMN IF NOT EXISTS metadata JSONB DEFAULT '{}';

-- Apply triggers (safely)
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_updated_at_usuarios') THEN
        CREATE TRIGGER set_updated_at_usuarios BEFORE UPDATE ON public.usuarios FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'set_updated_at_dealer_custom_values') THEN
        CREATE TRIGGER set_updated_at_dealer_custom_values BEFORE UPDATE ON public.dealer_custom_values FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
    END IF;
END $$;
