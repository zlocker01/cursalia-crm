-- MIGRACIÓN 0025: estado del flujo de cancelación de clase por contacto.
--
-- El flujo "cancelar clase" es multi-turno (listar clases → elegir número →
-- confirmar), así que necesita recordar dónde va cada contacto entre mensajes.
-- En Meta Cloud API el webhook es serverless, por lo que este estado vive en
-- `chatbot_contact_state` (misma fila por user_id + contact_phone).

ALTER TABLE public.chatbot_contact_state
  ADD COLUMN IF NOT EXISTS cancel_step TEXT,
  ADD COLUMN IF NOT EXISTS cancel_client_id UUID,
  ADD COLUMN IF NOT EXISTS cancel_appointment_id UUID;
