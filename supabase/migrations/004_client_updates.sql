-- ============================================
-- Client updates table (separated from project_notes)
-- ============================================
CREATE TABLE public.client_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  note_id UUID REFERENCES public.project_notes(id) ON DELETE SET NULL,
  author_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  published BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.client_updates ENABLE ROW LEVEL SECURITY;

-- ============================================
-- Migrate existing polished notes to client_updates
-- ============================================
INSERT INTO public.client_updates (project_id, note_id, author_id, content, published, created_at, updated_at)
SELECT project_id, id, author_id, polished_note, published, updated_at, updated_at
FROM public.project_notes
WHERE polished_note IS NOT NULL;

-- ============================================
-- Drop old RLS policy that references published column
-- ============================================
DROP POLICY IF EXISTS "Clients can read published notes" ON public.project_notes;

-- ============================================
-- Drop polished_note and published columns from project_notes
-- ============================================
ALTER TABLE public.project_notes DROP COLUMN polished_note;
ALTER TABLE public.project_notes DROP COLUMN published;

-- ============================================
-- RLS Policies: client_updates
-- ============================================

-- Admin: full access
CREATE POLICY "Admins full access to client_updates"
  ON public.client_updates FOR ALL
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Creatives: full CRUD on their projects
CREATE POLICY "Creatives can read client_updates on their projects"
  ON public.client_updates FOR SELECT
  USING (public.is_project_member(project_id));

CREATE POLICY "Creatives can insert client_updates on their projects"
  ON public.client_updates FOR INSERT
  WITH CHECK (
    public.is_project_member(project_id)
    AND author_id = auth.uid()
  );

CREATE POLICY "Creatives can update own client_updates"
  ON public.client_updates FOR UPDATE
  USING (
    public.is_project_member(project_id)
    AND author_id = auth.uid()
  );

CREATE POLICY "Creatives can delete own client_updates"
  ON public.client_updates FOR DELETE
  USING (
    public.is_project_member(project_id)
    AND author_id = auth.uid()
  );

-- Clients: read only published updates on their projects
CREATE POLICY "Clients can read published client_updates"
  ON public.client_updates FOR SELECT
  USING (
    published = true
    AND public.is_project_member(project_id)
  );

-- ============================================
-- Add DELETE policy for creatives on project_notes
-- ============================================
CREATE POLICY "Creatives can delete own notes"
  ON public.project_notes FOR DELETE
  USING (
    public.is_project_member(project_id)
    AND author_id = auth.uid()
  );
