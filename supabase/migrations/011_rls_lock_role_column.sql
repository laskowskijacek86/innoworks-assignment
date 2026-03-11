-- Migration 011: Harden role column protection via RLS WITH CHECK
-- Prevents non-admin users from changing their own role value.
-- Admins use the service-role client (bypasses RLS), so they are unaffected.

-- (a) Helper: returns the calling user's current role (SECURITY DEFINER to avoid RLS recursion)
CREATE OR REPLACE FUNCTION public.get_own_role()
RETURNS public.user_role AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

-- (b) Replace self-update policy with one that locks the role column
DROP POLICY "Users can update own profile" ON public.profiles;

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND role = public.get_own_role());
