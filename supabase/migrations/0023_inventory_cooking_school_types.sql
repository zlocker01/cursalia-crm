-- Migración 0023: tipos de inventario propios de una escuela de cocina
-- Reemplaza los tipos orientados a clínica por ingredientes, utensilios,
-- equipos y productos de limpieza. Mantiene compatibilidad con datos previos.

ALTER TYPE inventory_item_type RENAME TO inventory_item_type_old;

CREATE TYPE inventory_item_type AS ENUM (
  'ingredient',
  'utensil',
  'equipment',
  'cleaning'
);

ALTER TABLE public.inventory
  ALTER COLUMN item_type TYPE inventory_item_type
  USING (
    CASE item_type::text
      WHEN 'consumable' THEN 'ingredient'
      WHEN 'instrument' THEN 'utensil'
      WHEN 'equipment' THEN 'equipment'
      WHEN 'medication' THEN 'cleaning'
      ELSE 'ingredient'
    END
  )::inventory_item_type;

DROP TYPE inventory_item_type_old;
