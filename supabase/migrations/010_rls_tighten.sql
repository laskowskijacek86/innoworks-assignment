-- Migration 010: Tighten RLS policies
-- Fixes: clients can write client_updates/project_files via browser client,
--        storage policies too permissive (any authenticated user can read/upload all files)

-- Step 1: Create is_creative() helper (SECURITY DEFINER to avoid RLS recursion)
CREATE OR REPLACE FUNCTION public.is_creative()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'creative'
  );
$$ LANGUAGE sql SECURITY DEFINER SET search_path = public;

-- Step 2: Fix client_updates write policies — require is_creative()

DROP POLICY "Creatives can insert client_updates on their projects" ON public.client_updates;
CREATE POLICY "Creatives can insert client_updates on their projects" ON public.client_updates
  FOR INSERT WITH CHECK (
    public.is_creative()
    AND public.is_project_member(project_id)
    AND author_id = auth.uid()
  );

DROP POLICY "Creatives can update own client_updates" ON public.client_updates;
CREATE POLICY "Creatives can update own client_updates" ON public.client_updates
  FOR UPDATE USING (
    public.is_creative()
    AND public.is_project_member(project_id)
    AND author_id = auth.uid()
  );

DROP POLICY "Creatives can delete own client_updates" ON public.client_updates;
CREATE POLICY "Creatives can delete own client_updates" ON public.client_updates
  FOR DELETE USING (
    public.is_creative()
    AND public.is_project_member(project_id)
    AND author_id = auth.uid()
  );

-- Step 3: Fix project_files write policies — require is_creative()

DROP POLICY "Creatives can upload files to their projects" ON public.project_files;
CREATE POLICY "Creatives can upload files to their projects" ON public.project_files
  FOR INSERT WITH CHECK (
    public.is_creative()
    AND public.is_project_member(project_id)
    AND uploaded_by = auth.uid()
  );

DROP POLICY "Creatives can update files on their projects" ON public.project_files;
CREATE POLICY "Creatives can update files on their projects" ON public.project_files
  FOR UPDATE USING (
    public.is_creative()
    AND public.is_project_member(project_id)
    AND uploaded_by = auth.uid()
  );

-- Step 4: Fix storage policies — scope to project membership

DROP POLICY "Authenticated users can upload to project-files" ON storage.objects;
DROP POLICY "Authenticated users can read project-files" ON storage.objects;

-- Creatives/admins can upload to projects they belong to
CREATE POLICY "Project members can upload to project-files" ON storage.objects
  FOR INSERT WITH CHECK (
    bucket_id = 'project-files'
    AND (
      public.is_admin()
      OR (
        public.is_creative()
        AND public.is_project_member((string_to_array(name, '/'))[1]::uuid)
      )
    )
  );

-- Members can read files from their projects (admins, creatives, and clients)
CREATE POLICY "Project members can read project-files" ON storage.objects
  FOR SELECT USING (
    bucket_id = 'project-files'
    AND (
      public.is_admin()
      OR public.is_project_member((string_to_array(name, '/'))[1]::uuid)
    )
  );
