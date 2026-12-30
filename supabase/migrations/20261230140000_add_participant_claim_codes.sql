-- Personal one-time claim codes prevent participants from impersonating one another.
ALTER TABLE public.participants
  ADD COLUMN IF NOT EXISTS claim_code_hash text;

COMMENT ON COLUMN public.participants.claim_code_hash IS
  'One-time salted hash of the participant claim code. Cleared after successful profile activation.';
