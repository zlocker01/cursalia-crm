-- =============================================
-- MIGRACIÓN 0018: Soporte de agenda de clases
-- =============================================
-- Evoluciona la tabla `appointments` (equivalente a `class_sessions`
-- del proyecto origen) para soportar series de clases recurrentes.
--
-- Es una migración ADITIVA: no elimina tablas ni sobrescribe datos.
-- Reutiliza las tablas `clients`, `services`, `promotions` y `users`
-- ya existentes en el proyecto destino.
-- =============================================

SET search_path TO "$user", public, extensions;

-- =============================================
-- COLUMNAS NUEVAS
-- =============================================

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS series_id TEXT,
  ADD COLUMN IF NOT EXISTS appointment_source TEXT;

COMMENT ON COLUMN public.appointments.series_id
  IS 'Identificador de la serie de clases recurrentes. NULL si es una clase única.';
COMMENT ON COLUMN public.appointments.appointment_source
  IS 'Origen de la clase: rol del usuario (admin/employee) o "web".';

-- Índice para agrupar/editar/eliminar series completas
CREATE INDEX IF NOT EXISTS idx_appointments_series_id
  ON public.appointments(series_id);

-- =============================================
-- DERIVAR `date` DESDE `start_datetime`
-- =============================================
-- `date` es NOT NULL. Las inserciones de series calculan aquí su valor
-- para mantener una única fuente de verdad (start_datetime en UTC).
-- El trigger corre ANTES de comprobar las restricciones NOT NULL, por lo
-- que basta con no enviar `date` desde la API en los inserts de series.
CREATE OR REPLACE FUNCTION public.set_appointment_date()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.start_datetime IS NOT NULL THEN
    NEW.date := (NEW.start_datetime AT TIME ZONE 'UTC')::date;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_appointments_date ON public.appointments;
CREATE TRIGGER set_appointments_date
  BEFORE INSERT OR UPDATE ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.set_appointment_date();

-- =============================================
-- RLS
-- =============================================
-- Se conservan las políticas existentes de la migración 0007
-- (lectura/inserción/actualización/eliminación para usuarios autenticados).
-- No se añaden ni modifican políticas para no alterar las reglas del destino.
-- =============================================
