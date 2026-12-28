import { getSupabaseAdmin } from '@/utils/supabase/admin';

// Acceso a datos y persistencia del flujo de cancelación de clase.
//
// Se mantiene separado de la lógica de conversación (flows.ts) para no meter
// Supabase en el módulo puro de menú/keywords. Todo se ejecuta con el
// service-role y siempre acotado por `user_id` (dueño) para no cruzar tenants.

export type CancelStep = 'select' | 'confirm';

export interface CancelFlowState {
  step: CancelStep | null;
  clientId: string | null;
  appointmentId: string | null;
}

export interface ClientMatch {
  id: string;
  name: string;
}

export interface UpcomingClass {
  id: string;
  start_datetime: string;
  end_datetime: string;
  status: string;
}

const isMissingTableError = (message: string): boolean =>
  /does not exist|schema cache/i.test(message);

// Devuelve los últimos 10 dígitos (número nacional mexicano, sin país ni el
// prefijo móvil "1"), para comparar teléfonos con formatos distintos
// (521…, +52 …, 246…). Así "5212461271229" matchea con "+52 246 127 1229".
export const normalizePhoneDigits = (
  phone: string | undefined | null,
): string => (phone ?? '').replace(/\D+/g, '').slice(-10);

export const findClientByPhone = async (
  ownerUserId: string,
  contactPhone: string,
): Promise<ClientMatch | null> => {
  const target = normalizePhoneDigits(contactPhone);
  if (!target) {
    return null;
  }

  try {
    const supabase = await getSupabaseAdmin();
    const { data, error } = await supabase
      .from('clients')
      .select('id, name, phone')
      .eq('user_id', ownerUserId)
      .not('phone', 'is', null);

    if (error) {
      console.error('[chatbot] findClientByPhone error:', error.message);
      return null;
    }

    const match = (data ?? []).find(
      (client) => normalizePhoneDigits(client.phone) === target,
    );

    return match ? { id: match.id, name: match.name } : null;
  } catch (error) {
    console.error('[chatbot] findClientByPhone exception:', error);
    return null;
  }
};

// Clases futuras no canceladas de un cliente, ordenadas por inicio.
export const listUpcomingClasses = async (
  ownerUserId: string,
  clientId: string,
  limit = 6,
): Promise<UpcomingClass[]> => {
  try {
    const supabase = await getSupabaseAdmin();
    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from('appointments')
      .select('id, start_datetime, end_datetime, status')
      .eq('user_id', ownerUserId)
      .eq('client_id', clientId)
      .neq('status', 'Cancelada')
      .gte('start_datetime', now)
      .order('start_datetime', { ascending: true })
      .limit(limit);

    if (error) {
      console.error('[chatbot] listUpcomingClasses error:', error.message);
      return [];
    }

    return (data ?? []) as UpcomingClass[];
  } catch (error) {
    console.error('[chatbot] listUpcomingClasses exception:', error);
    return [];
  }
};

// Cancela la clase marcándola como "Cancelada" (soft cancel, reversible).
// Acotado por id + user_id + client_id para no tocar clases de otros.
export const cancelAppointment = async (
  ownerUserId: string,
  clientId: string,
  appointmentId: string,
): Promise<boolean> => {
  try {
    const supabase = await getSupabaseAdmin();
    const { error } = await supabase
      .from('appointments')
      .update({ status: 'Cancelada' })
      .eq('id', appointmentId)
      .eq('user_id', ownerUserId)
      .eq('client_id', clientId);

    if (error) {
      console.error('[chatbot] cancelAppointment error:', error.message);
      return false;
    }

    return true;
  } catch (error) {
    console.error('[chatbot] cancelAppointment exception:', error);
    return false;
  }
};

// ---------------------------------------------------------------------------
// Estado del flujo de cancelación, persistido en chatbot_contact_state.
// ---------------------------------------------------------------------------

export const getCancelFlowState = async (
  userId: string,
  contactPhone: string,
): Promise<CancelFlowState> => {
  const empty: CancelFlowState = {
    step: null,
    clientId: null,
    appointmentId: null,
  };

  try {
    const supabase = await getSupabaseAdmin();
    const { data, error } = await supabase
      .from('chatbot_contact_state')
      .select('cancel_step, cancel_client_id, cancel_appointment_id')
      .eq('user_id', userId)
      .eq('contact_phone', contactPhone)
      .maybeSingle();

    if (error) {
      if (!isMissingTableError(error.message)) {
        console.error('[chatbot] getCancelFlowState error:', error.message);
      }
      return empty;
    }

    return {
      step: (data?.cancel_step as CancelStep | null) ?? null,
      clientId: data?.cancel_client_id ?? null,
      appointmentId: data?.cancel_appointment_id ?? null,
    };
  } catch (error) {
    console.error('[chatbot] getCancelFlowState exception:', error);
    return empty;
  }
};

export const setCancelFlowState = async (
  userId: string,
  contactPhone: string,
  state: CancelFlowState,
): Promise<void> => {
  try {
    const supabase = await getSupabaseAdmin();
    const { error } = await supabase
      .from('chatbot_contact_state')
      .upsert(
        {
          user_id: userId,
          contact_phone: contactPhone,
          cancel_step: state.step,
          cancel_client_id: state.clientId,
          cancel_appointment_id: state.appointmentId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,contact_phone' },
      );

    if (error && !isMissingTableError(error.message)) {
      console.error('[chatbot] setCancelFlowState error:', error.message);
    }
  } catch (error) {
    console.error('[chatbot] setCancelFlowState exception:', error);
  }
};

export const clearCancelFlowState = async (
  userId: string,
  contactPhone: string,
): Promise<void> =>
  setCancelFlowState(userId, contactPhone, {
    step: null,
    clientId: null,
    appointmentId: null,
  });
