import { getSupabaseAdmin } from '@/utils/supabase/admin';
import { getUserId } from '@/data/getUserIdServer';

export const createUser = async (userData: any) => {
  try {
    const userId = await getUserId();

    if (!userId) {
      return null;
    }

    const supabaseAdmin = await getSupabaseAdmin();
    const { data, error } = await supabaseAdmin
      .from('users')
      .insert([{ ...userData, user_id: userId }])
      .select();

    if (error) {
      console.error('Error creating user:', error);
      return null;
    }

    return data;
  } catch (error) {
    console.error('Error en createUser:', error);
    return null;
  }
};
