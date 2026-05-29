ALTER TABLE public.gallery_items
  ALTER COLUMN category TYPE text
  USING category::text;

ALTER TABLE public.gallery_items
  ALTER COLUMN category SET DEFAULT 'Otro';

DROP INDEX IF EXISTS public.idx_gallery_items_category;
CREATE INDEX IF NOT EXISTS idx_gallery_items_category
  ON public.gallery_items(category);
