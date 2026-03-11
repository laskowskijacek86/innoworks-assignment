-- ============================================
-- 1. Create organization_clients join table
-- ============================================
CREATE TABLE public.organization_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, user_id)
);

ALTER TABLE public.organization_clients ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_organization_clients_user_id ON public.organization_clients(user_id);
CREATE INDEX idx_organization_clients_organization_id ON public.organization_clients(organization_id);

-- ============================================
-- 2. Migrate data from profiles.organization_id
-- ============================================
INSERT INTO public.organization_clients (organization_id, user_id)
SELECT organization_id, id
FROM public.profiles
WHERE organization_id IS NOT NULL;

-- ============================================
-- 3. Drop dependent policies before dropping column
-- ============================================
DROP POLICY IF EXISTS "Clients can read own organization" ON public.organizations;
DROP POLICY IF EXISTS "Members can read project organizations" ON public.organizations;

-- ============================================
-- 3b. Drop profiles.organization_id column
-- ============================================
ALTER TABLE public.profiles DROP COLUMN organization_id;

-- ============================================
-- 4. Delete client rows from project_members
-- ============================================
DELETE FROM public.project_members WHERE role = 'client';

-- ============================================
-- 5. Drop old RLS policies on project_members
-- ============================================
DROP POLICY IF EXISTS "Admins full access to project_members" ON public.project_members;
DROP POLICY IF EXISTS "Members can read own memberships" ON public.project_members;

-- ============================================
-- 6. Rename project_members → project_creatives
-- ============================================
ALTER TABLE public.project_members RENAME TO project_creatives;

-- ============================================
-- 7. Drop role column from project_creatives
-- ============================================
ALTER TABLE public.project_creatives DROP COLUMN role;

-- ============================================
-- 8. Recreate is_project_member() — true if user is
--    in project_creatives OR in organization_clients for project's org
-- ============================================
CREATE OR REPLACE FUNCTION public.is_project_member(p_project_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.project_creatives
    WHERE project_id = p_project_id AND user_id = auth.uid()
  )
  OR EXISTS (
    SELECT 1 FROM public.organization_clients oc
    JOIN public.projects p ON p.organization_id = oc.organization_id
    WHERE p.id = p_project_id AND oc.user_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

-- ============================================
-- 9. RLS policies for project_creatives
-- ============================================
CREATE POLICY "Admins full access to project_creatives"
  ON public.project_creatives FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Creatives can read own assignments"
  ON public.project_creatives FOR SELECT
  USING (user_id = auth.uid());

-- ============================================
-- 10. RLS policies for organization_clients
-- ============================================
CREATE POLICY "Admins full access to organization_clients"
  ON public.organization_clients FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Clients can read own org membership"
  ON public.organization_clients FOR SELECT
  USING (user_id = auth.uid());

-- ============================================
-- 11. Recreate organizations RLS policies
-- ============================================
CREATE POLICY "Clients can read own organization"
  ON public.organizations FOR SELECT
  USING (
    id IN (
      SELECT organization_id FROM public.organization_clients WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can read project organizations"
  ON public.organizations FOR SELECT
  USING (
    id IN (
      SELECT p.organization_id FROM public.projects p
      JOIN public.project_creatives pc ON pc.project_id = p.id
      WHERE pc.user_id = auth.uid()
    )
  );
