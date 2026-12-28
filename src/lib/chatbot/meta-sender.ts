import type {
  ChatbotInteractive,
  ChatbotOutgoingMessage,
} from '@/interfaces/chatbot/ChatbotRuntime';

// Cliente mínimo de WhatsApp Cloud API (Meta) para enviar mensajes.
//
// Solo se usa fuera del webhook: el webhook calcula las respuestas con
// `@/lib/chatbot/flows` y aquí las serializamos hacia Graph API.

// Versión por defecto de Graph API. Se puede fijar otra con
// META_GRAPH_API_VERSION si Meta da de baja la actual.
const DEFAULT_GRAPH_API_VERSION = 'v23.0';

// Límite de caracteres de un mensaje de texto en WhatsApp.
const MAX_TEXT_LENGTH = 4096;

const graphApiBase = (): string => {
  const explicit = (process.env.META_GRAPH_API_VERSION ?? '').trim();
  const version = explicit || DEFAULT_GRAPH_API_VERSION;
  return `https://graph.facebook.com/${version}`;
};

// Detecta el tipo de medio a partir de la URL para la API de Meta.
const resolveMediaType = (url: string): 'image' | 'video' | 'audio' | 'document' => {
  const cleanUrl = url.split('?')[0].split('#')[0].toLowerCase();

  if (/\.(mp4|mov|avi|webm|3gp)$/.test(cleanUrl)) {
    return 'video';
  }

  if (/\.(mp3|ogg|oga|wav|m4a|aac|opus)$/.test(cleanUrl)) {
    return 'audio';
  }

  if (/\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|csv|zip)$/.test(cleanUrl)) {
    return 'document';
  }

  // Por defecto imagen: es lo más habitual en el contenido del CRM.
  return 'image';
};

// Parte un texto largo en trozos dentro del límite de WhatsApp, respetando
// los saltos de línea para no cortar en medio de una frase cuando se pueda.
const chunkText = (text: string): string[] => {
  if (text.length <= MAX_TEXT_LENGTH) {
    return [text];
  }

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > MAX_TEXT_LENGTH) {
    const slice = remaining.slice(0, MAX_TEXT_LENGTH);
    const breakAt = slice.lastIndexOf('\n');

    if (breakAt > 0) {
      chunks.push(remaining.slice(0, breakAt));
      remaining = remaining.slice(breakAt + 1);
      continue;
    }

    chunks.push(slice);
    remaining = remaining.slice(MAX_TEXT_LENGTH);
  }

  if (remaining.trim()) {
    chunks.push(remaining);
  }

  return chunks;
};

type MetaPayload =
  | {
      messaging_product: 'whatsapp';
      messaging_type: 'response';
      recipient_type: 'individual';
      to: string;
      type: 'text';
      text: { preview_url: boolean; body: string };
    }
  | {
      messaging_product: 'whatsapp';
      messaging_type: 'response';
      recipient_type: 'individual';
      to: string;
      type: 'image' | 'video' | 'audio' | 'document';
      image?: { link: string; caption?: string };
      video?: { link: string; caption?: string };
      audio?: { link: string };
      document?: { link: string; caption?: string };
    }
  | {
      messaging_product: 'whatsapp';
      messaging_type: 'response';
      recipient_type: 'individual';
      to: string;
      type: 'interactive';
      interactive: {
        type: 'button' | 'list';
        body: { text: string };
        action:
          | {
              buttons: Array<{
                type: 'reply';
                reply: { id: string; title: string };
              }>;
            }
          | {
              button: string;
              sections: Array<{
                title: string;
                rows: Array<{ id: string; title: string; description?: string }>;
              }>;
            };
      };
    };

// Serializa un mensaje interactivo hacia la forma que espera Graph API.
const buildInteractivePayload = (
  to: string,
  interactive: ChatbotInteractive,
): MetaPayload => {
  if (interactive.type === 'button') {
    return {
      messaging_product: 'whatsapp',
      messaging_type: 'response',
      recipient_type: 'individual',
      to,
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: interactive.body.slice(0, 1024) },
        action: {
          buttons: interactive.buttons.slice(0, 3).map((button) => ({
            type: 'reply' as const,
            reply: {
              id: button.id.slice(0, 256),
              title: button.title.slice(0, 20),
            },
          })),
        },
      },
    };
  }

  return {
    messaging_product: 'whatsapp',
    messaging_type: 'response',
    recipient_type: 'individual',
    to,
    type: 'interactive',
    interactive: {
      type: 'list',
      body: { text: interactive.body.slice(0, 1024) },
      action: {
        button: interactive.buttonText.slice(0, 20),
        sections: interactive.sections.slice(0, 10).map((section) => ({
          title: section.title.slice(0, 24),
          rows: section.rows.slice(0, 10).map((row) => ({
            id: row.id.slice(0, 200),
            title: row.title.slice(0, 24),
          })),
        })),
      },
    },
  };
};

const buildPayloads = (
  to: string,
  messages: ChatbotOutgoingMessage[],
): MetaPayload[] => {
  const payloads: MetaPayload[] = [];

  for (const message of messages) {
    if (typeof message === 'string') {
      for (const body of chunkText(message)) {
        if (!body.trim()) {
          continue;
        }

        payloads.push({
          messaging_product: 'whatsapp',
          messaging_type: 'response',
          recipient_type: 'individual',
          to,
          type: 'text',
          // WhatsApp formatea *negrita* _cursiva~ tachado~ ``código`` de
          // forma nativa, así que el texto del flujo se envía tal cual.
          text: { preview_url: true, body },
        });
      }
      continue;
    }

    if ('interactive' in message) {
      payloads.push(buildInteractivePayload(to, message.interactive));
      continue;
    }

    const body = message.body?.trim();

    if (!message.media) {
      if (body) {
        for (const chunk of chunkText(body)) {
          payloads.push({
            messaging_product: 'whatsapp',
            messaging_type: 'response',
            recipient_type: 'individual',
            to,
            type: 'text',
            text: { preview_url: true, body: chunk },
          });
        }
      }
      continue;
    }

    const mediaType = resolveMediaType(message.media);

    if (mediaType === 'audio') {
      payloads.push({
        messaging_product: 'whatsapp',
        messaging_type: 'response',
        recipient_type: 'individual',
        to,
        type: 'audio',
        audio: { link: message.media },
      });
      continue;
    }

    payloads.push({
      messaging_product: 'whatsapp',
      messaging_type: 'response',
      recipient_type: 'individual',
      to,
      type: mediaType,
      ...(mediaType === 'image'
        ? { image: { link: message.media, ...(body ? { caption: body } : {}) } }
        : mediaType === 'video'
          ? { video: { link: message.media, ...(body ? { caption: body } : {}) } }
          : { document: { link: message.media, ...(body ? { caption: body } : {}) } }),
    });
  }

  return payloads;
};

export interface SendMetaMessagesOptions {
  phoneNumberId: string;
  accessToken: string;
  to: string;
  messages: ChatbotOutgoingMessage[];
}

export class MetaApiError extends Error {
  readonly code: number | null;
  // true cuando reintentar nunca va a funcionar (p. ej. ventana de 24 h
  // expirada): el webhook debe marcar el mensaje como procesado y no liberar
  // el claim, porque Meta volvería a fallar igual.
  readonly permanent: boolean;

  constructor(
    message: string,
    code: number | null = null,
    permanent = false,
  ) {
    super(message);
    this.name = 'MetaApiError';
    this.code = code;
    this.permanent = permanent;
  }
}

// Errores de Meta que no se resuelven reintentando: la sesión de 24 h con el
// usuario expiró y sólo una plantilla aprobada podría volver a escribirle.
const isPermanentSendError = (error: MetaApiError): boolean =>
  error.code === 131047 ||
  /session has expired|session expired/i.test(error.message);

// México entrega el `from` del webhook con el prefijo de móvil antiguo
// (521 + 10 dígitos), pero la lista de permitidos de Meta guarda el número
// como 52 + 10 dígitos. Comparar dígitos crudos produce (#131030)
// "Recipient phone number not in allowed list" en modo test — verificado con
// envíos A/B en Graph API Explorer. Se normaliza aquí, en el único punto de
// envío. Sólo aplica a 521 + 10 dígitos: México es el único país con código
// 52 y ningún número nacional válido tiene 11 dígitos, así que la regla no
// toca otros formatos.
const normalizeRecipient = (to: string): string => {
  const digits = to.replace(/^\+/, '');
  return /^521\d{10}$/.test(digits) ? `52${digits.slice(3)}` : to;
};

// Envía los mensajes en orden. Lanza si Graph API devuelve error, para que el
// webhook pueda liberar el claim y dejar que Meta reintente.
export const sendMetaMessages = async ({
  phoneNumberId,
  accessToken,
  to,
  messages,
}: SendMetaMessagesOptions): Promise<void> => {
  const recipient = normalizeRecipient(to);

  if (recipient !== to) {
    console.log(`[chatbot] destinatario normalizado 521→52: ${to} -> ${recipient}`);
  }

  const payloads = buildPayloads(recipient, messages);

  for (const payload of payloads) {
    const response = await fetch(
      `${graphApiBase()}/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        // Graph API no debería tardar, pero no dejamos que cuelgue el webhook.
        signal: AbortSignal.timeout(15_000),
      },
    );

    const result = (await response.json().catch(() => null)) as {
      error?: { message?: string; code?: number; type?: string };
      messages?: Array<{ id?: string }>;
    } | null;

    if (!response.ok || result?.error) {
      const detail =
        result?.error?.message ??
        `HTTP ${response.status} al enviar por WhatsApp Cloud API`;
      const error = new MetaApiError(detail, result?.error?.code ?? null);

      if (isPermanentSendError(error)) {
        throw new MetaApiError(detail, error.code, true);
      }

      throw error;
    }
  }
};

// TEMPORAL: WABA ID (Messaging account ID) que nos paso el usuario.
const KNOWN_WABA_ID = '2721757038283392';

// Diagnostico temporal para ver por que Graph API no entrega mensajes reales:
// revisa el numero, descubrimos el/los WABA via debug_token y consultamos las
// apps suscritas a esos WABA (que es lo que decide si Meta entrega webhooks).
// Ademas suscribe la app al WABA conocido si aun no lo esta.
export const diagnoseMetaConnection = async (
  phoneNumberId: string,
  accessToken: string,
): Promise<Record<string, unknown>> => {
  const base = graphApiBase();
  const token = encodeURIComponent(accessToken);
  const result: Record<string, unknown> = {};

  const getJson = async (url: string, init?: RequestInit) => {
    const res = await fetch(url, {
      ...init,
      signal: AbortSignal.timeout(10_000),
    });
    return res.json().catch(() => null);
  };

  try {
    result.phone = await getJson(
      `${base}/${phoneNumberId}?fields=display_phone_number,verified_name,platform_type,code_verification_status,quality_rating&access_token=${token}`,
    );

    // debug_token revela el app_id y los scopes con sus target_ids (WABA IDs).
    const debugToken = (await getJson(
      `${base}/debug_token?input_token=${token}&access_token=${token}`,
    )) as {
      data?: {
        app_id?: string;
        granular_scopes?: Array<{
          scope?: string;
          target_ids?: string[];
        }>;
      };
    } | null;
    result.debugToken = debugToken;

    const wabaIds = new Set<string>([KNOWN_WABA_ID]);
    for (const scope of debugToken?.data?.granular_scopes ?? []) {
      if (
        scope.scope === 'whatsapp_business_messaging' ||
        scope.scope === 'whatsapp_business_management'
      ) {
        for (const id of scope.target_ids ?? []) {
          wabaIds.add(id);
        }
      }
    }
    result.wabaCandidates = [...wabaIds];

    const wabaDiagnostics: Record<string, unknown> = {};
    for (const wabaId of wabaIds) {
      const wabaInfo = await getJson(
        `${base}/${wabaId}?fields=id,name,account_review_status&access_token=${token}`,
      );

      wabaDiagnostics[wabaId] = {
        wabaInfo,
        subscribedApps: await getJson(
          `${base}/${wabaId}/subscribed_apps?access_token=${token}`,
        ),
        phoneNumbers: await getJson(
          `${base}/${wabaId}/phone_numbers?access_token=${token}`,
        ),
      };
    }
    result.wabaDiagnostics = wabaDiagnostics;
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
  }

  return result;
};

// Valida el token de acceso consultando el numero de telefono. Devuelve el
// numero en formato internacional (sin +) o null si las credenciales no sirven.
export const verifyMetaConnection = async (
  phoneNumberId: string,
  accessToken: string,
): Promise<string | null> => {
  try {
    const response = await fetch(
      `${graphApiBase()}/${phoneNumberId}?fields=display_phone_number&access_token=${encodeURIComponent(accessToken)}`,
      { signal: AbortSignal.timeout(10_000) },
    );

    if (!response.ok) {
      return null;
    }

    const result = (await response.json().catch(() => null)) as {
      display_phone_number?: string;
    } | null;

    return result?.display_phone_number ?? null;
  } catch (error) {
    console.error('[chatbot] verifyMetaConnection error:', error);
    return null;
  }
};
