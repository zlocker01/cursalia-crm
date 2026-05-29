-- =============================================
-- MIGRACIÓN 0014: Corrección de RLS en Storage
-- =============================================

INSERT INTO storage.buckets (
  id,
  name,
  public,
  avif_autodetection,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'landing-images',
  'landing-images',
  true,
  false,
  20971520,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "Avatars are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Users can upload avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can update their avatars" ON storage.objects;
DROP POLICY IF EXISTS "Users can delete their avatars" ON storage.objects;
DROP POLICY IF EXISTS "Service images are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload service images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update service images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete service images" ON storage.objects;
DROP POLICY IF EXISTS "Promotion images are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload promotion images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update promotion images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete promotion images" ON storage.objects;
DROP POLICY IF EXISTS "Gallery images are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload gallery images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update gallery images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete gallery images" ON storage.objects;
DROP POLICY IF EXISTS "Employee images are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload employee images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update employee images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete employee images" ON storage.objects;
DROP POLICY IF EXISTS "Landing page images are publicly accessible" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload landing page images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update landing page images" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can delete landing page images" ON storage.objects;

DROP POLICY IF EXISTS "Public read for public buckets" ON storage.objects;
CREATE POLICY "Public read for public buckets"
  ON storage.objects
  FOR SELECT
  USING (
    bucket_id IN (
      'avatars',
      'services',
      'promotions',
      'gallery',
      'employees',
      'landing-page',
      'landing-images'
    )
  );

DROP POLICY IF EXISTS "Users can upload their own avatars" ON storage.objects;
CREATE POLICY "Users can upload their own avatars"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'avatars'
    AND auth.uid() IS NOT NULL
    AND owner = auth.uid()
    AND name ~ ('^/?user_' || auth.uid()::text || '/.*')
  );

DROP POLICY IF EXISTS "Users can update their own avatars (owner only)" ON storage.objects;
CREATE POLICY "Users can update their own avatars (owner only)"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id = 'avatars'
    AND auth.uid() IS NOT NULL
    AND owner = auth.uid()
  )
  WITH CHECK (
    bucket_id = 'avatars'
    AND auth.uid() IS NOT NULL
    AND owner = auth.uid()
    AND name ~ ('^/?user_' || auth.uid()::text || '/.*')
  );

DROP POLICY IF EXISTS "Users can delete their own avatars (owner only)" ON storage.objects;
CREATE POLICY "Users can delete their own avatars (owner only)"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id = 'avatars'
    AND auth.uid() IS NOT NULL
    AND owner = auth.uid()
  );

DROP POLICY IF EXISTS "Staff can upload landing images" ON storage.objects;
CREATE POLICY "Staff can upload landing images"
  ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id IN (
      'landing-images',
      'services',
      'promotions',
      'gallery',
      'employees',
      'landing-page'
    )
    AND auth.uid() IS NOT NULL
    AND owner = auth.uid()
    AND EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.id = auth.uid()
        AND u.role IN ('admin', 'employee')
    )
  );

DROP POLICY IF EXISTS "Staff can update landing images" ON storage.objects;
CREATE POLICY "Staff can update landing images"
  ON storage.objects
  FOR UPDATE
  USING (
    bucket_id IN (
      'landing-images',
      'services',
      'promotions',
      'gallery',
      'employees',
      'landing-page'
    )
    AND EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.id = auth.uid()
        AND u.role IN ('admin', 'employee')
    )
  )
  WITH CHECK (
    bucket_id IN (
      'landing-images',
      'services',
      'promotions',
      'gallery',
      'employees',
      'landing-page'
    )
    AND EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.id = auth.uid()
        AND u.role IN ('admin', 'employee')
    )
  );

DROP POLICY IF EXISTS "Staff can delete landing images" ON storage.objects;
CREATE POLICY "Staff can delete landing images"
  ON storage.objects
  FOR DELETE
  USING (
    bucket_id IN (
      'landing-images',
      'services',
      'promotions',
      'gallery',
      'employees',
      'landing-page'
    )
    AND EXISTS (
      SELECT 1
      FROM public.users u
      WHERE u.id = auth.uid()
        AND u.role IN ('admin', 'employee')
    )
  );

-- =============================================
-- FIN MIGRACIÓN 0014
-- =============================================
