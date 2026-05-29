ALTER TABLE public.gallery_items
  ALTER COLUMN title DROP NOT NULL;

ALTER TABLE public.gallery_items
  ALTER COLUMN title SET DEFAULT '';

UPDATE public.gallery_items
SET title = ''
WHERE title IS NULL;
