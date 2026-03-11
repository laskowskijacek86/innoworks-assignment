-- ============================================
-- Prevent users from changing their own role
--
-- The RLS policy "Users can update own profile" allows updating
-- any column. This trigger silently reverts role changes from
-- authenticated user sessions. The admin client (service role)
-- has auth.uid() = NULL, so it can still change roles.
-- ============================================

CREATE OR REPLACE FUNCTION public.protect_role_column()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.role IS DISTINCT FROM NEW.role AND auth.uid() IS NOT NULL THEN
    NEW.role := OLD.role;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER protect_profile_role
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_role_column();
