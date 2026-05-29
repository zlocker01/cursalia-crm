import { createClient } from '@/utils/supabase/server';

export const deleteClient = async (id: string): Promise<string | undefined> => {
  const supabase = await createClient();

  const { error } = await supabase.from('clients').delete().eq('id', id);

  if (error) {
    const message = error.message || 'No se pudo eliminar el paciente.';

    const looksLikeConstraint =
      /foreign key|constraint|violates|referenc/i.test(message);

    if (looksLikeConstraint) {
      const { error: softError } = await supabase
        .from('clients')
        .update({ is_active: false })
        .eq('id', id);

      if (!softError) {
        return;
      }

      console.error('🚀 ~ deleteClient soft delete error:', softError.message);
      return softError.message || message;
    }

    console.error('🚀 ~ deleteClient error:', message);
    return message;
  }

  return;
};
