import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { getChatbotRuntimeConfigByUserId } from '@/data/chatbot/getChatbotRuntimeConfigByUserId';
import type { ChatbotContext } from '@/interfaces/chatbot/ChatbotContext';
import type {
  ChatbotRuntimeConfiguration,
  ChatbotRuntimeState,
} from '@/interfaces/chatbot/ChatbotRuntime';
import type { ChatbotRule } from '@/interfaces/chatbot/ChatbotRule';

const BOT_RUNTIME_DIR = path.join(process.cwd(), '.whatsapp-bot', 'runtime');
const BOT_INSTANCE_NAME = '.whatsapp-bot/runtime/dentista-crm';
// Puerto del servidor HTTP interno de BuilderBot. Debe ser distinto al del
// servidor de Next para evitar conflictos (Next usa 3000 por defecto).
const BOT_HTTP_PORT = Number(process.env.CHATBOT_HTTP_PORT ?? 3010);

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
  flowDynamic: (messages: string[]) => Promise<void>;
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
        providerModule.BaileysProvider as BuilderBotDependencies['BaileysProvider'],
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

const GREETING_KEYWORDS = [
  'hola',
  'buenas',
  'buenos dias',
  'buen día',
  'buen dia',
  'hey',
  'menu',
  'menú',
  'inicio',
  'empezar',
  'ayuda',
  'info',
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

const splitList = (value: string | undefined): string[] =>
  (value ?? '')
    .split(/[\n,;]+/)
    .map((item) => compactText(item))
    .filter(Boolean);

const takeServicesSummary = (context: ChatbotContext | null): string | null => {
  const services = splitList(context?.services).slice(0, 4);
  return services.length ? services.join(', ') : null;
};

const buildWelcomeMessages = (
  config: ChatbotRuntimeConfiguration,
  contactName?: string,
): string[] => {
  const businessName =
    compactText(config.context?.businessName) || 'la clinica';
  const businessType =
    compactText(config.context?.businessType) || 'nuestro equipo';
  const firstName = compactText(contactName).split(' ')[0];
  const servicesSummary = takeServicesSummary(config.context);
  const messages = [
    `Hola${firstName ? ` ${firstName}` : ''}, soy el asistente virtual de ${businessName}.`,
    `Te ayudo con informacion sobre ${businessType}, horarios, servicios y primer contacto para agendar.`,
    servicesSummary ? `Servicios destacados: ${servicesSummary}.` : '',
    'Cuéntame que necesitas y te respondo al momento.',
  ];

  return messages.filter(Boolean);
};

const buildServicesMessage = (context: ChatbotContext | null): string[] => {
  const servicesSummary = takeServicesSummary(context);

  if (!servicesSummary) {
    return [
      'Aun no tengo un listado de servicios configurado en el CRM.',
      'Si quieres, escribe el tratamiento que buscas y te doy una respuesta mas precisa.',
    ];
  }

  return [
    `Estos son algunos de los servicios disponibles: ${servicesSummary}.`,
    'Si quieres continuar, dime el servicio que te interesa y te orientamos con el siguiente paso.',
  ];
};

const buildScheduleMessage = (context: ChatbotContext | null): string[] => {
  const openingHours = compactText(context?.openingHours);

  if (!openingHours) {
    return [
      'Todavia no tengo un horario configurado en el sistema.',
      'Puedo ayudarte si me dejas tu consulta o el servicio que buscas.',
    ];
  }

  return [`Nuestro horario de atencion es: ${openingHours}.`];
};

const buildContactMessage = (context: ChatbotContext | null): string[] => {
  const contactInfo = compactText(context?.contactInfo);

  if (!contactInfo) {
    return [
      'Aun no tengo informacion de contacto cargada en el CRM.',
      'Escribe tu consulta y un miembro del equipo podra seguir desde la app.',
    ];
  }

  return [`Puedes contactarnos o ubicarnos aqui: ${contactInfo}.`];
};

const buildAppointmentMessage = (context: ChatbotContext | null): string[] => {
  const servicesSummary = takeServicesSummary(context);
  const openingHours = compactText(context?.openingHours);

  return [
    'Perfecto, te ayudo a dar el primer paso para tu cita.',
    servicesSummary
      ? `Puedes indicarme el servicio que te interesa. Ejemplos: ${servicesSummary}.`
      : 'Indícame el servicio o tratamiento que te interesa.',
    openingHours ? `Horario disponible de referencia: ${openingHours}.` : '',
  ].filter(Boolean);
};

const buildFaqMessage = (context: ChatbotContext | null): string[] => {
  const faq = compactText(context?.faq);

  if (!faq) {
    return [
      'Puedo ayudarte con dudas frecuentes sobre servicios, horarios y contacto.',
      'Escribe tu pregunta y te respondo con la informacion disponible.',
    ];
  }

  return [faq];
};

const buildFallbackMessage = (
  config: ChatbotRuntimeConfiguration,
): string[] => [
  `No encontre una respuesta exacta para eso en ${compactText(config.context?.businessName) || 'el sistema'}.`,
  'Puedo ayudarte con servicios, horarios, ubicacion, contacto o el primer paso para agendar.',
];

const matchRule = (
  rules: ChatbotRule[],
  normalizedMessage: string,
): ChatbotRule | null => {
  const exactMatch = rules.find(
    (rule) =>
      Boolean(normalizeText(rule.trigger)) &&
      includesAnyKeyword(normalizedMessage, [normalizeText(rule.trigger)]),
  );

  return exactMatch ?? null;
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

  private updateState(partialState: Partial<ChatbotRuntimeState>) {
    this.state = {
      ...this.state,
      ...partialState,
      lastEventAt: new Date().toISOString(),
    };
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
    });

    provider.on('ready', () => {
      this.connectionStatus = 'connected';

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
        const normalizedMessage = normalizeText(ctx.body);
        const hasWelcomed = methods.state.get<boolean>('hasWelcomed');
        const matchedRule = matchRule(config.rules, normalizedMessage);

        if (
          !hasWelcomed ||
          !normalizedMessage ||
          includesAnyKeyword(normalizedMessage, GREETING_KEYWORDS)
        ) {
          await methods.state.update({ hasWelcomed: true });
          await methods.flowDynamic(buildWelcomeMessages(config, ctx.name));
          return;
        }

        if (matchedRule) {
          await methods.flowDynamic([matchedRule.response]);
          return;
        }

        if (includesAnyKeyword(normalizedMessage, SCHEDULE_KEYWORDS)) {
          await methods.flowDynamic(buildScheduleMessage(config.context));
          return;
        }

        if (includesAnyKeyword(normalizedMessage, SERVICES_KEYWORDS)) {
          await methods.flowDynamic(buildServicesMessage(config.context));
          return;
        }

        if (includesAnyKeyword(normalizedMessage, APPOINTMENT_KEYWORDS)) {
          await methods.flowDynamic(buildAppointmentMessage(config.context));
          return;
        }

        if (includesAnyKeyword(normalizedMessage, CONTACT_KEYWORDS)) {
          await methods.flowDynamic(buildContactMessage(config.context));
          return;
        }

        if (includesAnyKeyword(normalizedMessage, FAQ_KEYWORDS)) {
          await methods.flowDynamic(buildFaqMessage(config.context));
          return;
        }

        await methods.flowDynamic(buildFallbackMessage(config));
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

  public getState(): ChatbotRuntimeState {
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

    this.state = {
      ...INITIAL_STATE,
      status: 'starting',
      enabled: true,
      ownerUserId,
      lastEventAt: new Date().toISOString(),
    };

    const waVersion = await resolveWhatsAppWebVersion();

    const adapterProvider = deps.createProvider(deps.BaileysProvider, {
      name: BOT_INSTANCE_NAME,
      writeMyself: 'none',
      ...(waVersion ? { version: waVersion } : {}),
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
