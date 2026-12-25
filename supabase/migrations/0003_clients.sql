-- =============================================
-- MIGRACIÓN 0003: Clientes
-- =============================================

-- Asegurar resolución de uuid_generate_v4() (schema extensions) al aplicar en remoto
SET search_path TO "$user", public, extensions;

-- =============================================
-- TABLA: clients
-- =============================================

CREATE TABLE IF NOT EXISTS public.clients (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  avatar TEXT,
  birthday DATE,
  notes TEXT,
  registration_date TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  is_active BOOLEAN DEFAULT TRUE,
  last_visit_date TIMESTAMPTZ,
  client_source TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para clients
CREATE INDEX IF NOT EXISTS idx_clients_user_id ON public.clients(user_id);
CREATE INDEX IF NOT EXISTS idx_clients_email ON public.clients(email);
CREATE INDEX IF NOT EXISTS idx_clients_phone ON public.clients(phone);
CREATE INDEX IF NOT EXISTS idx_clients_is_active ON public.clients(is_active);
CREATE INDEX IF NOT EXISTS idx_clients_registration_date ON public.clients(registration_date DESC);

-- Trigger para actualizar updated_at en clients
CREATE TRIGGER update_clients_updated_at
  BEFORE UPDATE ON public.clients
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- RLS POLICIES PARA clients
-- =============================================

ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;

-- Permitir lectura a usuarios autenticados
CREATE POLICY "Authenticated users can read clients"
  ON public.clients
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Permitir inserción a usuarios autenticados
CREATE POLICY "Authenticated users can insert clients"
  ON public.clients
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Permitir actualización a usuarios autenticados
CREATE POLICY "Authenticated users can update clients"
  ON public.clients
  FOR UPDATE
  USING (auth.uid() IS NOT NULL);

-- Permitir eliminación a admins
CREATE POLICY "Admins can delete clients"
  ON public.clients
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

-- =============================================
-- FIN MIGRACIÓN 0003
-- =============================================
