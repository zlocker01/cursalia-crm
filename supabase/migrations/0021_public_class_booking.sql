-- =============================================
-- MIGRACIÓN 0021: Reserva pública de clases
-- =============================================
-- Permite que un visitante reserve una clase ya creada en la agenda.
--
-- Modelo del destino: cada fila de `appointments` es una clase/horario
-- (creada por el admin SIN cliente, ver AppointmentForm) que admite UNA
-- sola persona (su `client_id`). Reservar = vincular el cliente a esa
-- clase. La operación se hace en una única función RPC con bloqueo de
-- fila para evitar dobles reservas y conflictos entre solicitudes
-- simultáneas.
--
-- Migración ADITIVA: no elimina tablas ni sobrescribe datos.
-- =============================================

SET search_path TO "$user", public, extensions;

-- =============================================
-- ÍNDICE PARA LA CONSULTA PÚBLICA DE AGENDA
-- =============================================
-- La agenda pública filtra por propietario + fecha de inicio de clases
-- futuras. Un índice compuesto evita el escaneo secuencial.
CREATE INDEX IF NOT EXISTS idx_appointments_user_start_datetime
  ON public.appointments(user_id, start_datetime);

-- =============================================
-- FUNCIÓN RPC: BOOK_CLASS_SESSION
-- =============================================
-- Reserva una clase de forma ATÓMICA:
--   1. Bloquea la fila de la clase (FOR UPDATE) para serializar reservas.
--   2. Re-consulta en el servidor estado, fecha y disponibilidad
--      (no confía en lo enviado por el navegador).
--   3. Busca o crea el cliente (por email/teléfono) dentro del propietario.
--   4. Vincula el cliente a la clase.
--
-- Es SECURITY DEFINER para poder escribir en `clients`/`appointments`
-- aunque el llamador no tenga RLS. El acceso público se media por la API
-- (service_role); no se exponen permisos a anon.
--
-- Códigos de error:
--   P0002 -> la clase no existe
--   P0003 -> el horario ya fue reservado
--   P0004 -> la clase ya no está disponible (cancelada o pasada)
--   22023 -> datos de entrada inválidos
-- =============================================
CREATE OR REPLACE FUNCTION public.book_class_session(
  p_appointment_id uuid,
  p_name text,
  p_email text DEFAULT NULL,
  p_phone text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_appt public.appointments%ROWTYPE;
  v_client public.clients%ROWTYPE;
  v_name text := NULLIF(btrim(coalesce(p_name, '')), '');
  v_email text := NULLIF(lower(btrim(coalesce(p_email, ''))), '');
  v_phone text := NULLIF(btrim(coalesce(p_phone, '')), '');
  v_note text := NULLIF(btrim(coalesce(p_notes, '')), '');
BEGIN
  IF p_appointment_id IS NULL THEN
    RAISE EXCEPTION 'Clase no especificada.' USING errcode = '22023';
  END IF;

  IF v_name IS NULL THEN
    RAISE EXCEPTION 'El nombre es obligatorio.' USING errcode = '22023';
  END IF;

  IF v_email IS NULL AND v_phone IS NULL THEN
    RAISE EXCEPTION 'Se requiere un email o teléfono de contacto.'
      USING errcode = '22023';
  END IF;

  -- 1. Bloquear la clase para serializar reservas simultáneas
  SELECT * INTO v_appt
  FROM public.appointments
  WHERE id = p_appointment_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'La clase seleccionada no existe.' USING errcode = 'P0002';
  END IF;

  -- 2. Validar estado y disponibilidad (fuente de verdad en el servidor)
  IF v_appt.status = 'Cancelada' OR v_appt.start_datetime <= now() THEN
    RAISE EXCEPTION 'La clase ya no está disponible.'
      USING errcode = 'P0004';
  END IF;

  IF v_appt.client_id IS NOT NULL THEN
    RAISE EXCEPTION 'Ese horario ya fue reservado. Elige otro horario.'
      USING errcode = 'P0003';
  END IF;

  -- 3. Buscar cliente existente por email o teléfono (mismo propietario)
  SELECT * INTO v_client
  FROM public.clients c
  WHERE c.user_id IS NOT DISTINCT FROM v_appt.user_id
    AND (
      (v_email IS NOT NULL AND lower(c.email) = v_email)
      OR (v_phone IS NOT NULL AND c.phone = v_phone)
    )
  ORDER BY
    CASE WHEN v_email IS NOT NULL AND lower(c.email) = v_email THEN 0 ELSE 1 END
  LIMIT 1;

  IF FOUND THEN
    -- Completar campos vacíos del cliente existente
    UPDATE public.clients
    SET email = coalesce(NULLIF(email, ''), v_email),
        phone = coalesce(NULLIF(phone, ''), v_phone),
        name  = CASE WHEN coalesce(btrim(name), '') = '' THEN v_name ELSE name END,
        user_id = coalesce(user_id, v_appt.user_id),
        updated_at = now()
    WHERE id = v_client.id
    RETURNING * INTO v_client;
  ELSE
    INSERT INTO public.clients (name, email, phone, notes, user_id, client_source, is_active)
    VALUES (
      v_name,
      v_email,
      v_phone,
      CASE WHEN v_note IS NOT NULL THEN 'Reserva web: ' || v_note ELSE 'Reserva web' END,
      v_appt.user_id,
      'web',
      true
    )
    RETURNING * INTO v_client;
  END IF;

  -- 4. Vincular el cliente a la clase
  UPDATE public.appointments
  SET client_id = v_client.id,
      updated_at = now()
  WHERE id = v_appt.id
  RETURNING * INTO v_appt;

  RETURN jsonb_build_object(
    'appointment', to_jsonb(v_appt),
    'client', jsonb_build_object('id', v_client.id)
  );
END;
$$;

COMMENT ON FUNCTION public.book_class_session(uuid, text, text, text, text)
  IS 'Reserva pública de una clase: valida disponibilidad, crea/encuentra el cliente y lo vincula de forma atómica.';

-- =============================================
-- PERMISOS
-- =============================================
-- No exponer la función a anon/public: el flujo público pasa por la API
-- (service_role). Se revoca el permiso por defecto y se concede solo a
-- service_role.
REVOKE ALL ON FUNCTION public.book_class_session(uuid, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.book_class_session(uuid, text, text, text, text) TO service_role;

-- =============================================
-- RLS
-- =============================================
-- Se mantienen las políticas existentes (solo usuarios autenticados).
-- La lectura pública de la agenda (sin datos de clientes) y la reserva se
-- realizan a través de las rutas de API con service_role, por lo que no se
-- añaden políticas públicas permisivas.
-- =============================================
