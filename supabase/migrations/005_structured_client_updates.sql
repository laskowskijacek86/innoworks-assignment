-- ============================================
-- Add structured fields to client_updates
-- ============================================
ALTER TABLE public.client_updates
  ADD COLUMN headline TEXT,
  ADD COLUMN body TEXT,
  ADD COLUMN status_note TEXT,
  ADD COLUMN tone_flag TEXT CHECK (tone_flag IN ('on_track', 'needs_attention', 'milestone_reached'));

-- Migrate existing content into body, drop content column
UPDATE public.client_updates SET body = content WHERE body IS NULL;

ALTER TABLE public.client_updates DROP COLUMN content;
ALTER TABLE public.client_updates ALTER COLUMN body SET NOT NULL;
