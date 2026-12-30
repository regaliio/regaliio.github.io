-- Admin sessions are scoped to one draw; the global master session is metrics-only.
ALTER TABLE public.sessions DROP CONSTRAINT IF EXISTS sessions_role_check;
ALTER TABLE public.sessions ADD CONSTRAINT sessions_role_check
  CHECK (role IN ('participant', 'admin', 'master_admin'));

ALTER TABLE public.sessions DROP CONSTRAINT IF EXISTS sessions_role_consistency;
ALTER TABLE public.sessions ADD CONSTRAINT sessions_role_consistency CHECK (
  (role = 'participant' AND participant_id IS NOT NULL AND draw_id IS NOT NULL)
  OR (role = 'admin' AND participant_id IS NULL AND draw_id IS NOT NULL)
  OR (role = 'master_admin' AND participant_id IS NULL AND draw_id IS NULL)
);
