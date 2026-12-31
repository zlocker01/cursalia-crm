import { getSupabaseAdmin } from '@/utils/supabase/admin';

// Estado por conversación (user_id + contact_phone): quién contesta, cuándo
// escribió el cliente por última vez (ventana de 24 h de Meta) y cuándo leyó el
// asesor (para calcular los "no leídos"). Complementa a `contact-state.ts`
// (bienvenida) y a `cancel-data.ts` (flujo de cancelación).

export type ConversationMode = 'bot' | 'advisor' | 'closed';

export interface ConversationState {
  mode: ConversationMode;
  lastClientMessageAt: string | null;
  lastReadAt: string | null;
  lastActivityAt: string | null;
}

const DEFAULT_STATE: ConversationState = {
  mode: 'bot',
  lastClientMessageAt: null,
  lastReadAt: null,
  lastActivityAt: null,
};

const isMissingTableError = (message: string): boolean =>
  /does not exist|schema cache/i.test(message);

export const getConversationState = async (
  userId: string,
  contactPhone: string,
): Promise<ConversationState> => {
  try {
    const supabase = await getSupabaseAdmin();
    const { data, error } = await supabase
      .from('chatbot_contact_state')
      .select('mode, last_client_message_at, last_read_at, last_activity_at')
      .eq('user_id', userId)
      .eq('contact_phone', contactPhone)
      .maybeSingle();

    if (error) {
      if (!isMissingTableError(error.message)) {
        console.error('[chatbot] getConversationState error:', error.message);
      }
      return DEFAULT_STATE;
    }

    if (!data) {
      return DEFAULT_STATE;
    }

    return {
      mode: (data.mode as ConversationMode) ?? 'bot',
      lastClientMessageAt: data.last_client_message_at ?? null,
      lastReadAt: data.last_read_at ?? null,
      lastActivityAt: data.last_activity_at ?? null,
    };
  } catch (error) {
    console.error('[chatbot] getConversationState exception:', error);
    return DEFAULT_STATE;
  }
};

// Cambia el modo de la conversación. Al pasar a 'advisor' se reinicia
// `last_read_at` para que los "no leídos" cuenten solo desde ese momento.
export const setConversationMode = async (
  userId: string,
  contactPhone: string,
  mode: ConversationMode,
): Promise<void> => {
  try {
    const supabase = await getSupabaseAdmin();
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('chatbot_contact_state')
      .upsert(
        {
          user_id: userId,
          contact_phone: contactPhone,
          mode,
          last_read_at: mode === 'advisor' ? now : undefined,
          last_activity_at: now,
          updated_at: now,
        },
        { onConflict: 'user_id,contact_phone' },
      );

    if (error && !isMissingTableError(error.message)) {
      console.error('[chatbot] setConversationMode error:', error.message);
    }
  } catch (error) {
    console.error('[chatbot] setConversationMode exception:', error);
  }
};

// El asesor abrió el chat: todo lo anterior queda como leído.
export const markConversationRead = async (
  userId: string,
  contactPhone: string,
): Promise<void> => {
  try {
    const supabase = await getSupabaseAdmin();
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('chatbot_contact_state')
      .upsert(
        {
          user_id: userId,
          contact_phone: contactPhone,
          last_read_at: now,
          last_activity_at: now,
          updated_at: now,
        },
        { onConflict: 'user_id,contact_phone' },
      );

    if (error && !isMissingTableError(error.message)) {
      console.error('[chatbot] markConversationRead error:', error.message);
    }
  } catch (error) {
    console.error('[chatbot] markConversationRead exception:', error);
  }
};

// El cliente escribió: actualiza la marca de la ventana de 24 h y la actividad.
export const recordInboundActivity = async (
  userId: string,
  contactPhone: string,
): Promise<void> => {
  try {
    const supabase = await getSupabaseAdmin();
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('chatbot_contact_state')
      .upsert(
        {
          user_id: userId,
          contact_phone: contactPhone,
          last_client_message_at: now,
          last_activity_at: now,
          updated_at: now,
        },
        { onConflict: 'user_id,contact_phone' },
      );

    if (error && !isMissingTableError(error.message)) {
      console.error('[chatbot] recordInboundActivity error:', error.message);
    }
  } catch (error) {
    console.error('[chatbot] recordInboundActivity exception:', error);
  }
};

// Actualiza solo la actividad (mensajes salientes del bot o del asesor).
export const touchActivity = async (
  userId: string,
  contactPhone: string,
): Promise<void> => {
  try {
    const supabase = await getSupabaseAdmin();
    const now = new Date().toISOString();
    const { error } = await supabase
      .from('chatbot_contact_state')
      .upsert(
        {
          user_id: userId,
          contact_phone: contactPhone,
          last_activity_at: now,
          updated_at: now,
        },
        { onConflict: 'user_id,contact_phone' },
      );

    if (error && !isMissingTableError(error.message)) {
      console.error('[chatbot] touchActivity error:', error.message);
    }
  } catch (error) {
    console.error('[chatbot] touchActivity exception:', error);
  }
};

export type ChatDirection = 'inbound' | 'bot' | 'advisor';

export interface ChatMessage {
  id: string;
  direction: ChatDirection;
  body: string | null;
  mediaUrl: string | null;
  createdAt: string;
}

// Guarda un mensaje en el historial. Devuelve `true` si realmente se insertó
// (false cuando es un reintento de Meta con el mismo `meta_message_id`).
export const appendMessage = async (
  userId: string,
  contactPhone: string,
  direction: ChatDirection,
  body: string | null,
  mediaUrl: string | null = null,
  metaMessageId: string | null = null,
): Promise<boolean> => {
  const supabase = await getSupabaseAdmin();
  const row = {
    user_id: userId,
    contact_phone: contactPhone,
    direction,
    body,
    media_url: mediaUrl,
    meta_message_id: metaMessageId,
  };

  if (metaMessageId) {
    // Dedup por meta_message_id: si Meta reintenta el webhook, no duplicamos.
    const { data, error } = await supabase
      .from('chatbot_messages')
      .upsert(row, { onConflict: 'meta_message_id', ignoreDuplicates: true })
      .select('id');

    if (error) {
      throw new Error(error.message);
    }

    return (data ?? []).length > 0;
  }

  const { error } = await supabase.from('chatbot_messages').insert(row);

  if (error) {
    throw new Error(error.message);
  }

  return true;
};

export const listMessages = async (
  userId: string,
  contactPhone: string,
): Promise<ChatMessage[]> => {
  const supabase = await getSupabaseAdmin();
  const { data, error } = await supabase
    .from('chatbot_messages')
    .select('id, direction, body, media_url, created_at')
    .eq('user_id', userId)
    .eq('contact_phone', contactPhone)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id: row.id,
    direction: row.direction as ChatDirection,
    body: row.body ?? null,
    mediaUrl: row.media_url ?? null,
    createdAt: row.created_at,
  }));
};

// Extrae los últimos 10 dígitos de un teléfono para poder comparar formatos
// (5212461271229 vs 52 246 127 1229 vs 2461271229).
const last10Digits = (phone: string): string => {
  const digits = (phone ?? '').replace(/\D/g, '');
  return digits.slice(-10);
};

export interface ConversationSummary {
  contactPhone: string;
  clientName: string | null;
  mode: ConversationMode;
  unreadCount: number;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  lastMessageDirection: ChatDirection | null;
  // Última vez que el cliente escribió (marca la ventana de 24 h de Meta).
  lastClientMessageAt: string | null;
}

export const listConversations = async (
  userId: string,
): Promise<ConversationSummary[]> => {
  const supabase = await getSupabaseAdmin();

  // 1) Estado por conversación (quién contesta + marcas de lectura).
  const { data: states, error: statesError } = await supabase
    .from('chatbot_contact_state')
    .select('contact_phone, mode, last_client_message_at, last_read_at, last_activity_at')
    .eq('user_id', userId);

  if (statesError) {
    throw new Error(statesError.message);
  }

  // 2) Mensajes ordenados por fecha para calcular el último y los no leídos.
  const { data: messages, error: messagesError } = await supabase
    .from('chatbot_messages')
    .select('contact_phone, direction, body, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: true });

  if (messagesError) {
    throw new Error(messagesError.message);
  }

  // 3) Nombres de clientes para titulo del chat (mejor esfuerzo).
  const { data: clients, error: clientsError } = await supabase
    .from('clients')
    .select('name, phone')
    .eq('user_id', userId);

  if (clientsError) {
    console.warn('[chatbot] listConversations clients error:', clientsError.message);
  }

  const clientByPhone = new Map<string, string>();
  for (const client of clients ?? []) {
    if (client?.phone && client?.name) {
      const key = last10Digits(client.phone);
      if (key && !clientByPhone.has(key)) {
        clientByPhone.set(key, client.name);
      }
    }
  }

  // Agrupa los mensajes por contacto.
  const messagesByPhone = new Map<string, Array<{ direction: string; body: string | null; created_at: string }>>();
  for (const message of messages ?? []) {
    const list = messagesByPhone.get(message.contact_phone) ?? [];
    list.push(message);
    messagesByPhone.set(message.contact_phone, list);
  }

  const summaries: ConversationSummary[] = (states ?? []).map((state) => {
    const phone = state.contact_phone;
    const mode = (state.mode as ConversationMode) ?? 'bot';
    const lastReadAt = state.last_read_at ? Date.parse(state.last_read_at) : 0;
    const msgs = messagesByPhone.get(phone) ?? [];

    // No leídos: mensajes entrantes posteriores a la última lectura y solo
    // cuando la conversación no la atiende el bot.
    const unreadCount =
      mode !== 'bot'
        ? msgs.filter(
            (m) =>
              m.direction === 'inbound' &&
              Date.parse(m.created_at) > lastReadAt,
          ).length
        : 0;

    const last = msgs[msgs.length - 1] ?? null;

    return {
      contactPhone: phone,
      clientName: clientByPhone.get(last10Digits(phone)) ?? null,
      mode,
      unreadCount,
      lastMessageAt: last?.created_at ?? state.last_activity_at ?? null,
      lastMessagePreview: last?.body ?? null,
      lastMessageDirection: (last?.direction as ChatDirection) ?? null,
      lastClientMessageAt: state.last_client_message_at ?? null,
    };
  });

  // "Esperando asesor" primero (mode advisor), luego bot, luego cerradas.
  const modeRank: Record<ConversationMode, number> = {
    advisor: 0,
    bot: 1,
    closed: 2,
  };

  summaries.sort((a, b) => {
    const rankDiff = modeRank[a.mode] - modeRank[b.mode];
    if (rankDiff !== 0) {
      return rankDiff;
    }
    const aTime = a.lastMessageAt ? Date.parse(a.lastMessageAt) : 0;
    const bTime = b.lastMessageAt ? Date.parse(b.lastMessageAt) : 0;
    return bTime - aTime;
  });

  return summaries;
};
