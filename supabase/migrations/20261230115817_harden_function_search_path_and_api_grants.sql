-- Hardening applied to the Regalio project: pin search_path for trigger functions.
ALTER FUNCTION public.touch_updated_at() SET search_path = public, pg_temp;
ALTER FUNCTION public.enforce_post_draw_participant_lock() SET search_path = public, pg_temp;
ALTER FUNCTION public.prevent_assignment_update() SET search_path = public, pg_temp;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
