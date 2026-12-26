import { getSupabaseAdmin } from '@/utils/supabase/admin';

// Estado persistente del asistente que en Baileys vivia en memoria
// (MemoryDB / globalState) pero que en Meta Cloud API viaja entre invocaciones
// serverless, asi que tiene que vivir en Supabase.
//
// - `chatbot_contact_state` -> si un contacto ya recibio la bienvenida.
// - `chatbot_runtime_state` -> flag global "apagado para todos".
//
// Todas las lecturas son best-effort: si Supabase falla devolvemos el valor
// por defecto y dejamos el error en el log, para no dejar al usuario sin
// respuesta por un fallo transitorio de la base de datos.

const DEFAULT_HAS_WELCOMED = false;
const DEFAULT_BOT_OFF = false;

const isMissingTableError = (message: string): boolean =>
  /does not exist|schema cache/i.test(message);

export const getHasWelcomed = async (
  userId: string,
  contactPhone: string,
): Promise<boolean> => {
  try {
    const supabase = await getSupabaseAdmin();
    const { data, error } = await supabase
      .from('chatbot_contact_state')
      .select('has_welcomed')
      .eq('user_id', userId)
      .eq('contact_phone', contactPhone)
      .maybeSingle();

    if (error) {
      if (!isMissingTableError(error.message)) {
        console.error('[chatbot] getHasWelcomed error:', error.message);
      }
      return DEFAULT_HAS_WELCOMED;
    }

    return Boolean(data?.has_welcomed);
  } catch (error) {
    console.error('[chatbot] getHasWelcomed exception:', error);
    return DEFAULT_HAS_WELCOMED;
  }
};

export const setHasWelcomed = async (
  userId: string,
  contactPhone: string,
  hasWelcomed: boolean,
): Promise<void> => {
  try {
    const supabase = await getSupabaseAdmin();
    const { error } = await supabase
      .from('chatbot_contact_state')
      .upsert(
        {
          user_id: userId,
          contact_phone: contactPhone,
          has_welcomed: hasWelcomed,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,contact_phone' },
      );

    if (error && !isMissingTableError(error.message)) {
      console.error('[chatbot] setHasWelcomed error:', error.message);
    }
  } catch (error) {
    console.error('[chatbot] setHasWelcomed exception:', error);
  }
};

export const getBotOff = async (userId: string): Promise<boolean> => {
  try {
    const supabase = await getSupabaseAdmin();
    const { data, error } = await supabase
      .from('chatbot_runtime_state')
      .select('bot_off')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) {
      if (!isMissingTableError(error.message)) {
        console.error('[chatbot] getBotOff error:', error.message);
      }
      return DEFAULT_BOT_OFF;
    }

    return data ? Boolean(data.bot_off) : DEFAULT_BOT_OFF;
  } catch (error) {
    console.error('[chatbot] getBotOff exception:', error);
    return DEFAULT_BOT_OFF;
  }
};

export const setBotOff = async (
  userId: string,
  botOff: boolean,
): Promise<void> => {
  try {
    const supabase = await getSupabaseAdmin();
    const { error } = await supabase
      .from('chatbot_runtime_state')
      .upsert(
        {
          user_id: userId,
          bot_off: botOff,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
      );

    if (error && !isMissingTableError(error.message)) {
      console.error('[chatbot] setBotOff error:', error.message);
    }
  } catch (error) {
    console.error('[chatbot] setBotOff exception:', error);
  }
};
