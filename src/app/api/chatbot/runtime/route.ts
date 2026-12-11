import { NextResponse } from 'next/server';
import { getUserId } from '@/data/getUserIdServer';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const getAssistantRuntime = async () => {
  const runtimeModule = await import('@/lib/chatbot/runtime');
  return runtimeModule.chatbotRuntime;
};

export async function GET() {
  const userId = await getUserId();

  if (!userId) {
    return NextResponse.json(
      { error: 'Usuario no autenticado.' },
      { status: 401 },
    );
  }

  const assistantRuntime = await getAssistantRuntime();
  return NextResponse.json(assistantRuntime.getState());
}

export async function POST() {
  const userId = await getUserId();

  if (!userId) {
    return NextResponse.json(
      { error: 'Usuario no autenticado.' },
      { status: 401 },
    );
  }

  const assistantRuntime = await getAssistantRuntime();
  const state = await assistantRuntime.start(userId);

  return NextResponse.json(state);
}

export async function DELETE() {
  const userId = await getUserId();

  if (!userId) {
    return NextResponse.json(
      { error: 'Usuario no autenticado.' },
      { status: 401 },
    );
  }

  const assistantRuntime = await getAssistantRuntime();
  const state = await assistantRuntime.stop();

  return NextResponse.json(state);
}
