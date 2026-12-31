-- =============================================
-- MIGRACIÓN 0028: tabla chatbot_webhook_debug
-- =============================================
-- Sincronizada con el proyecto global de Supabase cursalia-crm
-- Migración remota: 20261227032151 chatbot_webhook_debug

SET search_path TO "$user", public, extensions;

CREATE SEQUENCE IF NOT EXISTS public.chatbot_webhook_debug_id_seq;

CREATE TABLE IF NOT EXISTS public.chatbot_webhook_debug (
    id bigint NOT NULL DEFAULT nextval('public.chatbot_webhook_debug_id_seq'),
    received_at timestamp with time zone NOT NULL DEFAULT now(),
    payload_object text,
    entry_count integer,
    change_fields text[],
    msg_count integer,
    configured_phone_number_id text,
    payload_phone_number_ids text[],
    detail text,
    CONSTRAINT chatbot_webhook_debug_pkey PRIMARY KEY (id)
);

-- =============================================
-- FIN MIGRACIÓN 0028
-- =============================================
