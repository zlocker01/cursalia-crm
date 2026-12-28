-- =============================================
-- MIGRACIÓN 0026: modo "quién contesta" por chat + historial de mensajes
-- =============================================
--
-- Cada conversación (user_id + contact_phone) tiene un modo que decide quién
-- responde:
--
--   'bot'      -> el bot responde (por defecto).
--   'advisor'  -> el bot se calla; los mensajes del cliente solo se guardan y
--                 suben el contador de no leídos para que un asesor los vea.
--   'closed'   -> conversación cerrada; el bot tampoco responde.
--
-- Además se guarda el historial completo en `chatbot_messages` para que el
-- asesor pueda ver toda la conversación desde el primer mensaje.
--
-- `last_client_message_at` se usa para la regla de la ventana de 24 h de Meta:
-- solo se puede responder con texto libre dentro de las 24 h desde el último
-- mensaje del cliente.

SET search_path TO "$user", public, extensions;

-- =============================================
-- Ampliar chatbot_contact_state con modo, no leídos y marcas de tiempo
-- =============================================

ALTER TABLE public.chatbot_contact_state
  ADD COLUMN IF NOT EXISTS mode TEXT NOT NULL DEFAULT 'bot'
    CHECK (mode IN ('bot', 'advisor', 'closed')),
  ADD COLUMN IF NOT EXISTS last_client_message_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_activity_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_chatbot_contact_state_mode
  ON public.chatbot_contact_state(user_id, mode);

-- =============================================
-- TABLA: chatbot_messages (historial completo)
-- =============================================

CREATE TABLE IF NOT EXISTS public.chatbot_messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  contact_phone TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'bot', 'advisor')),
  body TEXT,
  media_url TEXT,
  meta_message_id TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_chatbot_messages_conversation
  ON public.chatbot_messages(user_id, contact_phone, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chatbot_messages_created_at
  ON public.chatbot_messages(created_at);

-- El `meta_message_id` de Meta es único por mensaje; se usa para no duplicar
-- el historial cuando Meta reintenta un webhook. (Los mensajes del bot y del
-- asesor no tienen meta_message_id y quedan fuera de este índice parcial.)
CREATE UNIQUE INDEX IF NOT EXISTS idx_chatbot_messages_meta_message_id
  ON public.chatbot_messages(meta_message_id)
  WHERE meta_message_id IS NOT NULL;

-- RLS habilitada sin policies: solo el servidor con la service role key la usa.
ALTER TABLE public.chatbot_messages ENABLE ROW LEVEL SECURITY;

-- =============================================
-- FIN MIGRACIÓN 0026
-- =============================================
