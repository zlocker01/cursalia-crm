import { NextResponse } from 'next/server';
import { getUserId } from '@/data/getUserIdServer';
import { getMissingMetaConfig, getMetaConfig } from '@/lib/chatbot/meta-config';
import { resolveChatbotProvider } from '@/lib/chatbot/provider';
import {
  diagnoseMetaConnection,
  verifyMetaConnection,
} from '@/lib/chatbot/meta-sender';
import { getSupabaseAdmin } from '@/utils/supabase/admin';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 30;

const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_BASE_URL ?? 'http://localhost:3000'
).replace(/\/+$/, '');

// Diagnostico de la configuracion de Meta Cloud API para la pantalla del
// asistente: que variables faltan, si el token sirve y que webhook registrar.
export async function GET() {
  const userId = await getUserId();

  if (!userId) {
    return NextResponse.json(
      { error: 'Usuario no autenticado.' },
      { status: 401 },
    );
  }

  const provider = resolveChatbotProvider();

  if (provider !== 'meta') {
    return NextResponse.json({
      provider,
      configured: false,
      missing: [],
      webhookUrl: `${APP_BASE_URL}/api/chatbot/webhook`,
      verifyToken: null,
      displayPhoneNumber: null,
      connectionOk: false,
    });
  }

  const missing = getMissingMetaConfig();

  if (missing.length) {
    return NextResponse.json({
      provider,
      configured: false,
      missing,
      webhookUrl: `${APP_BASE_URL}/api/chatbot/webhook`,
      verifyToken: null,
      displayPhoneNumber: null,
      connectionOk: false,
    });
  }

  // Ya sabemos que las cuatro variables estan; leemos la configuracion.
  const config = getMetaConfig();

  const displayPhoneNumber = await verifyMetaConnection(
    config.phoneNumberId,
    config.accessToken,
  );

  // Diagnostico temporal: guardamos el estado real del numero y su WABA para
  // ver por que Meta no entrega los mensajes reales al webhook.
  try {
    const diagnostic = await diagnoseMetaConnection(
      config.phoneNumberId,
      config.accessToken,
    );
    const admin = await getSupabaseAdmin();
    await admin.from('chatbot_meta_diagnostic').insert({
      phone_number_id: config.phoneNumberId,
      result: diagnostic,
    });
  } catch (diagnosticError) {
    console.error('[chatbot] meta diagnostic error:', diagnosticError);
  }

  return NextResponse.json({
    provider,
    configured: true,
    missing: [],
    webhookUrl: `${APP_BASE_URL}/api/chatbot/webhook`,
    verifyToken: config.verifyToken,
    displayPhoneNumber,
    connectionOk: displayPhoneNumber !== null,
  });
}
