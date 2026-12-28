import { NextResponse } from 'next/server';
import { getUserId } from '@/data/getUserIdServer';
import { listConversations } from '@/lib/chatbot/conversation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Resuelve el usuario dueño del bot (mismo que usa el webhook). Single tenant:
// cae en CHATBOT_OWNER_USER_ID cuando está definido, si no, en el usuario actual.
const resolveOwnerUserId = async (): Promise<string | null> => {
  const envOwner = (process.env.CHATBOT_OWNER_USER_ID ?? '').trim();
  if (envOwner) {
    return envOwner;
  }
  return getUserId();
};

export async function GET() {
  const userId = await getUserId();

  if (!userId) {
    return NextResponse.json(
      { error: 'Usuario no autenticado.' },
      { status: 401 },
    );
  }

  const ownerUserId = await resolveOwnerUserId();

  try {
    const conversations = await listConversations(ownerUserId ?? userId);
    return NextResponse.json({ conversations });
  } catch (error) {
    console.error('[chatbot] list conversations error:', error);
    return NextResponse.json(
      { error: 'No se pudieron cargar los chats.' },
      { status: 500 },
    );
  }
}
