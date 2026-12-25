-- =============================================
-- MIGRACIÓN 0007: Citas
-- =============================================

-- Asegurar resolución de uuid_generate_v4() (schema extensions) al aplicar en remoto
SET search_path TO "$user", public, extensions;

-- =============================================
-- TABLA: appointments
-- =============================================

CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  client_id UUID REFERENCES public.clients(id) ON DELETE CASCADE,
  service_id BIGINT REFERENCES public.services(id) ON DELETE SET NULL,
  promotion_id BIGINT REFERENCES public.promotions(id) ON DELETE SET NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  start_datetime TIMESTAMPTZ NOT NULL,
  end_datetime TIMESTAMPTZ NOT NULL,
  status appointment_status DEFAULT 'Confirmada',
  notes TEXT,
  date DATE NOT NULL,
  actual_duration_minutes INTEGER,
  price_charged NUMERIC(10, 2) DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para appointments
CREATE INDEX IF NOT EXISTS idx_appointments_client_id ON public.appointments(client_id);
CREATE INDEX IF NOT EXISTS idx_appointments_service_id ON public.appointments(service_id);
CREATE INDEX IF NOT EXISTS idx_appointments_promotion_id ON public.appointments(promotion_id);
CREATE INDEX IF NOT EXISTS idx_appointments_user_id ON public.appointments(user_id);
CREATE INDEX IF NOT EXISTS idx_appointments_start_datetime ON public.appointments(start_datetime);
CREATE INDEX IF NOT EXISTS idx_appointments_date ON public.appointments(date);
CREATE INDEX IF NOT EXISTS idx_appointments_status ON public.appointments(status);
CREATE INDEX IF NOT EXISTS idx_appointments_date_status ON public.appointments(date, status);

-- Trigger para actualizar updated_at en appointments
CREATE TRIGGER update_appointments_updated_at
  BEFORE UPDATE ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- FUNCIÓN PARA ACTUALIZAR last_visit_date DE CLIENTE
-- =============================================

CREATE OR REPLACE FUNCTION update_client_last_visit()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'Completada' THEN
    UPDATE public.clients
    SET last_visit_date = NEW.start_datetime
    WHERE id = NEW.client_id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Trigger para actualizar last_visit_date cuando una cita se completa
CREATE TRIGGER on_appointment_completed
  AFTER UPDATE ON public.appointments
  FOR EACH ROW
  WHEN (OLD.status <> 'Completada' AND NEW.status = 'Completada')
  EXECUTE FUNCTION update_client_last_visit();

-- =============================================
-- RLS POLICIES PARA appointments
-- =============================================

ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

-- Permitir lectura a usuarios autenticados
CREATE POLICY "Authenticated users can read appointments"
  ON public.appointments
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Permitir inserción a usuarios autenticados
CREATE POLICY "Authenticated users can insert appointments"
  ON public.appointments
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Permitir actualización a usuarios autenticados
CREATE POLICY "Authenticated users can update appointments"
  ON public.appointments
  FOR UPDATE
  USING (auth.uid() IS NOT NULL);

-- Permitir eliminación a usuarios autenticados
CREATE POLICY "Authenticated users can delete appointments"
  ON public.appointments
  FOR DELETE
  USING (auth.uid() IS NOT NULL);

-- =============================================
-- FIN MIGRACIÓN 0007
-- =============================================
