-- ============================================
-- Project status enum
-- ============================================
CREATE TYPE public.project_status AS ENUM ('draft', 'in_progress', 'review', 'completed');

-- ============================================
-- Projects table
-- ============================================
CREATE TABLE public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  client_org TEXT,
  description TEXT,
  status public.project_status NOT NULL DEFAULT 'draft',
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- ============================================
-- Project members (join table)
-- ============================================
CREATE TABLE public.project_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  role public.user_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(project_id, user_id)
);

ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

-- ============================================
-- Project notes (raw + polished)
-- ============================================
CREATE TABLE public.project_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  raw_note TEXT NOT NULL,
  polished_note TEXT,
  published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.project_notes ENABLE ROW LEVEL SECURITY;

-- ============================================
-- Project files (deliverables)
-- ============================================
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

-- ============================================
-- Helper: check if user is a member of a project
-- ============================================
CREATE OR REPLACE FUNCTION public.is_project_member(p_project_id UUID)
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.project_members
    WHERE project_id = p_project_id AND user_id = auth.uid()
  );
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

-- ============================================
-- RLS Policies: projects
-- ============================================

-- Admin: full access
CREATE POLICY "Admins full access to projects"
  ON public.projects FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Members can read projects they belong to
CREATE POLICY "Members can read own projects"
  ON public.projects FOR SELECT
  USING (public.is_project_member(id));

-- ============================================
-- RLS Policies: project_members
-- ============================================

-- Admin: full access
CREATE POLICY "Admins full access to project_members"
  ON public.project_members FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Members can read their own memberships
CREATE POLICY "Members can read own memberships"
  ON public.project_members FOR SELECT
  USING (user_id = auth.uid());

-- ============================================
-- RLS Policies: project_notes
-- ============================================

-- Admin: full access
CREATE POLICY "Admins full access to project_notes"
  ON public.project_notes FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Creatives: read/insert/update notes on their projects
CREATE POLICY "Creatives can read notes on their projects"
  ON public.project_notes FOR SELECT
  USING (public.is_project_member(project_id));

CREATE POLICY "Creatives can insert notes on their projects"
  ON public.project_notes FOR INSERT
  WITH CHECK (
    public.is_project_member(project_id)
    AND author_id = auth.uid()
  );

CREATE POLICY "Creatives can update own notes"
  ON public.project_notes FOR UPDATE
  USING (author_id = auth.uid());

-- Clients: read only published notes on their projects
CREATE POLICY "Clients can read published notes"
  ON public.project_notes FOR SELECT
  USING (
    published = true
    AND public.is_project_member(project_id)
  );

-- ============================================
-- RLS Policies: project_files
-- ============================================

-- Admin: full access
CREATE POLICY "Admins full access to project_files"
  ON public.project_files FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Creatives: read/insert/update files on their projects
CREATE POLICY "Creatives can read files on their projects"
  ON public.project_files FOR SELECT
  USING (public.is_project_member(project_id));

CREATE POLICY "Creatives can upload files to their projects"
  ON public.project_files FOR INSERT
  WITH CHECK (
    public.is_project_member(project_id)
    AND uploaded_by = auth.uid()
  );

CREATE POLICY "Creatives can update files on their projects"
  ON public.project_files FOR UPDATE
  USING (
    public.is_project_member(project_id)
    AND uploaded_by = auth.uid()
  );

-- Clients: read only ready files on their projects
CREATE POLICY "Clients can read ready files"
  ON public.project_files FOR SELECT
  USING (
    ready_for_client = true
    AND public.is_project_member(project_id)
  );

-- ============================================
-- Storage bucket for project files
-- ============================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('project-files', 'project-files', false)
ON CONFLICT (id) DO NOTHING;

-- Storage policies
CREATE POLICY "Admins full access to project-files storage"
  ON storage.objects FOR ALL
  USING (bucket_id = 'project-files' AND public.is_admin())
  WITH CHECK (bucket_id = 'project-files' AND public.is_admin());

CREATE POLICY "Authenticated users can upload to project-files"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'project-files'
    AND auth.uid() IS NOT NULL
  );

CREATE POLICY "Authenticated users can read project-files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'project-files'
    AND auth.uid() IS NOT NULL
  );
