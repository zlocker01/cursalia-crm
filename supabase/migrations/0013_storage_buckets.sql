-- =============================================
-- MIGRACIÓN 0013: Storage Buckets
-- =============================================

-- =============================================
-- CREAR BUCKETS DE STORAGE
-- =============================================

-- Insertar buckets en la tabla storage.buckets
-- NOTA: Esto requiere privilegios de servicio. Si ejecutas esto desde
-- SQL Editor de Supabase, asegúrate de tener los permisos adecuados.

INSERT INTO storage.buckets (id, name, public, avif_autodetection, file_size_limit, allowed_mime_types)
VALUES 
  (
    'avatars',
    'avatars',
    true,
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'services',
    'services',
    true,
    false,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'promotions',
    'promotions',
    true,
    false,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'gallery',
    'gallery',
    true,
    false,
    20971520,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'employees',
    'employees',
    true,
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  ),
  (
    'landing-page',
    'landing-page',
    true,
    false,
    20971520,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
  )
ON CONFLICT (id) DO NOTHING;

-- =============================================
-- RLS POLICIES PARA STORAGE
-- =============================================

-- POLÍTICAS PARA BUCKET: avatars

-- Permitir lectura pública de avatares
CREATE POLICY "Avatars are publicly accessible"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'avatars');

-- Permitir a usuarios autenticados subir avatares
CREATE POLICY "Users can upload avatars"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'avatars' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados actualizar sus avatares
CREATE POLICY "Users can update their avatars"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'avatars' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados eliminar sus avatares
CREATE POLICY "Users can delete their avatars"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'avatars' AND
    auth.uid() IS NOT NULL
  );

-- =============================================

-- POLÍTICAS PARA BUCKET: services

-- Permitir lectura pública de imágenes de servicios
CREATE POLICY "Service images are publicly accessible"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'services');

-- Permitir a usuarios autenticados subir imágenes de servicios
CREATE POLICY "Authenticated users can upload service images"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'services' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados actualizar imágenes de servicios
CREATE POLICY "Authenticated users can update service images"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'services' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados eliminar imágenes de servicios
CREATE POLICY "Authenticated users can delete service images"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'services' AND
    auth.uid() IS NOT NULL
  );

-- =============================================

-- POLÍTICAS PARA BUCKET: promotions

-- Permitir lectura pública de imágenes de promociones
CREATE POLICY "Promotion images are publicly accessible"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'promotions');

-- Permitir a usuarios autenticados subir imágenes de promociones
CREATE POLICY "Authenticated users can upload promotion images"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'promotions' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados actualizar imágenes de promociones
CREATE POLICY "Authenticated users can update promotion images"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'promotions' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados eliminar imágenes de promociones
CREATE POLICY "Authenticated users can delete promotion images"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'promotions' AND
    auth.uid() IS NOT NULL
  );

-- =============================================

-- POLÍTICAS PARA BUCKET: gallery

-- Permitir lectura pública de imágenes de galería
CREATE POLICY "Gallery images are publicly accessible"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'gallery');

-- Permitir a usuarios autenticados subir imágenes de galería
CREATE POLICY "Authenticated users can upload gallery images"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'gallery' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados actualizar imágenes de galería
CREATE POLICY "Authenticated users can update gallery images"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'gallery' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados eliminar imágenes de galería
CREATE POLICY "Authenticated users can delete gallery images"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'gallery' AND
    auth.uid() IS NOT NULL
  );

-- =============================================

-- POLÍTICAS PARA BUCKET: employees

-- Permitir lectura pública de imágenes de empleados
CREATE POLICY "Employee images are publicly accessible"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'employees');

-- Permitir a usuarios autenticados subir imágenes de empleados
CREATE POLICY "Authenticated users can upload employee images"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'employees' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados actualizar imágenes de empleados
CREATE POLICY "Authenticated users can update employee images"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'employees' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados eliminar imágenes de empleados
CREATE POLICY "Authenticated users can delete employee images"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'employees' AND
    auth.uid() IS NOT NULL
  );

-- =============================================

-- POLÍTICAS PARA BUCKET: landing-page

-- Permitir lectura pública de imágenes de landing page
CREATE POLICY "Landing page images are publicly accessible"
  ON storage.objects
  FOR SELECT
  USING (bucket_id = 'landing-page');

-- Permitir a usuarios autenticados subir imágenes de landing page
CREATE POLICY "Authenticated users can upload landing page images"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'landing-page' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados actualizar imágenes de landing page
CREATE POLICY "Authenticated users can update landing page images"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'landing-page' AND
    auth.uid() IS NOT NULL
  );

-- Permitir a usuarios autenticados eliminar imágenes de landing page
CREATE POLICY "Authenticated users can delete landing page images"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'landing-page' AND
    auth.uid() IS NOT NULL
  );

-- =============================================
-- FIN MIGRACIÓN 0013
-- =============================================
