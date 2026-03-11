-- ============================================
-- 1. Organizations table
-- ============================================
CREATE TABLE public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

-- ============================================
-- 2. Add organization_id FK on profiles (nullable, for clients)
-- ============================================
ALTER TABLE public.profiles
  ADD COLUMN organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL;

-- ============================================
-- 3. Add organization_id FK on projects, migrate client_org data
-- ============================================
ALTER TABLE public.projects
  ADD COLUMN organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL;

-- Migrate existing client_org text into organizations rows
INSERT INTO public.organizations (id, name)
SELECT gen_random_uuid(), DISTINCT_ORG.client_org
FROM (SELECT DISTINCT client_org FROM public.projects WHERE client_org IS NOT NULL AND client_org <> '') AS DISTINCT_ORG;

-- Link projects to the new org rows
UPDATE public.projects p
SET organization_id = o.id
FROM public.organizations o
WHERE p.client_org = o.name AND p.client_org IS NOT NULL AND p.client_org <> '';

-- Drop the old text column
ALTER TABLE public.projects DROP COLUMN client_org;

-- ============================================
-- 4. Rename enum values to match new lifecycle
-- ============================================
ALTER TYPE public.project_status RENAME VALUE 'draft' TO 'brief';
ALTER TYPE public.project_status RENAME VALUE 'in_progress' TO 'in_production';
ALTER TYPE public.project_status RENAME VALUE 'completed' TO 'delivered';

-- ============================================
-- 5. Update default status
-- ============================================
ALTER TABLE public.projects ALTER COLUMN status SET DEFAULT 'brief';

-- ============================================
-- 6. Drop note_id column from client_updates
-- ============================================
ALTER TABLE public.client_updates DROP COLUMN note_id;

-- ============================================
-- 7. Drop project_notes table (policies first)
-- ============================================
DROP POLICY IF EXISTS "Admins full access to project_notes" ON public.project_notes;
DROP POLICY IF EXISTS "Creatives can read notes on their projects" ON public.project_notes;
DROP POLICY IF EXISTS "Creatives can insert notes on their projects" ON public.project_notes;
DROP POLICY IF EXISTS "Creatives can update own notes" ON public.project_notes;
DROP POLICY IF EXISTS "Creatives can delete own notes" ON public.project_notes;

DROP TABLE public.project_notes;

-- ============================================
-- 8. RLS Policies for organizations
-- ============================================

-- Admin: full access
CREATE POLICY "Admins full access to organizations"
  ON public.organizations FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Clients: read their own org
CREATE POLICY "Clients can read own organization"
  ON public.organizations FOR SELECT
  USING (
    id IN (
      SELECT organization_id FROM public.profiles WHERE id = auth.uid()
    )
  );

-- Members: read orgs of projects they belong to
CREATE POLICY "Members can read project organizations"
  ON public.organizations FOR SELECT
  USING (
    id IN (
      SELECT p.organization_id FROM public.projects p
      JOIN public.project_members pm ON pm.project_id = p.id
      WHERE pm.user_id = auth.uid()
    )
  );
