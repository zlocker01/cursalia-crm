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

export async function POST(request: Request) {
  const userId = await getUserId();

  if (!userId) {
    return NextResponse.json(
      { error: 'Usuario no autenticado.' },
      { status: 401 },
    );
  }

  // Opcional: la UI puede pedir un QR nuevo (borra la sesion de Baileys).
  let forceNewQr = false;
  try {
    const rawBody = await request.text();
    if (rawBody) {
      const parsed = JSON.parse(rawBody) as { forceNewQr?: unknown };
      forceNewQr = parsed?.forceNewQr === true;
    }
  } catch {
    // Cuerpo no valido: arrancamos sin forzar QR nuevo.
  }

  const assistantRuntime = await getAssistantRuntime();
  const state = await assistantRuntime.start(userId, { forceNewQr });

  // En modo Baileys, `start()` ya esperó a que el provider emitiera el QR,
  // pero la función de Vercel se congela en cuanto se responde. Mantenemos
  // viva la instancia hasta que el usuario escanee y WhatsApp confirme la
  // vinculación. En modo Meta no hay nada que esperar.
  if (state.provider === 'baileys') {
    after(() => assistantRuntime.waitForConnection(60_000));
  }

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
  const state = await assistantRuntime.stop(userId);

  return NextResponse.json(state);
}
