-- =============================================
-- MIGRACIÓN 0005: Promociones
-- =============================================

-- =============================================
-- TABLA: promotions
-- =============================================

CREATE TABLE IF NOT EXISTS public.promotions (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  image TEXT,
  price NUMERIC(10, 2) NOT NULL,
  discount_price NUMERIC(10, 2) NOT NULL,
  valid_until TIMESTAMPTZ,
  landing_page_id UUID,
  duration_minutes INTEGER DEFAULT 60,
  category TEXT,
  sessions_count INTEGER DEFAULT 1,
  target_audience TEXT DEFAULT 'Para todos',
  active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para promotions
CREATE INDEX IF NOT EXISTS idx_promotions_user_id ON public.promotions(user_id);
CREATE INDEX IF NOT EXISTS idx_promotions_landing_page_id ON public.promotions(landing_page_id);
CREATE INDEX IF NOT EXISTS idx_promotions_active ON public.promotions(active);
CREATE INDEX IF NOT EXISTS idx_promotions_valid_until ON public.promotions(valid_until);

-- Trigger para actualizar updated_at en promotions
CREATE TRIGGER update_promotions_updated_at
  BEFORE UPDATE ON public.promotions
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- RLS POLICIES PARA promotions
-- =============================================

ALTER TABLE public.promotions ENABLE ROW LEVEL SECURITY;

-- Permitir lectura a todos (incluyendo anónimos para landing page)
CREATE POLICY "Everyone can read promotions"
  ON public.promotions
  FOR SELECT
  USING (true);

-- Permitir inserción a usuarios autenticados
CREATE POLICY "Authenticated users can insert promotions"
  ON public.promotions
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Permitir actualización a usuarios autenticados
CREATE POLICY "Authenticated users can update promotions"
  ON public.promotions
  FOR UPDATE
  USING (auth.uid() IS NOT NULL);

-- Permitir eliminación a usuarios autenticados
CREATE POLICY "Authenticated users can delete promotions"
  ON public.promotions
  FOR DELETE
  USING (auth.uid() IS NOT NULL);

-- =============================================
-- FIN MIGRACIÓN 0005
-- =============================================
