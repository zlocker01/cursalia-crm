-- =============================================
-- MIGRACIÓN 0008: Inventario
-- =============================================

-- =============================================
-- TABLA: inventory
-- =============================================

CREATE TABLE IF NOT EXISTS public.inventory (
  id BIGSERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT,
  description TEXT,
  item_type inventory_item_type NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,
  unit TEXT,
  minimum_stock INTEGER DEFAULT 0,
  expiration_date DATE,
  batch_number TEXT,
  supplier TEXT,
  unit_cost NUMERIC(10, 2),
  estimated_price NUMERIC(10, 2),
  location TEXT,
  status inventory_item_status DEFAULT 'available',
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para inventory
CREATE INDEX IF NOT EXISTS idx_inventory_item_type ON public.inventory(item_type);
CREATE INDEX IF NOT EXISTS idx_inventory_status ON public.inventory(status);
CREATE INDEX IF NOT EXISTS idx_inventory_category ON public.inventory(category);
CREATE INDEX IF NOT EXISTS idx_inventory_expiration_date ON public.inventory(expiration_date);

-- Trigger para actualizar updated_at en inventory
CREATE TRIGGER update_inventory_updated_at
  BEFORE UPDATE ON public.inventory
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- RLS POLICIES PARA inventory
-- =============================================

ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;

-- Permitir lectura a usuarios autenticados
CREATE POLICY "Authenticated users can read inventory"
  ON public.inventory
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Permitir inserción a usuarios autenticados
CREATE POLICY "Authenticated users can insert inventory"
  ON public.inventory
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Permitir actualización a usuarios autenticados
CREATE POLICY "Authenticated users can update inventory"
  ON public.inventory
  FOR UPDATE
  USING (auth.uid() IS NOT NULL);

-- Permitir eliminación a usuarios autenticados
CREATE POLICY "Authenticated users can delete inventory"
  ON public.inventory
  FOR DELETE
  USING (auth.uid() IS NOT NULL);

-- =============================================
-- FIN MIGRACIÓN 0008
-- =============================================
