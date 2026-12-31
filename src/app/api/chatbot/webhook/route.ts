import { createHmac, timingSafeEqual } from 'node:crypto';
import { after, NextResponse } from 'next/server';
import {
  getBotOff,
  getHasWelcomed,
  setHasWelcomed,
} from '@/lib/chatbot/contact-state';
import {
  buildMediaReply,
  respondToMessage,
} from '@/lib/chatbot/flows';
import {
  appendMessage,
  getConversationState,
  recordInboundActivity,
  touchActivity,
} from '@/lib/chatbot/conversation';
import {
  claimMessage,
  cleanupOldProcessedMessages,
  DedupUnavailableError,
  finishMessage,
  releaseMessage,
} from '@/lib/chatbot/message-dedup';
import { getMetaConfig, type MetaConfig } from '@/lib/chatbot/meta-config';
import { MetaApiError, sendMetaMessages } from '@/lib/chatbot/meta-sender';
import type { ChatbotOutgoingMessage } from '@/interfaces/chatbot/ChatbotRuntime';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
// Margen para validar la firma, reclamar el mensaje y responder por Graph API.
export const maxDuration = 60;

type MediaKind = 'media' | 'document' | 'voice';

// Texto legible para el historial cuando el cliente envía un medio (imagen,
// documento o nota de voz): así el asesor ve que llegó algo aunque no sea texto.
const MEDIA_PLACEHOLDER: Record<MediaKind, string> = {
  media: '📷 Envió una imagen',
  document: '📄 Envió un documento',
  voice: '🎤 Envió una nota de voz',
};

// Cuerpo de respuesta para mensajes que no son texto plano.
const MEDIA_REPLY_KIND: Record<string, MediaKind> = {
  image: 'media',
  video: 'media',
  sticker: 'media',
  location: 'media',
  contact: 'media',
  reaction: 'media',
  order: 'media',
  button: 'media',
  document: 'document',
  audio: 'voice',
};

type IncomingMessage = {
  id: string;
  from: string;
  // Texto del usuario, o id del boton/listado pulsado, o null cuando llegó un
  // medio/archivo. Es lo que usa la logica de flujo para resolver la opcion.
  body: string | null;
  // Texto legible para el historial (en botones/listados, el titulo visible).
  displayBody: string | null;
  // Tipo de medio cuando `body` es null (imagen, documento, nota de voz...).
  mediaKind: MediaKind;
};

const textResponse = (body: string, status = 200) =>
  new NextResponse(body, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });

// ---------------------------------------------------------------------------
// Verificación del webhook (GET): Meta manda un challenge que hay que devolver
// tal cual si hub.mode=subscribe y hub.verify_token coincide.
// ---------------------------------------------------------------------------
export async function GET(request: Request) {
  const url = new URL(request.url);
  const mode = url.searchParams.get('hub.mode');
  const token = url.searchParams.get('hub.verify_token');
  const challenge = url.searchParams.get('hub.challenge');

  if (mode !== 'subscribe') {
    return textResponse('Forbidden', 403);
  }

  let expectedToken: string;

  try {
    expectedToken = getMetaConfig().verifyToken;
  } catch (error) {
    console.error('[chatbot] webhook GET sin configuracion Meta:', error);
    return textResponse('Misconfigured', 500);
  }

  if (!token || !safeCompare(token, expectedToken)) {
    return textResponse('Forbidden', 403);
  }

  return textResponse(challenge ?? '', 200);
}

// Comparación en tiempo constante para no filtrar el token por timing.
const safeCompare = (a: string, b: string): boolean => {
  const bufferA = Buffer.from(a, 'utf8');
  const bufferB = Buffer.from(b, 'utf8');

  if (bufferA.length !== bufferB.length) {
    return false;
  }

  return timingSafeEqual(bufferA, bufferB);
};

// Firma X-Hub-Signature-256: sha256=<hex(hmac_sha256(app_secret, body))>.
const isValidSignature = (
  appSecret: string,
  rawBody: string,
  signatureHeader: string | null,
): boolean => {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return false;
  }

  const expected = `sha256=${createHmac('sha256', appSecret)
    .update(rawBody, 'utf8')
    .digest('hex')}`;

  return safeCompare(signatureHeader, expected);
};

// Extrae los mensajes entrantes del payload, ignorando status updates y
// mensajes de otros numeros de telefono configurados en la misma app.
const extractIncomingMessages = (
  payload: unknown,
  phoneNumberId: string,
): IncomingMessage[] => {
  const body = payload as {
    object?: string;
    entry?: Array<{
      changes?: Array<{
        field?: string;
        value?: {
          metadata?: { phone_number_id?: string };
          messages?: Array<Record<string, any>>;
        };
      }>;
    }>;
  };

  // WhatsApp Cloud API usa `object: "whatsapp_business_account"`. `page` es
  // solo para Messenger; sin este check el webhook descartaba todos los
  // mensajes de WhatsApp y nunca respondia.
  if (
    body?.object !== 'whatsapp_business_account' &&
    body?.object !== 'page'
  ) {
    return [];
  }

  const incoming: IncomingMessage[] = [];

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      if (change?.field !== 'messages') {
        continue;
      }

      const value = change.value;
      const messagePhoneId = value?.metadata?.phone_number_id;

      // Solo procesamos mensajes del numero que tenemos configurado.
      if (messagePhoneId && messagePhoneId !== phoneNumberId) {
        continue;
      }

      for (const message of value?.messages ?? []) {
        if (typeof message?.id !== 'string' || typeof message?.from !== 'string') {
          continue;
        }

        incoming.push({
          id: message.id,
          from: message.from,
          body: resolveMessageBody(message),
          displayBody: resolveMessageDisplayBody(message),
          mediaKind: resolveMediaKind(message),
        });
      }
    }
  }

  return incoming;
};

// Normaliza el contenido del mensaje. Devuelve null cuando no es texto
// (imagen, documento, nota de voz, ubicacion, etc).
const resolveMessageBody = (message: Record<string, any>): string | null => {
  if (typeof message.text?.body === 'string') {
    return message.text.body;
  }

  // Interacciones de botones/listas del menú: se usa el `id` estable para
  // resolver la opcion de forma fiable (los títulos pueden cambiar).
  if (typeof message.interactive?.button_reply?.id === 'string') {
    return message.interactive.button_reply.id;
  }

  if (typeof message.interactive?.list_reply?.id === 'string') {
    return message.interactive.list_reply.id;
  }

  if (typeof message.interactive?.button_reply?.title === 'string') {
    return message.interactive.button_reply.title;
  }

  if (typeof message.interactive?.list_reply?.title === 'string') {
    return message.interactive.list_reply.title;
  }

  return null;
};

// Texto legible para el historial: prefiere el titulo visible del boton o
// listado sobre el `id` tecnico, para que el chat se lea de forma natural.
const resolveMessageDisplayBody = (
  message: Record<string, any>,
): string | null => {
  if (typeof message.text?.body === 'string') {
    return message.text.body;
  }

  if (typeof message.interactive?.button_reply?.title === 'string') {
    return message.interactive.button_reply.title;
  }

  if (typeof message.interactive?.list_reply?.title === 'string') {
    return message.interactive.list_reply.title;
  }

  return resolveMessageBody(message);
};

// Clasifica el tipo de mensaje para elegir la respuesta de texto o de medio.
const resolveMediaKind = (message: Record<string, any>): MediaKind => {
  const type = typeof message.type === 'string' ? message.type : null;

  if (!type || type === 'text' || type === 'interactive') {
    return 'media';
  }

  return MEDIA_REPLY_KIND[type] ?? 'media';
};

// Texto legible para el historial de un mensaje entrante: prefiere el texto o
// el titulo del boton; si es un medio, usa un marcador ("Envió una imagen").
const inboundBody = (message: IncomingMessage): string | null =>
  message.displayBody ?? message.body ?? MEDIA_PLACEHOLDER[message.mediaKind];

// Extrae el texto/medio legible de un mensaje saliente para guardarlo en el
// historial (los mensajes interactivos se guardan con su texto de cuerpo).
const outgoingHistory = (
  outgoing: ChatbotOutgoingMessage,
): { body: string | null; media: string | null } => {
  if (typeof outgoing === 'string') {
    return { body: outgoing, media: null };
  }

  if ('interactive' in outgoing) {
    return { body: outgoing.interactive.body, media: null };
  }

  return { body: outgoing.body ?? null, media: outgoing.media ?? null };
};

// ---------------------------------------------------------------------------
// Procesamiento de un mensaje concreto. Devuelve 'duplicate'/'busy' cuando
// otro reintento ya se hizo cargo; en caso contrario la respuesta ya salio.
// ---------------------------------------------------------------------------
type ProcessOutcome =
  | 'processed'
  | 'duplicate'
  | 'busy'
  | 'bot_off'
  | 'advisor'
  | 'closed';

const processMessage = async (
  config: MetaConfig,
  message: IncomingMessage,
): Promise<ProcessOutcome> => {
  const ownerUserId = config.ownerUserId;

  if (!ownerUserId) {
    throw new Error(
      'CHATBOT_OWNER_USER_ID no esta definido: no se sabe que cuenta del CRM responder.',
    );
  }

  const claim = await claimMessage(message.id);

  if (claim === 'duplicate' || claim === 'busy') {
    return claim;
  }

  if (claim === 'failed') {
    // claimMessage lanza DedupUnavailableError; esta rama es defensiva.
    throw new DedupUnavailableError('No se pudo reclamar el mensaje');
  }

  // A partir de aqui somos dueños del mensaje: cualquier error debe liberar
  // el claim para que el reintento de Meta pueda procesarlo de nuevo.
  try {
    const botOff = await getBotOff(ownerUserId);

    if (botOff) {
      await finishMessage(message.id);
      return 'bot_off';
    }

    const mode = await getConversationState(ownerUserId, message.from);

    // En modo asesor/cerrada el bot NO responde: solo guarda el mensaje y
    // actualiza la marca de la ventana de 24 h. Si guardar falla, se lanza
    // para que Meta reintente y no se pierda el mensaje (el insert es idempotente
    // por `meta_message_id`, asi que el reintento no duplica).
    if (mode.mode !== 'bot') {
      await appendMessage(
        ownerUserId,
        message.from,
        'inbound',
        inboundBody(message),
        null,
        message.id,
      );
      await recordInboundActivity(ownerUserId, message.from);
      await finishMessage(message.id);
      return mode.mode === 'advisor' ? 'advisor' : 'closed';
    }

    // Modo bot: el historial es secundario, asi que no debe tumbar la
    // respuesta. Se guarda mejor-esfuerzo.
    try {
      await appendMessage(
        ownerUserId,
        message.from,
        'inbound',
        inboundBody(message),
        null,
        message.id,
      );
    } catch (historyError) {
      console.error('[chatbot] historial entrante no guardado:', historyError);
    }

    try {
      await recordInboundActivity(ownerUserId, message.from);
    } catch (activityError) {
      console.error('[chatbot] actividad entrante no guardada:', activityError);
    }

    const hasWelcomed = await getHasWelcomed(ownerUserId, message.from);

    const reply =
      message.body !== null
        ? await respondToMessage(
            ownerUserId,
            message.body,
            hasWelcomed,
            message.from,
          )
        : {
            messages: buildMediaReply(message.mediaKind),
            hasWelcomed,
          };

    await sendMetaMessages({
      phoneNumberId: config.phoneNumberId,
      accessToken: config.accessToken,
      to: message.from,
      messages: reply.messages,
    });

    // Las respuestas del bot se guardan mejor-esfuerzo: si fallan, el mensaje
    // ya salio y no queremos que un error de historial provoque un reintento
    // (eso duplicaria la respuesta al cliente).
    try {
      for (const outgoing of reply.messages) {
        const history = outgoingHistory(outgoing);
        await appendMessage(
          ownerUserId,
          message.from,
          'bot',
          history.body,
          history.media,
        );
      }
      await touchActivity(ownerUserId, message.from);
    } catch (historyError) {
      console.error('[chatbot] historial saliente no guardado:', historyError);
    }

    if (reply.hasWelcomed !== hasWelcomed) {
      await setHasWelcomed(ownerUserId, message.from, reply.hasWelcomed);
    }

    // Solo aqui se marca como procesado: las respuestas ya salieron.
    await finishMessage(message.id);

    return 'processed';
  } catch (error) {
    if (error instanceof DedupUnavailableError) {
      throw error;
    }

    // Nunca se marca 'done' en caso de error: se borra la fila (o se deja
    // vencer por lease) para que el reintento de Meta pueda volver a tomar el
    // claim. Es la unica forma de que un fallo no deje el mensaje sin procesar.
    if (error instanceof MetaApiError && error.permanent) {
      console.error(
        `[chatbot] Mensaje ${message.id} no enviado (${error.code}), claim liberado:`,
        error.message,
      );
    } else {
      console.error(
        `[chatbot] Mensaje ${message.id} fallo, claim liberado:`,
        error,
      );
    }

    await releaseMessage(message.id);
    throw error;
  }
};

// ---------------------------------------------------------------------------
// Recepción de mensajes (POST).
// ---------------------------------------------------------------------------
export async function POST(request: Request) {
  let config: MetaConfig;

  try {
    config = getMetaConfig();
  } catch (error) {
    console.error('[chatbot] webhook POST sin configuracion Meta:', error);
    return NextResponse.json(
      { error: 'Configuracion de Meta Cloud API incompleta.' },
      { status: 500 },
    );
  }

  // El cuerpo debe leerse crudo: la firma se calcula sobre los bytes exactos.
  const rawBody = await request.text();

  if (!isValidSignature(config.appSecret, rawBody, request.headers.get('x-hub-signature-256'))) {
    console.warn('[chatbot] webhook: firma invalida, mensaje rechazado.');
    return NextResponse.json({ error: 'Firma invalida.' }, { status: 401 });
  }

  let payload: unknown;

  try {
    payload = JSON.parse(rawBody);
  } catch {
    // Payload corrupto: no hay nada que procesar, no tiene sentido reintentar.
    return NextResponse.json({ error: 'JSON invalido.' }, { status: 400 });
  }

  if (!config.ownerUserId) {
    console.error(
      '[chatbot] webhook: falta CHATBOT_OWNER_USER_ID, no se puede responder.',
    );
    return NextResponse.json(
      { error: 'CHATBOT_OWNER_USER_ID no esta definido.' },
      { status: 500 },
    );
  }

  const messages = extractIncomingMessages(payload, config.phoneNumberId);

  // Diagnostico temporal: captura por que Meta no llega a las respuestas.
  // TODO(quitar): solo para depurar en produccion.
  try {
    const bodyAny = payload as {
      object?: string;
      entry?: Array<{
        changes?: Array<{ field?: string; value?: { metadata?: { phone_number_id?: string } } }>;
      }>;
    };
    const fields: string[] = [];
    const phoneIds: string[] = [];
    let msgCount = 0;
    for (const entry of bodyAny.entry ?? []) {
      for (const change of entry.changes ?? []) {
        if (change?.field) fields.push(change.field);
        const pid = change?.value?.metadata?.phone_number_id;
        if (pid) phoneIds.push(pid);
      }
    }
    const supabaseDebug = await import('@/utils/supabase/admin');
    const admin = await supabaseDebug.getSupabaseAdmin();
    await admin.from('chatbot_webhook_debug').insert({
      payload_object: bodyAny.object ?? null,
      entry_count: bodyAny.entry?.length ?? 0,
      change_fields: fields,
      msg_count: messages.length,
      configured_phone_number_id: config.phoneNumberId,
      payload_phone_number_ids: phoneIds,
      detail: JSON.stringify(bodyAny).slice(0, 4000),
    });
  } catch (debugError) {
    console.error('[chatbot] webhook debug insert error:', debugError);
  }

  if (messages.length === 0) {
    return NextResponse.json({ received: true });
  }

  // Los mensajes se procesan en orden. Un fallo detiene el lote para que
  // Meta reintente el webhook completo y no quede ninguno a medias.
  for (const message of messages) {
    try {
      await processMessage(config, message);
    } catch (error) {
      if (error instanceof DedupUnavailableError) {
        // Fail-closed: sin deduplicacion no se responde, para no duplicar.
        console.error('[chatbot] webhook sin deduplicacion disponible:', error);
        return NextResponse.json(
          { error: 'Deduplicacion no disponible.' },
          { status: 500 },
        );
      }

      console.error(`[chatbot] webhook error procesando ${message.id}:`, error);
      return NextResponse.json({ error: 'Error procesando el mensaje.' }, { status: 500 });
    }
  }

  // Limpieza de filas viejas fuera del camino de la respuesta.
  after(() => cleanupOldProcessedMessages());

  return NextResponse.json({ received: true });
}
