import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/data/getUserIdServer';
import {
  getConversationState,
  listMessages,
  setConversationMode,
  type ConversationMode,
} from '@/lib/chatbot/conversation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const resolveOwnerUserId = async (): Promise<string | null> => {
  const envOwner = (process.env.CHATBOT_OWNER_USER_ID ?? '').trim();
  if (envOwner) {
    return envOwner;
  }
  return getUserId();
};

const VALID_MODES: ConversationMode[] = ['bot', 'advisor', 'closed'];

export async function GET(
  _: NextRequest,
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

  try {
    const state = await getConversationState(ownerUserId, phone);
    const messages = await listMessages(ownerUserId, phone);

    return NextResponse.json({
      conversation: { contactPhone: phone, ...state },
      messages,
    });
  } catch (error) {
    console.error('[chatbot] get conversation error:', error);
    return NextResponse.json(
      { error: 'No se pudo cargar el chat.' },
      { status: 500 },
    );
  }
}

export async function PATCH(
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

  let body: { mode?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Cuerpo no valido.' },
      { status: 400 },
    );
  }

  if (
    typeof body.mode !== 'string' ||
    !VALID_MODES.includes(body.mode as ConversationMode)
  ) {
    return NextResponse.json({ error: 'Modo no valido.' }, { status: 400 });
  }

  await setConversationMode(ownerUserId, phone, body.mode as ConversationMode);

  return NextResponse.json({ ok: true, mode: body.mode });
}
