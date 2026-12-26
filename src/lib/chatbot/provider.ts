// Selector del proveedor de WhatsApp del asistente.
//
// - 'baileys' -> conexion directa con QR (ideal en desarrollo local).
// - 'meta'    -> WhatsApp Cloud API oficial (produccion, sin QR).
//
// La decision se puede forzar con WHATSAPP_PROVIDER. Si no esta definido,
// usamos Meta en entornos serverless/produccion y Baileys en local.
export type ChatbotProviderKind = 'baileys' | 'meta';

const isServerlessOrProduction = (): boolean =>
  process.env.VERCEL === '1' ||
  Boolean(process.env.VERCEL_REGION) ||
  Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME) ||
  process.cwd().startsWith('/var/task') ||
  process.env.NODE_ENV === 'production';

export const resolveChatbotProvider = (): ChatbotProviderKind => {
  const forced = (process.env.WHATSAPP_PROVIDER ?? '').trim().toLowerCase();

  if (forced === 'baileys' || forced === 'meta') {
    return forced;
  }

  return isServerlessOrProduction() ? 'meta' : 'baileys';
};
