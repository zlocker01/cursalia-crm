-- =============================================
-- MIGRACIÓN 0024: Estado del asistente y deduplicación de webhooks
-- =============================================
--
-- Tres tablas para el asistente de WhatsApp en modo Meta Cloud API:
--
--   chatbot_contact_state    -> si un contacto ya recibió la bienvenida
--                               (sustituye al MemoryDB de Baileys, que en
--                               serverless no sobrevive entre peticiones).
--   chatbot_runtime_state    -> flag global "apagado para todos".
--   chatbot_processed_messages -> deduplicación de webhooks de Meta por
--                               message.id, atómica y compartida entre
--                               instancias de Vercel.
--
-- RLS habilitada sin policies: solo las usa el servidor con la service role
-- key (supabase admin). Ningún cliente debe escribir estas tablas.

SET search_path TO "$user", public, extensions;

-- =============================================
-- TABLA: chatbot_contact_state
-- =============================================

CREATE TABLE IF NOT EXISTS public.chatbot_contact_state (
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  contact_phone TEXT NOT NULL,
  has_welcomed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, contact_phone)
);

CREATE INDEX IF NOT EXISTS idx_chatbot_contact_state_user_id
  ON public.chatbot_contact_state(user_id);

DROP TRIGGER IF EXISTS update_chatbot_contact_state_updated_at
  ON public.chatbot_contact_state;
CREATE TRIGGER update_chatbot_contact_state_updated_at
  BEFORE UPDATE ON public.chatbot_contact_state
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.chatbot_contact_state ENABLE ROW LEVEL SECURITY;

-- =============================================
-- TABLA: chatbot_runtime_state
-- =============================================

CREATE TABLE IF NOT EXISTS public.chatbot_runtime_state (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  bot_off BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

DROP TRIGGER IF EXISTS update_chatbot_runtime_state_updated_at
  ON public.chatbot_runtime_state;
CREATE TRIGGER update_chatbot_runtime_state_updated_at
  BEFORE UPDATE ON public.chatbot_runtime_state
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

ALTER TABLE public.chatbot_runtime_state ENABLE ROW LEVEL SECURITY;

-- =============================================
-- TABLA: chatbot_processed_messages
-- =============================================
--
-- El claim se hace con INSERT ... ON CONFLICT DO NOTHING: de todas las
-- invocaciones que reciban el mismo webhook, solo una recibe fila y procesa.
-- `status = 'processing'` con `updated_at` reciente significa que otra
-- instancia está trabajando en él; si se vence (lease), otra instancia puede
-- "robar" el claim con un UPDATE condicional.

CREATE TABLE IF NOT EXISTS public.chatbot_processed_messages (
  message_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'done')),
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

DROP TRIGGER IF EXISTS update_chatbot_processed_messages_updated_at
  ON public.chatbot_processed_messages;
CREATE TRIGGER update_chatbot_processed_messages_updated_at
  BEFORE UPDATE ON public.chatbot_processed_messages
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Para la limpieza oportunista de filas viejas (no es imprescindible, pero
-- mantiene la tabla pequeña).
CREATE INDEX IF NOT EXISTS idx_chatbot_processed_messages_updated_at
  ON public.chatbot_processed_messages(updated_at);

ALTER TABLE public.chatbot_processed_messages ENABLE ROW LEVEL SECURITY;

-- =============================================
-- FIN MIGRACIÓN 0024
-- =============================================
