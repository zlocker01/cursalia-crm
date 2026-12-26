import { getSupabaseAdmin } from '@/utils/supabase/admin';

// Deduplicación de webhooks de Meta por `message.id`.
//
// En serverless un Set en memoria no sirve: el reintento de Meta puede caer
// en otra instancia (o en una Lambda fría). Por eso el claim vive en
// Supabase y es atómico: de todas las invocaciones que reciban el mismo
// webhook, solo una recibe fila y procesa.
//
// Política de errores: fail-closed. Si no se puede reclamar el mensaje, no
// se procesa y se devuelve 500 para que Meta reintente. Es preferible una
// respuesta tardía a arriesgar dos respuestas duplicadas al cliente.

// Ventana en la que se asume que otra instancia sigue trabajando en el
// mensaje. Si se vence, otra instancia puede "robar" el claim.
export const CLAIM_LEASE_MS = 90_000;

// Reintentos ante fallo transitorio de Supabase antes de rendirse.
const CLAIM_RETRY_DELAYS_MS = [150, 500];

// Limpieza de filas antiguas (7 días).
const PROCESSED_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type ClaimResult =
  // Nadie lo había tomado: esta invocación es la dueña y debe procesar.
  | 'claimed'
  // Ya se procesó con éxito: es un reintento, responder 200 en silencio.
  | 'duplicate'
  // Otra instancia lo está procesando ahora mismo: responder 200 en silencio.
  | 'busy'
  // No se pudo consultar la tabla (Supabase caído / migración pendiente).
  | 'failed';

export class DedupUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DedupUnavailableError';
  }
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

const isMissingTableError = (message: string): boolean =>
  /does not exist|schema cache/i.test(message);

const withRetries = async <T>(
  operation: () => Promise<T>,
  label: string,
): Promise<T> => {
  let lastError: unknown;

  for (let attempt = 0; attempt <= CLAIM_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const delay = CLAIM_RETRY_DELAYS_MS[attempt];

      if (delay === undefined) {
        break;
      }

      console.warn(
        `[chatbot] ${label} falló (intento ${attempt + 1}), reintentando en ${delay}ms:`,
        error instanceof Error ? error.message : error,
      );
      await sleep(delay);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error(`${label} falló tras reintentar`);
};

const throwUnavailable = (error: unknown): never => {
  const message = error instanceof Error ? error.message : String(error);

  if (isMissingTableError(message)) {
    console.error(
      '[chatbot] Falta la tabla chatbot_processed_messages. Aplica la migración 0024 antes de usar el webhook de Meta.',
    );
  } else {
    console.error('[chatbot] Deduplicación no disponible:', message);
  }

  throw new DedupUnavailableError(message);
};

// Intenta tomar el claim del mensaje de forma atómica.
export const claimMessage = async (messageId: string): Promise<ClaimResult> => {
  try {
    const supabase = await getSupabaseAdmin();

    // INSERT ... ON CONFLICT DO NOTHING: solo una invocación recibe fila.
    // Las que pierden la carrera reciben un array vacío sin error.
    const claimed = await withRetries(async () => {
      const { data, error } = await supabase
        .from('chatbot_processed_messages')
        .upsert(
          { message_id: messageId, status: 'processing' },
          { onConflict: 'message_id', ignoreDuplicates: true },
        )
        .select('message_id');

      if (error) {
        throw new Error(error.message);
      }

      return (data ?? []).length > 0;
    }, 'claimMessage(insert)');

    if (claimed) {
      return 'claimed';
    }

    // Alguien más tenía el fila: verificamos en qué estado está.
    return await withRetries(async () => {
      const { data: existing, error } = await supabase
        .from('chatbot_processed_messages')
        .select('status, updated_at')
        .eq('message_id', messageId)
        .maybeSingle();

      if (error) {
        throw new Error(error.message);
      }

      if (!existing) {
        // La fila desapareció entre el INSERT y el SELECT (limpieza): lo
        // volvemos a reclamar en la siguiente pasada del caller.
        return 'busy';
      }

      if (existing.status === 'done') {
        return 'duplicate';
      }

      const updatedAt = new Date(existing.updated_at).getTime();
      const leaseCutoff = Date.now() - CLAIM_LEASE_MS;

      // Otra instancia lo tomó hace poco: está trabajando en él.
      if (Number.isFinite(updatedAt) && updatedAt > leaseCutoff) {
        return 'busy';
      }

      // Lease vencido: la instancia anterior murió a mitad de proceso.
      // UPDATE condicional para que solo una instancia lo robe.
      const { data: stolen, error: stealError } = await supabase
        .from('chatbot_processed_messages')
        .update({ status: 'processing' })
        .eq('message_id', messageId)
        .eq('status', 'processing')
        .lt('updated_at', new Date(leaseCutoff).toISOString())
        .select('message_id');

      if (stealError) {
        throw new Error(stealError.message);
      }

      return (stolen ?? []).length > 0 ? 'claimed' : 'busy';
    }, 'claimMessage(resolve)');
  } catch (error) {
    if (error instanceof DedupUnavailableError) {
      throw error;
    }

    return throwUnavailable(error);
  }
};

// Marca el mensaje como procesado con éxito. Solo se llama cuando las
// respuestas se enviaron de verdad.
export const finishMessage = async (messageId: string): Promise<void> => {
  try {
    const supabase = await getSupabaseAdmin();
    const { error } = await supabase
      .from('chatbot_processed_messages')
      .update({ status: 'done' })
      .eq('message_id', messageId);

    if (error) {
      throw new Error(error.message);
    }
  } catch (error) {
    // Nunca un fallo aquí puede tumbar la respuesta ya enviada: se loguea y
    // se deja la fila en 'processing' para que el lease la venza.
    console.error('[chatbot] finishMessage error:', error);
  }
};

// Libera el claim cuando el procesamiento falló DESPUÉS de tomarlo, para que
// el reintento de Meta pueda volver a tomarlo de inmediato en vez de esperar
// al lease. Bajo ninguna circunstancia se marca 'done' en caso de error.
export const releaseMessage = async (messageId: string): Promise<void> => {
  try {
    const supabase = await getSupabaseAdmin();
    const { error } = await supabase
      .from('chatbot_processed_messages')
      .delete()
      .eq('message_id', messageId);

    if (error) {
      throw new Error(error.message);
    }
  } catch (error) {
    // Si el DELETE también falla, la fila queda en 'processing' y se vence
    // sola con el lease; el reintento posterior podrá tomarla.
    console.error(
      '[chatbot] releaseMessage error (la fila se vencerá por lease):',
      error,
    );
  }
};

// Limpieza oportunista de filas viejas. Best-effort: si falla, se ignora.
export const cleanupOldProcessedMessages = async (): Promise<void> => {
  try {
    const supabase = await getSupabaseAdmin();
    const cutoff = new Date(Date.now() - PROCESSED_TTL_MS).toISOString();
    const { error } = await supabase
      .from('chatbot_processed_messages')
      .delete()
      .lt('updated_at', cutoff);

    if (error && !isMissingTableError(error.message)) {
      console.warn('[chatbot] cleanupOldProcessedMessages error:', error.message);
    }
  } catch (error) {
    console.warn('[chatbot] cleanupOldProcessedMessages exception:', error);
  }
};
