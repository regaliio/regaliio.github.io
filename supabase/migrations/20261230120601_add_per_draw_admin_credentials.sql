-- Per-draw organizer credentials; raw secrets are never stored.
ALTER TABLE public.draws ADD COLUMN IF NOT EXISTS admin_token_hash text;
CREATE UNIQUE INDEX IF NOT EXISTS draws_admin_token_hash_uidx
  ON public.draws (admin_token_hash) WHERE admin_token_hash IS NOT NULL;
COMMENT ON COLUMN public.draws.admin_token_hash IS
  'SHA-256-derived verifier for a per-draw admin secret; never store the raw secret.';
