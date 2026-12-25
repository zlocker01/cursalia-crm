-- Los textos del hero son opcionales para permitir guardar la sección
-- aunque falte el título, el subtítulo o la descripción.
ALTER TABLE public.hero_sections
  ALTER COLUMN title DROP NOT NULL,
  ALTER COLUMN subtitle DROP NOT NULL,
  ALTER COLUMN text DROP NOT NULL;
