import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/data/getUserIdServer';
import {
  appendMessage,
  getConversationState,
  touchActivity,
} from '@/lib/chatbot/conversation';
import { getMetaConfig } from '@/lib/chatbot/meta-config';
import { MetaApiError, sendMetaMessages } from '@/lib/chatbot/meta-sender';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const HOURS_24_MS = 24 * 60 * 60 * 1000;

const resolveOwnerUserId = async (): Promise<string | null> => {
  const envOwner = (process.env.CHATBOT_OWNER_USER_ID ?? '').trim();
  if (envOwner) {
    return envOwner;
  }
  return getUserId();
};

// El asesor responde al WhatsApp del cliente. Reutiliza `sendMetaMessages`, que
// ya normaliza el formato de México (521 → 52) y respeta la ventana de 24 h.
export async function POST(
  req: NextRequest,
  props: { params: Promise<{ phone: string }> },
) {
  const params = await props.params;
  const userId = await getUserId();

  if (!userId) {
    return NextResponse.json(
      { error: 'Usuario no autenticado.' },
      { status: 401 },
    );
  }

  const ownerUserId = (await resolveOwnerUserId()) ?? userId;
  const phone = decodeURIComponent(params.phone);

  let body: { body?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Cuerpo no valido.' },
      { status: 400 },
    );
  }

  const text = typeof body.body === 'string' ? body.body.trim() : '';
  if (!text) {
    return NextResponse.json({ error: 'Mensaje vacio.' }, { status: 400 });
  }

  // Regla de la ventana de 24 horas de Meta: solo se puede responder con texto
  // libre dentro de las 24 h desde el último mensaje del cliente.
  const state = await getConversationState(ownerUserId, phone);
  const lastClientMs = state.lastClientMessageAt
    ? Date.parse(state.lastClientMessageAt)
    : 0;
  const withinWindow =
    Number.isFinite(lastClientMs) &&
    lastClientMs > 0 &&
    Date.now() - lastClientMs < HOURS_24_MS;

  if (!withinWindow) {
    return NextResponse.json(
      {
        error:
          'La ventana de 24 horas expiro. Solo puedes enviar una plantilla aprobada.',
      },
      { status: 410 },
    );
  }

  let config;
  try {
    config = getMetaConfig();
  } catch (error) {
    console.error('[chatbot] advisor send sin configuracion Meta:', error);
    return NextResponse.json(
      { error: 'Configuracion de Meta Cloud API incompleta.' },
      { status: 500 },
    );
  }

  try {
    await sendMetaMessages({
      phoneNumberId: config.phoneNumberId,
      accessToken: config.accessToken,
      to: phone,
      messages: [text],
    });
  } catch (error) {
    if (error instanceof MetaApiError && error.permanent) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    console.error('[chatbot] advisor send error:', error);
    return NextResponse.json(
      { error: 'No se pudo enviar el mensaje.' },
      { status: 502 },
    );
  }

  // Guarda la respuesta del asesor en el historial (mejor esfuerzo).
  try {
    await appendMessage(ownerUserId, phone, 'advisor', text);
    await touchActivity(ownerUserId, phone);
  } catch (error) {
    console.error('[chatbot] advisor history error:', error);
  }

  return NextResponse.json({ ok: true });
}
