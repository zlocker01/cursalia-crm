-- =============================================
-- MIGRACIÓN 0006: Empleados
-- =============================================

-- Asegurar resolución de uuid_generate_v4() (schema extensions) al aplicar en remoto
SET search_path TO "$user", public, extensions;

-- =============================================
-- TABLA: employees
-- =============================================

CREATE TABLE IF NOT EXISTS public.employees (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  image TEXT,
  name TEXT NOT NULL,
  position TEXT NOT NULL,
  experience TEXT,
  skills TEXT[] DEFAULT '{}',
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para employees
CREATE INDEX IF NOT EXISTS idx_employees_user_id ON public.employees(user_id);
CREATE INDEX IF NOT EXISTS idx_employees_position ON public.employees(position);

-- Trigger para actualizar updated_at en employees
CREATE TRIGGER update_employees_updated_at
  BEFORE UPDATE ON public.employees
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- RLS POLICIES PARA employees
-- =============================================

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

-- Permitir lectura a todos (incluyendo anónimos para landing page)
CREATE POLICY "Everyone can read employees"
  ON public.employees
  FOR SELECT
  USING (true);

-- Permitir inserción a usuarios autenticados
CREATE POLICY "Authenticated users can insert employees"
  ON public.employees
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Permitir actualización a usuarios autenticados
CREATE POLICY "Authenticated users can update employees"
  ON public.employees
  FOR UPDATE
  USING (auth.uid() IS NOT NULL);

-- Permitir eliminación a usuarios autenticados
CREATE POLICY "Authenticated users can delete employees"
  ON public.employees
  FOR DELETE
  USING (auth.uid() IS NOT NULL);

-- =============================================
-- FIN MIGRACIÓN 0006
-- =============================================
