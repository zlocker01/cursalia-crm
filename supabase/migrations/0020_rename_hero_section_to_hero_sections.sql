SET search_path TO "$user", public, extensions;

-- Alinea el nombre de la tabla de la sección hero con el resto del proyecto.
-- El código (src/data/heroSection/*) y la base de datos de producción usan
-- `hero_sections`; la migración 0010 la creaba como `hero_section` (singular).
-- Idempotente: sólo renombra si existe el nombre singular y aún no el plural.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'hero_section'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'hero_sections'
  ) THEN
    ALTER TABLE public.hero_section RENAME TO hero_sections;
  END IF;
END $$;
