// Acceso a las credenciales de WhatsApp Cloud API (Meta).
//
// PUNTO DE EXTENSION: hoy la configuracion vive en variables de entorno.
// Cuando se quiera pasar a multi-tenant (varios numeros -> varios usuarios),
// unicamente se cambia el interior de `getMetaConfig()` para que consulte
// Supabase por `phone_number_id`. El webhook y el resto del codigo no se
// tocan, porque siempre leen la configuracion desde aqui.
export interface MetaConfig {
  /** ID del numero de telefono de la app de Meta (phone_number_id). */
  phoneNumberId: string;
  /** Token de acceso permanente de la app (whatsapp_business_messaging). */
  accessToken: string;
  /** Token usado por Meta al verificar el webhook (hub.verify_token). */
  verifyToken: string;
  /** Secreto de la app para validar la firma X-Hub-Signature-256. */
  appSecret: string;
  /** Usuario del CRM dueño del bot (unico tenant por ahora). */
  ownerUserId: string | null;
}

const readEnv = (name: string): string => (process.env[name] ?? '').trim();

const buildConfig = (): MetaConfig => ({
  phoneNumberId: readEnv('META_PHONE_NUMBER_ID'),
  accessToken: readEnv('META_ACCESS_TOKEN'),
  verifyToken: readEnv('META_VERIFY_TOKEN'),
  appSecret: readEnv('META_APP_SECRET'),
  ownerUserId: readEnv('CHATBOT_OWNER_USER_ID') || null,
});

// Devuelve la configuracion. Lanza un error explicito si falta algo
// imprescindible para operar (nunca devuelve un valor a medias en silencio).
export const getMetaConfig = (): MetaConfig => {
  const config = buildConfig();
  const missing = getMissingMetaConfigFields(config);

  if (missing.length) {
    throw new Error(
      `Faltan variables de entorno de Meta Cloud API: ${missing.join(', ')}`,
    );
  }

  return config;
};

// Campos obligatorios para recibir y responder mensajes.
const REQUIRED_FIELDS: Array<keyof MetaConfig> = [
  'phoneNumberId',
  'accessToken',
  'verifyToken',
  'appSecret',
];

// Campos que faltan (o estan vacios). No lanza: sirve para que la UI muestre
// un diagnostico claro sin romper.
export const getMissingMetaConfigFields = (
  config: MetaConfig = buildConfig(),
): string[] =>
  REQUIRED_FIELDS.filter((field) => !config[field]).map(
    (field) => META_CONFIG_ENV_VARS[field],
  );

// Mapa campo -> variable de entorno (para mensajes de error y UI).
const META_CONFIG_ENV_VARS: Record<keyof MetaConfig, string> = {
  phoneNumberId: 'META_PHONE_NUMBER_ID',
  accessToken: 'META_ACCESS_TOKEN',
  verifyToken: 'META_VERIFY_TOKEN',
  appSecret: 'META_APP_SECRET',
  ownerUserId: 'CHATBOT_OWNER_USER_ID',
};

// Indica si Meta esta configurado y listo para usarse en produccion.
export const isMetaConfigured = (): boolean =>
  getMissingMetaConfigFields().length === 0;

// Devuelve las variables que faltan para poder mostrarlas en la UI.
export const getMissingMetaConfig = (): string[] =>
  getMissingMetaConfigFields();
