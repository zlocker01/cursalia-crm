import { createClient } from '@/utils/supabase/server';
import { getUserId } from '@/data/getUserIdServer';

export async function createGalleryItem(
  item: any,
): Promise<string | undefined> {
  try {
    const supabase = await createClient();
    const userId = await getUserId();

    if (!userId) {
      throw new Error('Unauthorized');
    }

    const { data, error } = await supabase
      .from('gallery_items')
      .insert([
        {
          ...item,
          user_id: userId,
        },
      ])
      .select('id')
      .single();

    if (error) {
      console.error('Error creating gallery item:', error);
      throw new Error(error.message);
    }

    return data.id;
  } catch (error) {
    console.error('Unexpected error:', error);
    throw error instanceof Error ? error : new Error(String(error));
  }
}
