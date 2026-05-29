import { createClient } from '@/utils/supabase/server';
import type { HeroSection } from '@/interfaces/heroSection/Interface';

export const updateHeroSection = async (
  heroSection: Partial<HeroSection>,
): Promise<string | undefined> => {
  const supabase = await createClient();

  const { id, ...rest } = heroSection;
  const updateData = Object.fromEntries(
    Object.entries(rest).filter(([, value]) => value !== undefined),
  ) as Partial<HeroSection>;

  let query = supabase.from('hero_sections').update(updateData);
  if (id) {
    query = query.eq('id', id);
  } else if (heroSection.landing_page_id) {
    query = query.eq('landing_page_id', heroSection.landing_page_id);
  } else {
    return 'Se requiere id o landing_page_id para actualizar la sección hero';
  }

  const { data, error } = await query.select('id');

  if (error) {
    console.error('🚀 ~ updateHeroSection error:', error.message);
    return error.message;
  }

  if (!data || data.length === 0) {
    return 'No se encontró una sección hero para actualizar';
  }

  return;
};
