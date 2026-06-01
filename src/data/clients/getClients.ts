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

    const fallbackAll = await supabase.from('clients').select('*');
    if (fallbackAll.error) {
      console.error('🚀 ~ getClients error:', fallbackAll.error.message);
      return undefined;
    }
    return (fallbackAll.data as Client[]) ?? [];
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

    const active = (tryIsActive.data as Client[]) ?? [];
    if (active.length > 0) return active;

    const fallbackAll = await supabase.from('clients').select('*');
    if (fallbackAll.error) {
      console.error('🚀 ~ getClients error:', fallbackAll.error.message);
      return undefined;
    }
    return (fallbackAll.data as Client[]) ?? [];
  }

  console.error('🚀 ~ getClients error:', tryStatus.error.message);
  return undefined;
};
