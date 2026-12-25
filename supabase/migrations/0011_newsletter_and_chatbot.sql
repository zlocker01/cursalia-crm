-- =============================================
-- MIGRACIÓN 0011: Newsletter y Chatbot
-- =============================================

-- Asegurar resolución de uuid_generate_v4() y gin_trgm_ops (schema extensions) al aplicar en remoto
SET search_path TO "$user", public, extensions;

-- =============================================
-- TABLA: newsletter_subscribers
-- =============================================

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT NOT NULL UNIQUE,
  subscribed_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  is_subscribed BOOLEAN DEFAULT TRUE,
  source TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para newsletter_subscribers
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_email ON public.newsletter_subscribers(email);
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_is_subscribed ON public.newsletter_subscribers(is_subscribed);

-- Trigger para actualizar updated_at en newsletter_subscribers
CREATE TRIGGER update_newsletter_subscribers_updated_at
  BEFORE UPDATE ON public.newsletter_subscribers
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- TABLA: chatbot_rules
-- =============================================

CREATE TABLE IF NOT EXISTS public.chatbot_rules (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  trigger TEXT NOT NULL,
  response TEXT NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para chatbot_rules
CREATE INDEX IF NOT EXISTS idx_chatbot_rules_user_id ON public.chatbot_rules(user_id);
CREATE INDEX IF NOT EXISTS idx_chatbot_rules_trigger ON public.chatbot_rules USING GIN (trigger gin_trgm_ops);

-- Trigger para actualizar updated_at en chatbot_rules
CREATE TRIGGER update_chatbot_rules_updated_at
  BEFORE UPDATE ON public.chatbot_rules
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- TABLA: chatbot_context
-- =============================================

CREATE TABLE IF NOT EXISTS public.chatbot_context (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  business_name TEXT,
  business_type TEXT,
  services TEXT,
  opening_hours TEXT,
  contact_info TEXT,
  faq TEXT,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE UNIQUE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para chatbot_context
CREATE INDEX IF NOT EXISTS idx_chatbot_context_user_id ON public.chatbot_context(user_id);

-- Trigger para actualizar updated_at en chatbot_context
CREATE TRIGGER update_chatbot_context_updated_at
  BEFORE UPDATE ON public.chatbot_context
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- RLS POLICIES PARA newsletter_subscribers
-- =============================================

ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

-- Permitir inserción a todos (incluyendo anónimos)
CREATE POLICY "Everyone can subscribe to newsletter"
  ON public.newsletter_subscribers
  FOR INSERT
  WITH CHECK (true);

-- Permitir lectura a usuarios autenticados
CREATE POLICY "Authenticated users can read newsletter subscribers"
  ON public.newsletter_subscribers
  FOR SELECT
  USING (auth.uid() IS NOT NULL);

-- Permitir actualización a usuarios autenticados
CREATE POLICY "Authenticated users can update newsletter subscribers"
  ON public.newsletter_subscribers
  FOR UPDATE
  USING (auth.uid() IS NOT NULL);

-- Permitir eliminación a usuarios autenticados
CREATE POLICY "Authenticated users can delete newsletter subscribers"
  ON public.newsletter_subscribers
  FOR DELETE
  USING (auth.uid() IS NOT NULL);

-- =============================================
-- RLS POLICIES PARA chatbot_rules
-- =============================================

ALTER TABLE public.chatbot_rules ENABLE ROW LEVEL SECURITY;

-- Permitir lectura a todos (para el chatbot)
CREATE POLICY "Everyone can read chatbot rules"
  ON public.chatbot_rules
  FOR SELECT
  USING (true);

-- Permitir inserción a usuarios autenticados
CREATE POLICY "Authenticated users can insert chatbot rules"
  ON public.chatbot_rules
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Permitir actualización a usuarios autenticados de sus propias reglas
CREATE POLICY "Users can update their own chatbot rules"
  ON public.chatbot_rules
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Permitir eliminación a usuarios autenticados de sus propias reglas
CREATE POLICY "Users can delete their own chatbot rules"
  ON public.chatbot_rules
  FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES PARA chatbot_context
-- =============================================

ALTER TABLE public.chatbot_context ENABLE ROW LEVEL SECURITY;

-- Permitir lectura a todos (para el chatbot)
CREATE POLICY "Everyone can read chatbot context"
  ON public.chatbot_context
  FOR SELECT
  USING (true);

-- Permitir inserción a usuarios autenticados
CREATE POLICY "Authenticated users can insert chatbot context"
  ON public.chatbot_context
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

-- Permitir actualización a usuarios autenticados de su propio contexto
CREATE POLICY "Users can update their own chatbot context"
  ON public.chatbot_context
  FOR UPDATE
  USING (auth.uid() = user_id);

-- Permitir eliminación a usuarios autenticados de su propio contexto
CREATE POLICY "Users can delete their own chatbot context"
  ON public.chatbot_context
  FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- FIN MIGRACIÓN 0011
-- =============================================
