import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { getChatbotRuntimeConfigByUserId } from '@/data/chatbot/getChatbotRuntimeConfigByUserId';
import { CLINIC_NAME, CLINIC_SHORT_NAME } from '@/lib/brand';
import type {
  ChatbotBusinessData,
  ChatbotOutgoingMessage,
  ChatbotRuntimeState,
  ChatbotWorkingHour,
} from '@/interfaces/chatbot/ChatbotRuntime';

const IS_READ_ONLY_SERVERLESS_RUNTIME =
  process.env.VERCEL === '1' ||
  Boolean(process.env.VERCEL_REGION) ||
  Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME) ||
  process.cwd().startsWith('/var/task');

// En Vercel/AWS Lambda el directorio de la app es de solo lectura. BuilderBot
// y Baileys escriben sesiones, logs y el QR relativos a process.cwd(), así que
// redirigimos esas escrituras al único directorio escribible: /tmp.
if (IS_READ_ONLY_SERVERLESS_RUNTIME && process.cwd() !== '/tmp') {
  (process as unknown as { cwd: () => string }).cwd = () => '/tmp';
}

const BOT_RUNTIME_DIR = path.join(process.cwd(), '.whatsapp-bot', 'runtime');
const STATE_FILE = path.join(BOT_RUNTIME_DIR, 'state.json');
const BOT_INSTANCE_NAME = '.whatsapp-bot/runtime/dentista-crm';
// Puerto del servidor HTTP interno de BuilderBot. Debe ser distinto al del
// servidor de Next para evitar conflictos (Next usa 3000 por defecto).
const BOT_HTTP_PORT = Number(process.env.CHATBOT_HTTP_PORT ?? 3010);
// Cuánto esperamos (dentro de la petición) a que Baileys emita el QR antes de
// devolver el estado. Debe ser menor que `maxDuration` de la ruta en Vercel.
const FIRST_EVENT_TIMEOUT_MS = 20_000;

// Instrucciones mostradas en la UI mientras se espera el escaneo del QR.
// El provider las emite en inglés, aquí las mostramos en español.
const QR_SCAN_INSTRUCTIONS = [
  'Debes escanear el código QR.',
  'El código QR se actualiza cada minuto.',
];

type BuilderProvider = {
  on: (
    event: string,
    callback: (payload: any) => void | Promise<void>,
  ) => BuilderProvider;
  stop?: () => Promise<void> | void;
};

// Estado global del bot (BuilderBot lo expone como globalState en cada flujo).
// Lo usamos para "apagar el bot para todos" sin desconectar WhatsApp.
type FlowGlobalState = {
  get: <T>(key: string) => T | undefined;
  update: (payload: Record<string, unknown>) => Promise<void>;
};

type FlowMethods = {
  state: {
    get: <T>(key: string) => T | undefined;
    update: (payload: Record<string, unknown>) => Promise<void>;
  };
  flowDynamic: (messages: ChatbotOutgoingMessage[]) => Promise<void>;
  endFlow: (message?: string) => void | Promise<void>;
  globalState: FlowGlobalState;
};

type FlowBuilder = {
  addAction: (
    callback: (
      ctx: { body?: string; name?: string },
      methods: FlowMethods,
    ) => Promise<void>,
  ) => FlowBuilder;
  addAnswer: (message: string) => FlowBuilder;
};

// Instancia devuelta por createBot(). Expone httpServer() para arrancar el
// provider y globalStateHandler para togglear el estado global desde fuera.
type BuilderBotInstance = {
  httpServer: (port: number) => void;
  globalStateHandler?: {
    updateState: () => (payload: Record<string, unknown>) => Promise<void>;
  };
};

type BuilderBotDependencies = {
  EVENTS: Record<string, string>;
  MemoryDB: new () => unknown;
  addKeyword: (keyword: string) => FlowBuilder;
  createBot: (config: {
    flow: unknown;
    provider: BuilderProvider;
    database: unknown;
  }) => Promise<BuilderBotInstance>;
  createFlow: (flows: unknown[]) => unknown;
  createProvider: (
    ProviderClass: new (...args: unknown[]) => BuilderProvider,
    options: Record<string, unknown>,
  ) => BuilderProvider;
  BaileysProvider: new (...args: unknown[]) => BuilderProvider;
};

const loadBuilderBotDependencies =
  async (): Promise<BuilderBotDependencies> => {
    const botModule = await import('@builderbot/bot');
    const providerModule = await import('@builderbot/provider-baileys');

    return {
      EVENTS: botModule.EVENTS as Record<string, string>,
      MemoryDB: botModule.MemoryDB as new () => unknown,
      addKeyword: botModule.addKeyword as BuilderBotDependencies['addKeyword'],
      createBot: botModule.createBot as BuilderBotDependencies['createBot'],
      createFlow: botModule.createFlow as BuilderBotDependencies['createFlow'],
      createProvider:
        botModule.createProvider as BuilderBotDependencies['createProvider'],
      BaileysProvider:
        providerModule.BaileysProvider as unknown as BuilderBotDependencies['BaileysProvider'],
    };
  };

// El provider de BuilderBot 1.4.2 fija en su código una versión de WhatsApp Web
// ya caducada, lo que provoca el error "405 Connection Failure" al conectar y
// evita que se genere el QR. Resolvemos la versión viva desde web.whatsapp.com
// (mismo algoritmo que usa Baileys) y la inyectamos en el provider para
// sobrescribir la versión fija.
const resolveWhatsAppWebVersion = async (): Promise<
  [number, number, number] | null
> => {
  try {
    const response = await fetch('https://web.whatsapp.com/sw.js', {
      // Sin tope la petición podría colgar el arranque completo del bot.
      signal: AbortSignal.timeout(5_000),
      headers: {
        'sec-fetch-site': 'none',
        'user-agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      },
    });

    if (!response.ok) {
      return null;
    }

    const content = await response.text();
    const match = content.match(/\\?"client_revision\\?":\s*(\d+)/);

    if (!match?.[1]) {
      return null;
    }

    const version: [number, number, number] = [2, 3000, Number(match[1])];
    console.log('[chatbot] WhatsApp Web version:', version);

    return version;
  } catch (error) {
    console.warn(
      '[chatbot] No se pudo resolver la versión de WhatsApp Web:',
      error,
    );
    return null;
  }
};

const INITIAL_STATE: ChatbotRuntimeState = {
  status: 'stopped',
  enabled: false,
  ownerUserId: null,
  qrDataUrl: null,
  instructions: [],
  hostPhone: null,
  lastError: null,
  lastEventAt: null,
};

// URL base para enlaces que se comparten por WhatsApp (agendado, etc.).
const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_BASE_URL ?? 'http://localhost:3000'
).replace(/\/+$/, '');

const GREETING_KEYWORDS = [
  'hola',
  'buenas',
  'buenos dias',
  'buen dia',
  'hey',
  'saludos',
];
const MENU_KEYWORDS = [
  'menu',
  'inicio',
  'empezar',
  'opciones',
  'ayuda',
  'volver',
];

const SCHEDULE_KEYWORDS = [
  'horario',
  'horarios',
  'atienden',
  'abren',
  'cierran',
];
const SERVICES_KEYWORDS = [
  'servicio',
  'servicios',
  'tratamiento',
  'tratamientos',
];
const APPOINTMENT_KEYWORDS = [
  'cita',
  'citas',
  'agendar',
  'agenda',
  'reservar',
  'reserva',
];
const CONTACT_KEYWORDS = [
  'contacto',
  'telefono',
  'teléfono',
  'whatsapp',
  'direccion',
  'dirección',
  'ubicacion',
  'ubicación',
];
const FAQ_KEYWORDS = [
  'faq',
  'preguntas',
  'pregunta',
  'pago',
  'pagos',
  'precio',
  'precios',
];
const PROMOTIONS_KEYWORDS = [
  'promo',
  'promos',
  'promocion',
  'promociones',
  'descuento',
  'descuentos',
  'oferta',
  'ofertas',
  'paquete',
  'paquetes',
];

const normalizeText = (value: string | undefined): string =>
  (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

const includesAnyKeyword = (message: string, keywords: string[]) =>
  keywords.some((keyword) => message.includes(keyword));

const compactText = (value: string | undefined): string =>
  (value ?? '').replace(/\s+/g, ' ').trim();

const DAY_ORDER = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

const DAY_LABELS: Record<string, string> = {
  monday: 'Lunes',
  tuesday: 'Martes',
  wednesday: 'Miercoles',
  thursday: 'Jueves',
  friday: 'Viernes',
  saturday: 'Sabado',
  sunday: 'Domingo',
};

const formatTime = (value: string | null): string =>
  value ? value.slice(0, 5) : '';

const sortWorkingHours = (hours: ChatbotWorkingHour[]): ChatbotWorkingHour[] =>
  [...hours].sort(
    (a, b) => DAY_ORDER.indexOf(a.dayOfWeek) - DAY_ORDER.indexOf(b.dayOfWeek),
  );

// Construye una linea por cada dia laborable con su rango de horas.
const buildScheduleLines = (business: ChatbotBusinessData): string[] =>
  sortWorkingHours(business.workingHours)
    .filter((hour) => hour.isWorkingDay && hour.startTime && hour.endTime)
    .map((hour) => {
      const label = DAY_LABELS[hour.dayOfWeek] ?? hour.dayOfWeek;
      const time = `${formatTime(hour.startTime)} a ${formatTime(hour.endTime)}`;
      const breakTime =
        hour.breakStartTime && hour.breakEndTime
          ? ` (descanso ${formatTime(hour.breakStartTime)} a ${formatTime(hour.breakEndTime)})`
          : '';
      return `${label}: ${time}${breakTime}`;
    });

// Sugerencia que se agrega al final de cada respuesta para volver al menu.
const MENU_HINT = 'Escribe *menú* para ver las opciones o un número del *1 al 8* para elegir una.';

type MenuOption =
  | 'info'
  | 'schedule'
  | 'appointment'
  | 'faq'
  | 'promos'
  | 'services'
  | 'contact'
  | 'advisor';

// Mapa numero -> opcion (menú principal).
const MENU_OPTION_BY_NUMBER: Record<string, MenuOption> = {
  '1': 'info',
  '2': 'schedule',
  '3': 'appointment',
  '4': 'faq',
  '5': 'promos',
  '6': 'services',
  '7': 'contact',
  '8': 'advisor',
};

// Mapa palabra clave -> opcion (para quien prefiere escribir en vez de numerar).
const MENU_OPTION_KEYWORDS: { option: MenuOption; keywords: string[] }[] = [
  { option: 'advisor', keywords: ['asesor', 'hablar con alguien', 'hablar con una persona'] },
  {
    option: 'info',
    keywords: [
      'informacion',
      'info',
      'conocer',
      'sobre',
      'nosotros',
      'clinica',
      'acerca',
      'quienes',
    ],
  },
  { option: 'schedule', keywords: SCHEDULE_KEYWORDS },
  { option: 'appointment', keywords: APPOINTMENT_KEYWORDS },
  { option: 'faq', keywords: FAQ_KEYWORDS },
  { option: 'promos', keywords: PROMOTIONS_KEYWORDS },
  { option: 'services', keywords: SERVICES_KEYWORDS },
  { option: 'contact', keywords: CONTACT_KEYWORDS },
];

// Resuelve la opcion elegida por el cliente, ya sea por numero ("1") o por
// palabra clave ("horario"). Devuelve null si no coincide con ninguna opcion.
const resolveMenuOption = (normalizedMessage: string): MenuOption | null => {
  const digits = normalizedMessage.replace(/\D+/g, '');
  const hasLetters = /[a-z]/.test(normalizedMessage);

  if (!hasLetters && digits.length === 1 && MENU_OPTION_BY_NUMBER[digits]) {
    return MENU_OPTION_BY_NUMBER[digits];
  }

  const matched = MENU_OPTION_KEYWORDS.find(({ keywords }) =>
    includesAnyKeyword(normalizedMessage, keywords),
  );

  return matched?.option ?? null;
};

const buildMenuMessage = (): string =>
  [
    `🦷 *${CLINIC_NAME}*`,
    '',
    '¡Hola! Soy el asistente virtual de la clínica. 😊',
    'Elige una opción escribiendo su *número*:',
    '',
    '1️⃣ Conoce la clínica',
    '2️⃣ Horarios de atención 🕐',
    '3️⃣ Agendar una cita 📅',
    '4️⃣ Preguntas frecuentes ❓',
    '5️⃣ Promociones 🎁',
    '6️⃣ Servicios 🦷',
    '7️⃣ Ubicación y contacto 📍',
    '8️⃣ Hablar con un asesor',
    '',
    MENU_HINT,
  ].join('\n');

// Bienvenida: enviamos la imagen principal (hero) y despues el menú de opciones.
const buildWelcomeMessages = (
  business: ChatbotBusinessData,
): ChatbotOutgoingMessage[] => {
  const messages: ChatbotOutgoingMessage[] = [];

  if (business.heroImage) {
    messages.push({ media: business.heroImage });
  }

  messages.push(buildMenuMessage());

  return messages;
};

// Opcion 1: informacion de la clínica (about_sections) + imagenes de galeria.
const buildInfoMessages = (
  business: ChatbotBusinessData,
): ChatbotOutgoingMessage[] => {
  const messages: ChatbotOutgoingMessage[] = [
    `ℹ️ *Sobre ${CLINIC_SHORT_NAME}*`,
  ];
  const about = business.about;

  if (about?.description) {
    messages.push(
      about.title
        ? `*${compactText(about.title)}*\n${compactText(about.description)}`
        : compactText(about.description),
    );
  } else {
    messages.push('Pronto agregaremos mas informacion sobre la clinica.');
  }

  business.galleryImages
    .slice(0, 3)
    .forEach((image) => messages.push({ media: image }));

  messages.push(MENU_HINT);

  return messages;
};

// Opcion 2: horarios de atencion (working_hours).
const buildScheduleMessage = (
  business: ChatbotBusinessData,
): ChatbotOutgoingMessage[] => {
  const lines = buildScheduleLines(business);

  if (!lines.length) {
    return ['🕐 Todavia no tengo un horario configurado.', MENU_HINT];
  }

  return ['🕐 *Horarios de atención*', ...lines, MENU_HINT];
};

// Opcion 3: agendar cita, redirigiendo al flujo de citas de la app.
const buildAppointmentMessage = (): ChatbotOutgoingMessage[] => {
  const url = `${APP_BASE_URL}/citas`;

  const lines = [
    '📅 *Agenda tu cita*',
    `Abre el formulario para registrar tu cita: ${url}\nSelecciona un servicio o promoción, consulta las fechas y horarios disponibles y completa tus datos para confirmar la reserva.`,
    `La Ley Federal de Protección de Datos Personales en Posesión de los Particulares protege tus datos personales. Consulta nuestro aviso de privacidad completo aquí: ${APP_BASE_URL}/politica-de-uso-y-privacidad`,
    'Si necesitas comunicarte con un asesor, escribe *8*.',
    MENU_HINT,
  ];
  return [lines.join('\n\n')];
};

// Opcion 4: preguntas frecuentes (faq_items).
const buildFaqMessage = (
  business: ChatbotBusinessData,
): ChatbotOutgoingMessage[] => {
  if (!business.faqs.length) {
    return ['❓ Todavia no tengo preguntas frecuentes cargadas.', MENU_HINT];
  }

  return [
    '❓ *Preguntas frecuentes*',
    ...business.faqs
      .slice(0, 6)
      .map(
        (faq) => `• *${compactText(faq.question)}*\n${compactText(faq.answer)}`,
      ),
    MENU_HINT,
  ];
};

import {
  formatDurationHours,
} from "@/lib/duration";

// Opciones 5 y 6: una ficha de WhatsApp por promoción o servicio.
const buildCatalogMessage = (
  business: ChatbotBusinessData,
  section: 'promotions' | 'services',
): ChatbotOutgoingMessage[] => {
  const items = business[section];
  const promos = section === 'promotions';
  if (!items.length) {
    const empty = promos ? 'Por ahora no hay promociones activas.' : 'Por ahora no hay servicios publicados.';
    return [`${empty}\n\n${MENU_HINT}`];
  }

  return items.map((item, index) => {
    const body = [
      `*${compactText(item.title)}*`,
      compactText(item.description),
      item.price != null && `Precio: $${item.price}`,
      'discountPrice' in item && item.discountPrice != null && `Precio promocional: $${item.discountPrice}`,
      item.durationMinutes != null &&
        `Duración: ${formatDurationHours(item.durationMinutes)}`,
      item.targetAudience && `Dirigido a: ${item.targetAudience}`,
      'validUntil' in item && item.validUntil && `Válida hasta: ${item.validUntil}`,
      index === items.length - 1 && `\n${MENU_HINT}`,
    ].filter(Boolean).join('\n');

    return item.image ? { body, media: item.image } : { body };
  });
};

// Opcion 7: ubicacion y contacto (contact_sections).
const buildContactMessage = (
  business: ChatbotBusinessData,
): ChatbotOutgoingMessage[] => {
  const contact = business.contact;
  const lines = [
    contact?.address ? `📍 Dirección: ${contact.address}` : '',
    contact?.phone ? `📞 Teléfono: ${contact.phone}` : '',
    contact?.email ? `✉️ Correo: ${contact.email}` : '',
    contact?.instagram ? `📸 Instagram: ${contact.instagram}` : '',
    contact?.facebook ? `👍 Facebook: ${contact.facebook}` : '',
  ].filter(Boolean);

  if (!lines.length) {
    return ['📍 Todavia no tengo informacion de contacto cargada.', MENU_HINT];
  }

  return ['📍 *Ubicación y contacto*', ...lines, MENU_HINT];
};

// Intenta responder directamente si el mensaje coincide con alguna pregunta
// frecuente (comparando palabras significativas de la pregunta).
const findFaqAnswer = (
  business: ChatbotBusinessData,
  normalizedMessage: string,
): string | null => {
  const faq = business.faqs.find((entry) =>
    normalizeText(entry.question)
      .split(/\s+/)
      .filter((token) => token.length >= 5)
      .some((token) => normalizedMessage.includes(token)),
  );

  return faq ? compactText(faq.answer) : null;
};

const buildFallbackMessage = (): ChatbotOutgoingMessage[] => [
  '🤔 No encontré una respuesta exacta para eso.',
  MENU_HINT,
];

// Devuelve los mensajes correspondientes a la opcion elegida.
const buildOptionMessages = (
  business: ChatbotBusinessData,
  option: MenuOption,
): ChatbotOutgoingMessage[] => {
  switch (option) {
    case 'info':
      return buildInfoMessages(business);
    case 'schedule':
      return buildScheduleMessage(business);
    case 'appointment':
      return buildAppointmentMessage();
    case 'faq':
      return buildFaqMessage(business);
    case 'promos':
      return buildCatalogMessage(business, 'promotions');
    case 'services':
      return buildCatalogMessage(business, 'services');
    case 'contact':
      return buildContactMessage(business);
    case 'advisor': {
      const phone = business.contact?.phone?.trim();
      const email = business.contact?.email?.trim();
      const channels = [
        phone && `Llama al *${phone}*.`,
        email && `Escribe a ${email}.`,
      ].filter(Boolean);
      return [[
        '¿Necesitas atención personal?',
        channels.length ? channels.join('\n') : 'Por ahora no hay un teléfono ni un correo de asesoría publicado. Escribe *7* para consultar los demás datos de contacto.',
        MENU_HINT,
      ].join('\n\n')];
    }
  }
};

class ChatbotRuntimeService {
  private bot: BuilderBotInstance | null = null;
  private provider: BuilderProvider | null = null;
  private state: ChatbotRuntimeState = { ...INITIAL_STATE };
  private startingPromise: Promise<ChatbotRuntimeState> | null = null;
  // "Apagar para todos": cuando es true el flujo ignora los mensajes entrantes
  // sin desconectar la sesión de WhatsApp.
  private botOffForEveryone = false;
  // Último estado de conexión del provider, para restaurarlo al reactivar.
  private connectionStatus: ChatbotRuntimeState['status'] = 'starting';
  // Último QR generado, para poder mostrarlo de nuevo al reactivar.
  private lastQrDataUrl: string | null = null;
  // Resuelve cuando Baileys emite el primer evento relevante (QR, listo o
  // error). En Vercel la Lambda se congela al responder, así que debemos
  // esperarlo dentro de la petición para poder devolver el QR.
  private resolveFirstEvent: (() => void) | null = null;

  private signalFirstEvent() {
    const resolve = this.resolveFirstEvent;
    this.resolveFirstEvent = null;
    resolve?.();
  }

  // Esperas activas de "conexion establecida": se usan para mantener viva la
  // funcion de Vercel mientras el usuario escanea el QR.
  private readyWaiters: Array<() => void> = [];

  private signalReady() {
    const waiters = this.readyWaiters;
    this.readyWaiters = [];
    for (const waiter of waiters) {
      waiter();
    }
  }

  private updateState(partialState: Partial<ChatbotRuntimeState>) {
    this.state = {
      ...this.state,
      ...partialState,
      lastEventAt: new Date().toISOString(),
    };
    this.persistState();
  }

  // Las instancias de Vercel no comparten memoria (y /tmp se pierde en las
  // frias), así que guardamos el estado en disco para que el GET posterior al
  // POST pueda seguir mostrando el QR en lugar de volver al estado inicial.
  private persistState() {
    try {
      const fs = require('node:fs') as typeof import('node:fs');
      fs.mkdirSync(BOT_RUNTIME_DIR, { recursive: true });
      fs.writeFileSync(STATE_FILE, JSON.stringify(this.state));
    } catch {
      // Mejor esfuerzo: si no se puede escribir, seguimos con el estado en memoria.
    }
  }

  private loadPersistedState() {
    try {
      const fs = require('node:fs') as typeof import('node:fs');
      if (!fs.existsSync(STATE_FILE)) {
        return;
      }
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as ChatbotRuntimeState;
      if (parsed && typeof parsed.lastEventAt === 'string') {
        this.state = parsed;
        this.lastQrDataUrl = parsed.qrDataUrl ?? null;
        this.connectionStatus = parsed.status;
      }
    } catch {
      // Estado corrupto: ignoramos y arrancamos limpios.
    }
  }

  // Marca el bot como apagado/encendido para todos. Escribe en el globalState
  // de BuilderBot (misma técnica que la doc "turn off for everyone") y además
  // mantiene un flag local como respaldo.
  private async setBotOffForEveryone(off: boolean) {
    this.botOffForEveryone = off;

    try {
      const handler = this.bot?.globalStateHandler;
      await handler?.updateState()({ botOffForEveryOne: off });
    } catch (error) {
      console.error('AssistantRuntime setBotOffForEveryone error:', error);
    }
  }

  // Indica si el bot debe ignorar los mensajes entrantes.
  private isBotOff(methods: FlowMethods): boolean {
    if (this.botOffForEveryone) {
      return true;
    }

    const globalState = methods.globalState;
    return Boolean(globalState?.get<boolean>('botOffForEveryOne'));
  }

  // Acción de guardia para los flujos que no son de bienvenida: si el bot está
  // apagado, cierra el flujo para no responder.
  private async guardBotOff(methods: FlowMethods) {
    if (this.isBotOff(methods)) {
      await methods.endFlow();
    }
  }

  private setError(errorMessage: string, instructions: string[] = []) {
    this.updateState({
      status: 'error',
      enabled: false,
      qrDataUrl: null,
      lastError: errorMessage,
      instructions,
    });
  }

  private async ensureRuntimeDirectory() {
    await mkdir(BOT_RUNTIME_DIR, { recursive: true });

    // Baileys guarda las credenciales en `${name}_sessions` (resuelto contra
    // process.cwd()). Si encuentra un store valido se conecta en silencio y
    // NUNCA emite el evento `require_action` con el QR, por eso borramos todo
    // rastro de sesion antes de arrancar.
    const fs = require('node:fs') as typeof import('node:fs');

    for (const entry of fs.readdirSync(BOT_RUNTIME_DIR)) {
      if (entry.endsWith('_sessions') || entry.endsWith('.qr.png')) {
        fs.rmSync(path.join(BOT_RUNTIME_DIR, entry), {
          recursive: true,
          force: true,
        });
      }
    }

    // Version legacy: sesion creada en la raiz del proyecto (fuera de runtime/).
    const legacySessions = path.join(
      process.cwd(),
      `${BOT_INSTANCE_NAME.replace(/[\\/]/g, '_')}_sessions`,
    );
    if (fs.existsSync(legacySessions)) {
      fs.rmSync(legacySessions, { recursive: true, force: true });
    }
  }

  private bindProviderEvents(provider: BuilderProvider) {
    provider.on('require_action', async (payload) => {
      const qrValue = payload.payload?.qr;
      const qrDataUrl = qrValue
        ? await QRCode.toDataURL(qrValue, { margin: 1, width: 280 })
        : null;

      this.connectionStatus = 'waiting_qr';
      this.lastQrDataUrl = qrDataUrl;

      // El QR debe permanecer siempre presente y actualizado en la interfaz,
      // incluso con el bot apagado. Solo evitamos reactivar el estado (botón,
      // status) cuando está apagado para todos.
      if (this.botOffForEveryone) {
        this.updateState({ qrDataUrl, hostPhone: null });
        this.signalFirstEvent();
        return;
      }

      this.updateState({
        status: 'waiting_qr',
        enabled: true,
        qrDataUrl,
        // Al mostrarse el QR significa que no hay ningun numero vinculado.
        hostPhone: null,
        instructions: qrValue ? QR_SCAN_INSTRUCTIONS : payload.instructions,
        lastError: null,
      });

      this.signalFirstEvent();
    });

    provider.on('ready', () => {
      this.connectionStatus = 'connected';
      this.signalFirstEvent();
      this.signalReady();

      if (this.botOffForEveryone) {
        return;
      }

      // Conservamos el último QR para que siga presente en la interfaz.
      this.updateState({
        status: 'connected',
        enabled: true,
        instructions: ['WhatsApp conectado correctamente.'],
        lastError: null,
      });
    });

    provider.on('host', (host) => {
      this.updateState({
        hostPhone: host?.phone ? String(host.phone) : null,
      });
    });

    provider.on('notice', (notice) => {
      // BuilderBot emite un aviso "HTTP Server ON" cuyas instrucciones son las
      // rutas del servidor interno (un string con URLs como
      // "http://localhost:3010/..."). No aporta nada al usuario y, al ser un
      // string, getState() lo troceaba carácter por carácter en la UI. Lo
      // ignoramos.
      if (
        typeof notice?.title === 'string' &&
        notice.title.includes('HTTP Server')
      ) {
        return;
      }

      if (this.botOffForEveryone) {
        return;
      }

      const instructions = Array.isArray(notice?.instructions)
        ? notice.instructions
        : notice?.instructions
          ? [String(notice.instructions)]
          : [];

      if (instructions.length === 0) {
        return;
      }

      this.updateState({ instructions });
    });

    provider.on('auth_failure', (errorPayload) => {
      if (this.botOffForEveryone) {
        return;
      }

      const instructions = Array.isArray(errorPayload)
        ? errorPayload.map((item) => String(item))
        : [String(errorPayload)];

      this.setError(instructions.join(' '), instructions);
      this.signalFirstEvent();
      this.signalReady();
    });
  }

  private createWelcomeFlow(deps: BuilderBotDependencies) {
    return deps
      .addKeyword(deps.EVENTS.WELCOME)
      .addAction(async (ctx, methods) => {
        // "Apagar para todos": si el bot está apagado, ignoramos el mensaje y
        // cerramos el flujo para no responder.
        if (this.isBotOff(methods)) {
          await methods.endFlow();
          return;
        }

        const ownerUserId = this.state.ownerUserId;

        if (!ownerUserId) {
          methods.endFlow('El bot no tiene una cuenta del CRM asociada.');
          return;
        }

        const config = await getChatbotRuntimeConfigByUserId(ownerUserId);
        const business = config.business;
        const normalizedMessage = normalizeText(ctx.body);
        const hasWelcomed = methods.state.get<boolean>('hasWelcomed');

        // Primer contacto, saludo o peticion de menú: mostramos la bienvenida
        // (con imagen) y el menú de opciones numeradas.
        if (
          !hasWelcomed ||
          !normalizedMessage ||
          includesAnyKeyword(normalizedMessage, GREETING_KEYWORDS) ||
          includesAnyKeyword(normalizedMessage, MENU_KEYWORDS)
        ) {
          await methods.state.update({ hasWelcomed: true });
          await methods.flowDynamic(buildWelcomeMessages(business));
          return;
        }

        // El cliente eligio una opcion (por número o palabra clave).
        const option = resolveMenuOption(normalizedMessage);

        if (option) {
          await methods.flowDynamic(buildOptionMessages(business, option));
          return;
        }

        // Respuesta directa si el mensaje coincide con una pregunta frecuente.
        const faqAnswer = findFaqAnswer(business, normalizedMessage);

        if (faqAnswer) {
          await methods.flowDynamic([faqAnswer, MENU_HINT]);
          return;
        }

        await methods.flowDynamic(buildFallbackMessage());
      });
  }

  private createMediaFlow(deps: BuilderBotDependencies) {
    return deps
      .addKeyword(deps.EVENTS.MEDIA)
      .addAction((_ctx, methods) => this.guardBotOff(methods))
      .addAnswer(
        'Gracias por enviar un archivo. Por ahora me entiendo mejor con mensajes de texto. Si quieres, escribe tu consulta y te ayudo enseguida.',
      );
  }

  private createDocumentFlow(deps: BuilderBotDependencies) {
    return deps
      .addKeyword(deps.EVENTS.DOCUMENT)
      .addAction((_ctx, methods) => this.guardBotOff(methods))
      .addAnswer(
        'Recibi tu documento. Para responderte mejor, escribe tambien tu consulta en texto.',
      );
  }

  private createVoiceNoteFlow(deps: BuilderBotDependencies) {
    return deps
      .addKeyword(deps.EVENTS.VOICE_NOTE)
      .addAction((_ctx, methods) => this.guardBotOff(methods))
      .addAnswer(
        'Recibi tu nota de voz. En este flujo inicial me manejo mejor con texto, asi que puedes escribir tu consulta y sigo contigo.',
      );
  }

  // Flujo de la librería "turn off for everyone": al recibir el keyword
  // "botoff" se alterna el estado global y, si ya estaba apagado, se cierra el
  // flujo sin responder. Mantenemos sincronizado el estado que ve la interfaz.
  private createBotOffFlow(deps: BuilderBotDependencies) {
    return deps
      .addKeyword('botoff')
      .addAction(async (_ctx, methods) => {
        const wasOff = Boolean(
          methods.globalState?.get<boolean>('botOffForEveryOne'),
        );
        const nowOff = !wasOff;

        await methods.globalState?.update({ botOffForEveryOne: nowOff });
        this.botOffForEveryone = nowOff;

        this.updateState(
          nowOff
            ? { status: 'stopped', enabled: false, qrDataUrl: null }
            : {
                status: this.connectionStatus,
                enabled: true,
                qrDataUrl: this.lastQrDataUrl,
              },
        );

        // Igual que la doc: si ya estaba apagado (lo acabamos de encender),
        // cerramos el flujo para no responder.
        if (wasOff) {
          return methods.endFlow();
        }
      })
      .addAnswer(
        'Listo. El asistente quedo desactivado para todos. Envia "botoff" de nuevo para reactivarlo.',
      );
  }

  // Mantiene la peticion abierta hasta que WhatsApp confirme la vinculacion
  // (o agote el tiempo). Se usa con `after()` para que Vercel no congele la
  // instancia mientras el usuario escanea el QR.
  public waitForConnection(timeoutMs = 60_000): Promise<void> {
    if (this.connectionStatus === 'connected') {
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      this.readyWaiters.push(done);
    });
  }

  public getState(): ChatbotRuntimeState {
    // En una instancia fria de Vercel el estado en memoria esta vacio: lo
    // recuperamos del disco para no borrar el QR de la interfaz.
    if (!this.state.lastEventAt) {
      this.loadPersistedState();
    }

    return {
      ...this.state,
      instructions: [...this.state.instructions],
    };
  }

  public async start(ownerUserId: string): Promise<ChatbotRuntimeState> {
    if (this.startingPromise) {
      return this.startingPromise;
    }

    if (this.provider && this.bot && this.state.ownerUserId === ownerUserId) {
      // Ya hay una sesión viva para este usuario: solo reactivamos el bot
      // (no hace falta reconectar ni volver a escanear el QR).
      await this.setBotOffForEveryone(false);

      this.updateState({
        status: this.connectionStatus,
        enabled: true,
        qrDataUrl: this.lastQrDataUrl,
        lastError: null,
      });

      return this.getState();
    }

    this.startingPromise = this.startInternal(ownerUserId)
      .catch((error) => {
        const errorMessage =
          error instanceof Error
            ? error.message
            : 'No se pudo iniciar el runtime del asistente.';

        this.setError(errorMessage, [errorMessage]);
        return this.getState();
      })
      .finally(() => {
        this.startingPromise = null;
      });

    return this.startingPromise;
  }

  private async startInternal(
    ownerUserId: string,
  ): Promise<ChatbotRuntimeState> {
    if (this.provider || this.bot) {
      await this.teardown();
    }

    await this.ensureRuntimeDirectory();
    const deps = await loadBuilderBotDependencies();

    this.botOffForEveryone = false;
    this.connectionStatus = 'starting';
    this.lastQrDataUrl = null;

    // Se resuelve con el primer evento de Baileys (QR, conectado o error).
    const firstEvent = new Promise<void>((resolve) => {
      this.resolveFirstEvent = resolve;
    });

    this.state = {
      ...INITIAL_STATE,
      status: 'starting',
      enabled: true,
      ownerUserId,
      lastEventAt: new Date().toISOString(),
    };
    this.persistState();

    const waVersion = await resolveWhatsAppWebVersion();

    const adapterProvider = deps.createProvider(deps.BaileysProvider, {
      name: BOT_INSTANCE_NAME,
      writeMyself: 'none',
      ...(waVersion ? { version: waVersion } : {}),
      // Desactivar store de credenciales paraforzar la generacion de QR en cada inicio
      // Esto evita que el bot se conecte silenciosamente usando credenciales guardadas
      useBaileysStore: false,
    });

    this.bindProviderEvents(adapterProvider);

    const adapterFlow = deps.createFlow([
      this.createBotOffFlow(deps),
      this.createWelcomeFlow(deps),
      this.createMediaFlow(deps),
      this.createDocumentFlow(deps),
      this.createVoiceNoteFlow(deps),
    ]);

    const adapterDB = new deps.MemoryDB();
    const bot = await deps.createBot({
      flow: adapterFlow,
      provider: adapterProvider,
      database: adapterDB,
    });

    this.provider = adapterProvider;
    this.bot = bot;

    // Aseguramos que el flag de apagado quede limpio en el globalState del bot.
    await this.setBotOffForEveryone(false);

    // BuilderBot no arranca el provider en createBot(): es httpServer() el que
    // ejecuta initVendor() -> conexión con Baileys -> emisión del evento QR.
    bot.httpServer(BOT_HTTP_PORT);

    // En Vercel la función se congela en cuanto se responde la petición, así
    // que esperamos a que Baileys emita el QR (o falle) antes de devolver el
    // estado. Sin esto la interfaz siempre recibiría `qrDataUrl: null`.
    const timeout = new Promise<void>((resolve) => {
      setTimeout(resolve, FIRST_EVENT_TIMEOUT_MS);
    });

    await Promise.race([firstEvent, timeout]);

    this.resolveFirstEvent = null;

    return this.getState();
  }

  // Apaga el bot para todos sin desconectar WhatsApp: el provider de Baileys no
  // expone un stop real, así que marcamos el flag global para que los flujos
  // ignoren los mensajes entrantes.
  public async stop(): Promise<ChatbotRuntimeState> {
    await this.setBotOffForEveryone(true);

    this.updateState({
      status: 'stopped',
      enabled: false,
      qrDataUrl: this.lastQrDataUrl,
      instructions: [],
      lastError: null,
    });

    return this.getState();
  }

  // Desmontaje real de la sesión (cambio de usuario o reinicio).
  private async teardown() {
    try {
      if (this.provider?.stop) {
        await this.provider.stop();
      }
    } catch (error) {
      console.error('AssistantRuntime teardown error:', error);
    } finally {
      this.bot = null;
      this.provider = null;
      this.botOffForEveryone = false;
      this.connectionStatus = 'starting';
      this.lastQrDataUrl = null;
      this.resolveFirstEvent = null;
      // Libera las esperas de conexion pendientes al desmontar.
      this.signalReady();
      this.state = {
        ...INITIAL_STATE,
        lastEventAt: new Date().toISOString(),
      };
    }
  }
}

declare global {
  var __dentistaChatbotRuntime: ChatbotRuntimeService | undefined;
}

export const chatbotRuntime =
  globalThis.__dentistaChatbotRuntime ?? new ChatbotRuntimeService();

if (!globalThis.__dentistaChatbotRuntime) {
  globalThis.__dentistaChatbotRuntime = chatbotRuntime;
}
