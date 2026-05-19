import { getSupabaseAdmin } from '@/utils/supabase/admin';

export const updateUser = async (id: string, userData: any) => {
  try {
    const supabaseAdmin = await getSupabaseAdmin();
    const { data, error } = await supabaseAdmin
      .from('users')
      .update(userData)
      .eq('id', id)
      .select();

    if (error) {
      console.error('Error updating user:', error);
      return null;
    }

    return data;
  } catch (error) {
    console.error('Error en updateUser:', error);
    return null;
  }
};
