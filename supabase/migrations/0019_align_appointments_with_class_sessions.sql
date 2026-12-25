-- =============================================
-- MIGRACIÓN 0019: Alinear `appointments` con `class_sessions`
-- =============================================
-- Deja la tabla `appointments` equivalente a `class_sessions` del CRM
-- origen (tigre fitness): `client_id` opcional, `status` con default y
-- check, `created_at`, claves foráneas ON DELETE SET NULL e índices.
--
-- Además elimina el trigger `set_appointments_date`, que referenciaba una
-- columna `date` que no existe en la tabla real (provocaba error en cada
-- INSERT). La fecha ya no es una columna: se deriva de `start_datetime`.
-- =============================================

SET search_path TO "$user", public, extensions;

-- 0. Eliminar la columna `date` si existe (la fecha se deriva de
--    `start_datetime`). Cubre bases creadas con la migración 0007, donde
--    `date` era NOT NULL y rompía cada INSERT.
ALTER TABLE public.appointments DROP COLUMN IF EXISTS date;

-- 1. client_id opcional (una clase puede no tener cliente asignado)
ALTER TABLE public.appointments ALTER COLUMN client_id DROP NOT NULL;

-- 2. FK client_id ON DELETE SET NULL (igual que class_sessions)
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_client_id_fkey;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_client_id_fkey
  FOREIGN KEY (client_id) REFERENCES public.clients(id) ON DELETE SET NULL;

-- 3. FK service_id ON DELETE SET NULL (faltaba en remoto)
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_service_id_fkey;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_service_id_fkey
  FOREIGN KEY (service_id) REFERENCES public.services(id) ON DELETE SET NULL;

-- 4. start_datetime / end_datetime obligatorios (igual que class_sessions)
ALTER TABLE public.appointments ALTER COLUMN start_datetime SET NOT NULL;
ALTER TABLE public.appointments ALTER COLUMN end_datetime SET NOT NULL;

-- 5. created_at (igual que class_sessions)
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 6. status con default y check (igual que class_sessions)
--    Convertimos primero a texto, porque la migración 0007 definió la
--    columna como enum `appointment_status`; el check compara contra texto.
--    El trigger `on_appointment_completed` (migración 0012) depende del tipo
--    enum de `status`, por lo que Postgres no permite alterar el tipo hasta
--    eliminarlo. Su condición usa 'Completada', valor que el nuevo dominio
--    de `status` ya no admite, así que queda inalcanzable y no se recrea.
ALTER TABLE public.appointments ALTER COLUMN status DROP DEFAULT;
DROP TRIGGER IF EXISTS on_appointment_completed ON public.appointments;
ALTER TABLE public.appointments
  ALTER COLUMN status TYPE text USING status::text;
ALTER TABLE public.appointments ALTER COLUMN status SET DEFAULT 'Confirmada';
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_status_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_status_check
  CHECK (status = ANY (ARRAY['Confirmada','Cancelada','Proceso']::text[]));

-- 7. Índices equivalentes a class_sessions
CREATE INDEX IF NOT EXISTS appointments_start_datetime_idx
  ON public.appointments (start_datetime);
CREATE INDEX IF NOT EXISTS appointments_client_id_idx
  ON public.appointments (client_id);

-- 8. Eliminar trigger/función de `date` (la tabla no tiene columna `date`)
DROP TRIGGER IF EXISTS set_appointments_date ON public.appointments;
DROP FUNCTION IF EXISTS public.set_appointment_date();
