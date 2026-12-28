import { createClient } from '@/utils/supabase/server';
import type { Client } from '@/interfaces/client/Client';

export const getClients = async (): Promise<Client[] | undefined> => {
  const supabase = await createClient();

  const tryStatus = await supabase
    .from('clients')
    .select('*')
    .eq('status', 'active');
  if (!tryStatus.error) {
    const active = (tryStatus.data as Client[]) ?? [];
    if (active.length > 0) return active;

    // "status" existe pero no hay activos: filtramos por is_active en vez de
    // devolver todos, para no incluir a los eliminados.
    const tryIsActive = await supabase
      .from('clients')
      .select('*')
      .eq('is_active', true);

    if (tryIsActive.error) {
      console.error('🚀 ~ getClients error:', tryIsActive.error.message);
      return undefined;
    }

    return (tryIsActive.data as Client[]) ?? [];
  }

  if (
    tryStatus.error?.message &&
    /could not find the 'status' column|column .*status.* does not exist/i.test(
      tryStatus.error.message,
    )
  ) {
    const tryIsActive = await supabase
      .from('clients')
      .select('*')
      .eq('is_active', true);

    if (tryIsActive.error) {
      console.error('🚀 ~ getClients error:', tryIsActive.error.message);
      return undefined;
    }

    // Devolvemos aunque esté vacío: filtrar por is_active ya es la fuente
    // correcta, y un fallback a "todos" resucitaría a los eliminados.
    return (tryIsActive.data as Client[]) ?? [];
  }

  console.error('🚀 ~ getClients error:', tryStatus.error.message);
  return undefined;
};
