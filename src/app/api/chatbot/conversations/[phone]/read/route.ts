import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/data/getUserIdServer';
import { markConversationRead } from '@/lib/chatbot/conversation';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const resolveOwnerUserId = async (): Promise<string | null> => {
  const envOwner = (process.env.CHATBOT_OWNER_USER_ID ?? '').trim();
  if (envOwner) {
    return envOwner;
  }
  return getUserId();
};

// Marca la conversación como leída (el asesor abrió el chat).
export async function POST(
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
    await markConversationRead(ownerUserId, phone);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('[chatbot] mark read error:', error);
    return NextResponse.json(
      { error: 'No se pudo marcar como leido.' },
      { status: 500 },
    );
  }
}
