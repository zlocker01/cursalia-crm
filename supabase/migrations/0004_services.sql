-- =============================================
-- MIGRACIÓN 0004: Servicios
-- =============================================

-- =============================================
-- TABLA: services
-- =============================================

CREATE TABLE IF NOT EXISTS public.services (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  price NUMERIC(10, 2) NOT NULL,
  duration_minutes INTEGER DEFAULT 60,
  image TEXT,
  category TEXT,
  sessions_count INTEGER DEFAULT 1,
  target_audience TEXT DEFAULT 'Para todos',
  landing_page_id UUID,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para services
CREATE INDEX IF NOT EXISTS idx_services_user_id ON public.services(user_id);
CREATE INDEX IF NOT EXISTS idx_services_landing_page_id ON public.services(landing_page_id);
CREATE INDEX IF NOT EXISTS idx_services_category ON public.services(category);

-- Trigger para actualizar updated_at en services
CREATE TRIGGER update_services_updated_at
  BEFORE UPDATE ON public.services
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- RLS POLICIES PARA services
-- =============================================

ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;

-- Permitir lectura a todos (incluyendo anónimos para landing page)
CREATE POLICY "Everyone can read services"
  ON public.services
  FOR SELECT
  USING (true);

-- Permitir inserción a usuarios autenticados
CREATE POLICY "Authenticated users can insert services"
  ON public.services
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Permitir actualización a usuarios autenticados
CREATE POLICY "Authenticated users can update services"
  ON public.services
  FOR UPDATE
  USING (auth.uid() IS NOT NULL);

-- Permitir eliminación a usuarios autenticados
CREATE POLICY "Authenticated users can delete services"
  ON public.services
  FOR DELETE
  USING (auth.uid() IS NOT NULL);

-- =============================================
-- FIN MIGRACIÓN 0004
-- =============================================
