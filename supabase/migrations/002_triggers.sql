-- 002_triggers.sql
-- Auto-update updated_at timestamps

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER set_demotion_requests_updated_at
  BEFORE UPDATE ON demotion_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();