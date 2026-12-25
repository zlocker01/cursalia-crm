-- =============================================
-- MIGRACIÓN 0010: Páginas de Landing y Secciones
-- =============================================

-- Asegurar resolución de uuid_generate_v4() (schema extensions) al aplicar en remoto
SET search_path TO "$user", public, extensions;

-- =============================================
-- TABLA: landing_pages
-- =============================================

CREATE TABLE IF NOT EXISTS public.landing_pages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para landing_pages
CREATE INDEX IF NOT EXISTS idx_landing_pages_user_id ON public.landing_pages(user_id);

-- Trigger para actualizar updated_at en landing_pages
CREATE TRIGGER update_landing_pages_updated_at
  BEFORE UPDATE ON public.landing_pages
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- TABLA: hero_sections
-- =============================================

CREATE TABLE IF NOT EXISTS public.hero_sections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  landing_page_id UUID REFERENCES public.landing_pages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  subtitle TEXT,
  text TEXT,
  image TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para hero_sections
CREATE INDEX IF NOT EXISTS idx_hero_sections_user_id ON public.hero_sections(user_id);
CREATE INDEX IF NOT EXISTS idx_hero_sections_landing_page_id ON public.hero_sections(landing_page_id);

-- Trigger para actualizar updated_at en hero_sections
CREATE TRIGGER update_hero_sections_updated_at
  BEFORE UPDATE ON public.hero_sections
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- TABLA: about_sections
-- =============================================

CREATE TABLE IF NOT EXISTS public.about_sections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  landing_page_id UUID REFERENCES public.landing_pages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para about_sections
CREATE INDEX IF NOT EXISTS idx_about_sections_user_id ON public.about_sections(user_id);
CREATE INDEX IF NOT EXISTS idx_about_sections_landing_page_id ON public.about_sections(landing_page_id);

-- Trigger para actualizar updated_at en about_sections
CREATE TRIGGER update_about_sections_updated_at
  BEFORE UPDATE ON public.about_sections
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- TABLA: contact_sections
-- =============================================

CREATE TABLE IF NOT EXISTS public.contact_sections (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  landing_page_id UUID REFERENCES public.landing_pages(id) ON DELETE CASCADE,
  address TEXT,
  phone TEXT,
  email TEXT,
  facebook TEXT,
  instagram TEXT,
  tik_tok TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para contact_sections
CREATE INDEX IF NOT EXISTS idx_contact_sections_user_id ON public.contact_sections(user_id);
CREATE INDEX IF NOT EXISTS idx_contact_sections_landing_page_id ON public.contact_sections(landing_page_id);

-- Trigger para actualizar updated_at en contact_sections
CREATE TRIGGER update_contact_sections_updated_at
  BEFORE UPDATE ON public.contact_sections
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- TABLA: faq_items
-- =============================================

CREATE TABLE IF NOT EXISTS public.faq_items (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  landing_page_id UUID REFERENCES public.landing_pages(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para faq_items
CREATE INDEX IF NOT EXISTS idx_faq_items_user_id ON public.faq_items(user_id);
CREATE INDEX IF NOT EXISTS idx_faq_items_landing_page_id ON public.faq_items(landing_page_id);

-- Trigger para actualizar updated_at en faq_items
CREATE TRIGGER update_faq_items_updated_at
  BEFORE UPDATE ON public.faq_items
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- TABLA: gallery_items
-- =============================================

CREATE TABLE IF NOT EXISTS public.gallery_items (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  landing_page_id UUID REFERENCES public.landing_pages(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  image TEXT NOT NULL,
  category gallery_category DEFAULT 'Otro',
  is_before_after BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para gallery_items
CREATE INDEX IF NOT EXISTS idx_gallery_items_user_id ON public.gallery_items(user_id);
CREATE INDEX IF NOT EXISTS idx_gallery_items_landing_page_id ON public.gallery_items(landing_page_id);
CREATE INDEX IF NOT EXISTS idx_gallery_items_category ON public.gallery_items(category);

-- Trigger para actualizar updated_at en gallery_items
CREATE TRIGGER update_gallery_items_updated_at
  BEFORE UPDATE ON public.gallery_items
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- TABLA: job_banner_sections
-- =============================================

CREATE TABLE IF NOT EXISTS public.job_banner_sections (
  id BIGSERIAL PRIMARY KEY,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  landing_page_id UUID REFERENCES public.landing_pages(id) ON DELETE CASCADE,
  title TEXT,
  subtitle TEXT,
  created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Índices para job_banner_sections
CREATE INDEX IF NOT EXISTS idx_job_banner_sections_user_id ON public.job_banner_sections(user_id);
CREATE INDEX IF NOT EXISTS idx_job_banner_sections_landing_page_id ON public.job_banner_sections(landing_page_id);

-- Trigger para actualizar updated_at en job_banner_sections
CREATE TRIGGER update_job_banner_sections_updated_at
  BEFORE UPDATE ON public.job_banner_sections
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- RLS POLICIES PARA landing_pages
-- =============================================

ALTER TABLE public.landing_pages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Everyone can read landing pages"
  ON public.landing_pages
  FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can insert landing pages"
  ON public.landing_pages
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Users can update their own landing pages"
  ON public.landing_pages
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own landing pages"
  ON public.landing_pages
  FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES PARA hero_sections
-- =============================================

ALTER TABLE public.hero_sections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Everyone can read hero section"
  ON public.hero_sections
  FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can insert hero section"
  ON public.hero_sections
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Users can update their own hero section"
  ON public.hero_sections
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own hero section"
  ON public.hero_sections
  FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES PARA about_sections
-- =============================================

ALTER TABLE public.about_sections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Everyone can read about sections"
  ON public.about_sections
  FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can insert about sections"
  ON public.about_sections
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Users can update their own about sections"
  ON public.about_sections
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own about sections"
  ON public.about_sections
  FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES PARA contact_sections
-- =============================================

ALTER TABLE public.contact_sections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Everyone can read contact sections"
  ON public.contact_sections
  FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can insert contact sections"
  ON public.contact_sections
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Users can update their own contact sections"
  ON public.contact_sections
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own contact sections"
  ON public.contact_sections
  FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES PARA faq_items
-- =============================================

ALTER TABLE public.faq_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Everyone can read faq items"
  ON public.faq_items
  FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can insert faq items"
  ON public.faq_items
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Users can update their own faq items"
  ON public.faq_items
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own faq items"
  ON public.faq_items
  FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES PARA gallery_items
-- =============================================

ALTER TABLE public.gallery_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Everyone can read gallery items"
  ON public.gallery_items
  FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can insert gallery items"
  ON public.gallery_items
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Users can update their own gallery items"
  ON public.gallery_items
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own gallery items"
  ON public.gallery_items
  FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- RLS POLICIES PARA job_banner_sections
-- =============================================

ALTER TABLE public.job_banner_sections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Everyone can read job banner sections"
  ON public.job_banner_sections
  FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can insert job banner sections"
  ON public.job_banner_sections
  FOR INSERT
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Users can update their own job banner sections"
  ON public.job_banner_sections
  FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own job banner sections"
  ON public.job_banner_sections
  FOR DELETE
  USING (auth.uid() = user_id);

-- =============================================
-- FIN MIGRACIÓN 0010
-- =============================================
