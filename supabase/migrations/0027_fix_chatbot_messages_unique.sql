-- =============================================
-- MIGRACIÓN 0027: arreglar el dedup del historial de chat
-- =============================================
--
-- La migración 0026 creó un índice único PARCIAL sobre `meta_message_id`
-- (`WHERE meta_message_id IS NOT NULL`). Postgres NO deja usar `ON CONFLICT`
-- contra un índice parcial, así que el `upsert` de `appendMessage` fallaba con
-- "there is no unique or exclusion constraint matching the ON CONFLICT
-- specification". Como en modo bot ese guardado es mejor-esfuerzo, los mensajes
-- del cliente (inbound) se descartaban en silencio y nunca aparecían en el
-- historial.
--
-- Un índice único COMPLETO es seguro aquí: los mensajes del bot y del asesor
-- tienen `meta_message_id = NULL`, y Postgres permite múltiples NULL en un
-- índice único (NULL != NULL). Solo se deduplica cuando hay un id real de Meta.

SET search_path TO "$user", public, extensions;

DROP INDEX IF EXISTS public.idx_chatbot_messages_meta_message_id;

CREATE UNIQUE INDEX IF NOT EXISTS idx_chatbot_messages_meta_message_id
  ON public.chatbot_messages(meta_message_id);

-- =============================================
-- FIN MIGRACIÓN 0027
-- =============================================
