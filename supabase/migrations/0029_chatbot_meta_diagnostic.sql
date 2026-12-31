-- =============================================
-- MIGRACIÓN 0029: tabla chatbot_meta_diagnostic
-- =============================================
-- Sincronizada con el proyecto global de Supabase cursalia-crm
-- Migración remota: 20261227033106 chatbot_meta_diagnostic

SET search_path TO "$user", public, extensions;

CREATE SEQUENCE IF NOT EXISTS public.chatbot_meta_diagnostic_id_seq;

CREATE TABLE IF NOT EXISTS public.chatbot_meta_diagnostic (
    id bigint NOT NULL DEFAULT nextval('public.chatbot_meta_diagnostic_id_seq'),
    created_at timestamp with time zone NOT NULL DEFAULT now(),
    phone_number_id text,
    result jsonb,
    CONSTRAINT chatbot_meta_diagnostic_pkey PRIMARY KEY (id)
);

-- =============================================
-- FIN MIGRACIÓN 0029
-- =============================================
