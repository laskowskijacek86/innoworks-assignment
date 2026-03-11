-- ==========================================================================
-- Creative Studio Portal — Merged Database Schema
-- Generated from migrations 001–011
-- This file represents the FINAL state of the database.
-- ==========================================================================

-- ==========================================================================
-- ENUMS
-- ==========================================================================

CREATE TYPE public.user_role AS ENUM ('admin', 'creative', 'client');

CREATE TYPE public.project_status AS ENUM ('brief', 'in_production', 'review', 'delivered');

-- ==========================================================================
-- TABLES
-- ==========================================================================

-- profiles
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  role public.user_role NOT NULL DEFAULT 'client',
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- organizations
CREATE TABLE public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

-- organization_clients (many-to-many: organizations ↔ client users)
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

-- projects
CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  status public.project_status NOT NULL DEFAULT 'brief',
  organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- project_creatives (many-to-many: projects ↔ creative users)
CREATE TABLE public.project_creatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(project_id, user_id)
);

ALTER TABLE public.project_creatives ENABLE ROW LEVEL SECURITY;

-- client_updates
CREATE TABLE public.client_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  headline TEXT,
  body TEXT NOT NULL,
  status_note TEXT,
  tone_flag TEXT CHECK (tone_flag IN ('on_track', 'needs_attention', 'milestone_reached')),
  published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.client_updates ENABLE ROW LEVEL SECURITY;

-- project_files
CREATE TABLE public.project_files (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  file_url TEXT NOT NULL,
  file_size BIGINT,
  ready_for_client BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.project_files ENABLE ROW LEVEL SECURITY;

-- ==========================================================================
-- STORAGE
-- ==========================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('project-files', 'project-files', false)
ON CONFLICT (id) DO NOTHING;

-- ==========================================================================
-- REALTIME
-- ==========================================================================

ALTER PUBLICATION supabase_realtime ADD TABLE public.client_updates;

-- ==========================================================================
-- SECURITY DEFINER HELPER FUNCTIONS
-- ==========================================================================

-- is_admin(): returns true if the current user has role 'admin'
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

-- is_creative(): returns true if the current user has role 'creative'
CREATE OR REPLACE FUNCTION public.is_creative()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'creative'
  );
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

-- is_project_member(project_id): returns true if user is in project_creatives
-- or in organization_clients for the project's org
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

-- get_own_role(): returns the current user's role (for RLS WITH CHECK)
CREATE OR REPLACE FUNCTION public.get_own_role()
RETURNS public.user_role AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid();
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

-- ==========================================================================
-- TRIGGER FUNCTIONS
-- ==========================================================================

-- Auto-create profile row when a new auth user is created
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  user_role_value public.user_role;
BEGIN
  BEGIN
    user_role_value := (NEW.raw_user_meta_data->>'role')::public.user_role;
  EXCEPTION WHEN OTHERS THEN
    user_role_value := NULL;
  END;

  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(user_role_value, 'client')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Defense-in-depth: silently revert role changes from authenticated sessions
-- (belt-and-suspenders with the RLS WITH CHECK on profiles)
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

-- ==========================================================================
-- RLS POLICIES: profiles
-- ==========================================================================

-- Users can read their own profile
CREATE POLICY "Users can read own profile"
  ON public.profiles FOR SELECT
  USING (auth.uid() = id);

-- Users can update their own profile (role column locked via WITH CHECK)
CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND role = public.get_own_role());

-- Admins: full access
CREATE POLICY "Admins can read all profiles"
  ON public.profiles FOR SELECT
  USING (public.is_admin());

CREATE POLICY "Admins can insert profiles"
  ON public.profiles FOR INSERT
  WITH CHECK (public.is_admin());

CREATE POLICY "Admins can update all profiles"
  ON public.profiles FOR UPDATE
  USING (public.is_admin());

CREATE POLICY "Admins can delete profiles"
  ON public.profiles FOR DELETE
  USING (public.is_admin());

-- ==========================================================================
-- RLS POLICIES: organizations
-- ==========================================================================

CREATE POLICY "Admins full access to organizations"
  ON public.organizations FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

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

-- ==========================================================================
-- RLS POLICIES: organization_clients
-- ==========================================================================

CREATE POLICY "Admins full access to organization_clients"
  ON public.organization_clients FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Clients can read own org membership"
  ON public.organization_clients FOR SELECT
  USING (user_id = auth.uid());

-- ==========================================================================
-- RLS POLICIES: projects
-- ==========================================================================

CREATE POLICY "Admins full access to projects"
  ON public.projects FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Members can read own projects"
  ON public.projects FOR SELECT
  USING (public.is_project_member(id));

-- ==========================================================================
-- RLS POLICIES: project_creatives
-- ==========================================================================

CREATE POLICY "Admins full access to project_creatives"
  ON public.project_creatives FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Creatives can read own assignments"
  ON public.project_creatives FOR SELECT
  USING (user_id = auth.uid());

-- ==========================================================================
-- RLS POLICIES: client_updates
-- ==========================================================================

CREATE POLICY "Admins full access to client_updates"
  ON public.client_updates FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Creatives can read client_updates on their projects"
  ON public.client_updates FOR SELECT
  USING (public.is_project_member(project_id));

CREATE POLICY "Creatives can insert client_updates on their projects"
  ON public.client_updates FOR INSERT
  WITH CHECK (
    public.is_creative()
    AND public.is_project_member(project_id)
    AND author_id = auth.uid()
  );

CREATE POLICY "Creatives can update own client_updates"
  ON public.client_updates FOR UPDATE
  USING (
    public.is_creative()
    AND public.is_project_member(project_id)
    AND author_id = auth.uid()
  );

CREATE POLICY "Creatives can delete own client_updates"
  ON public.client_updates FOR DELETE
  USING (
    public.is_creative()
    AND public.is_project_member(project_id)
    AND author_id = auth.uid()
  );

CREATE POLICY "Clients can read published client_updates"
  ON public.client_updates FOR SELECT
  USING (
    published = true
    AND public.is_project_member(project_id)
  );

-- ==========================================================================
-- RLS POLICIES: project_files
-- ==========================================================================

CREATE POLICY "Admins full access to project_files"
  ON public.project_files FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY "Creatives can read files on their projects"
  ON public.project_files FOR SELECT
  USING (public.is_project_member(project_id));

CREATE POLICY "Creatives can upload files to their projects"
  ON public.project_files FOR INSERT
  WITH CHECK (
    public.is_creative()
    AND public.is_project_member(project_id)
    AND uploaded_by = auth.uid()
  );

CREATE POLICY "Creatives can update files on their projects"
  ON public.project_files FOR UPDATE
  USING (
    public.is_creative()
    AND public.is_project_member(project_id)
    AND uploaded_by = auth.uid()
  );

CREATE POLICY "Clients can read ready files"
  ON public.project_files FOR SELECT
  USING (
    ready_for_client = true
    AND public.is_project_member(project_id)
  );

-- ==========================================================================
-- RLS POLICIES: storage (project-files bucket)
-- ==========================================================================

CREATE POLICY "Admins full access to project-files storage"
  ON storage.objects FOR ALL
  USING (bucket_id = 'project-files' AND public.is_admin())
  WITH CHECK (bucket_id = 'project-files' AND public.is_admin());

CREATE POLICY "Project members can upload to project-files"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'project-files'
    AND (
      public.is_admin()
      OR (
        public.is_creative()
        AND public.is_project_member((string_to_array(name, '/'))[1]::uuid)
      )
    )
  );

CREATE POLICY "Project members can read project-files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'project-files'
    AND (
      public.is_admin()
      OR public.is_project_member((string_to_array(name, '/'))[1]::uuid)
    )
  );
