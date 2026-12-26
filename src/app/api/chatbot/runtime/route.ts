import { after, NextResponse } from 'next/server';
import { getUserId } from '@/data/getUserIdServer';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
// Ventana para que el usuario escanea el QR. Debe ser menor que el limite de
// duración de la función (300s por defecto con Fluid Compute).
export const maxDuration = 120;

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

  // `start()` ya esperó a que Baileys emitiera el QR, pero la función de
  // Vercel se congela en cuanto se responde. Mantenemos viva la instancia
  // hasta que el usuario escanee y WhatsApp confirme la vinculación.
  after(() => assistantRuntime.waitForConnection(60_000));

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
