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
const BOT_INSTANCE_NAME = path.join('.whatsapp-bot', 'runtime', 'dentista-crm');

type BuilderProvider = {
  on: (
    event: string,
    callback: (payload: any) => void | Promise<void>,
  ) => BuilderProvider;
  stop?: () => Promise<void> | void;
};

type BuilderBotDependencies = {
  EVENTS: Record<string, string>;
  MemoryDB: new () => unknown;
  addKeyword: (keyword: string) => {
    addAction: (
      callback: (
        ctx: { body?: string; name?: string },
        methods: {
          state: {
            get: <T>(key: string) => T | undefined;
            update: (payload: Record<string, unknown>) => Promise<void>;
          };
          flowDynamic: (messages: string[]) => Promise<void>;
          endFlow: (message: string) => void | Promise<void>;
        },
      ) => Promise<void>,
    ) => unknown;
    addAnswer: (message: string) => unknown;
  };
  createBot: (config: {
    flow: unknown;
    provider: BuilderProvider;
    database: unknown;
  }) => Promise<unknown>;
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
  private bot: unknown | null = null;
  private provider: BuilderProvider | null = null;
  private state: ChatbotRuntimeState = { ...INITIAL_STATE };
  private startingPromise: Promise<ChatbotRuntimeState> | null = null;

  private updateState(partialState: Partial<ChatbotRuntimeState>) {
    this.state = {
      ...this.state,
      ...partialState,
      lastEventAt: new Date().toISOString(),
    };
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

      this.updateState({
        status: 'waiting_qr',
        enabled: true,
        qrDataUrl,
        instructions: payload.instructions,
        lastError: null,
      });
    });

    provider.on('ready', () => {
      this.updateState({
        status: 'connected',
        enabled: true,
        qrDataUrl: null,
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
      this.updateState({
        instructions: notice.instructions,
      });
    });

    provider.on('auth_failure', (errorPayload) => {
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
      .addAnswer(
        'Gracias por enviar un archivo. Por ahora me entiendo mejor con mensajes de texto. Si quieres, escribe tu consulta y te ayudo enseguida.',
      );
  }

  private createDocumentFlow(deps: BuilderBotDependencies) {
    return deps
      .addKeyword(deps.EVENTS.DOCUMENT)
      .addAnswer(
        'Recibi tu documento. Para responderte mejor, escribe tambien tu consulta en texto.',
      );
  }

  private createVoiceNoteFlow(deps: BuilderBotDependencies) {
    return deps
      .addKeyword(deps.EVENTS.VOICE_NOTE)
      .addAnswer(
        'Recibi tu nota de voz. En este flujo inicial me manejo mejor con texto, asi que puedes escribir tu consulta y sigo contigo.',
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

    if (
      this.provider &&
      this.bot &&
      this.state.enabled &&
      this.state.ownerUserId === ownerUserId
    ) {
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
      await this.stop();
    }

    await this.ensureRuntimeDirectory();
    const deps = await loadBuilderBotDependencies();

    this.state = {
      ...INITIAL_STATE,
      status: 'starting',
      enabled: true,
      ownerUserId,
      lastEventAt: new Date().toISOString(),
    };

    const adapterProvider = deps.createProvider(deps.BaileysProvider, {
      name: BOT_INSTANCE_NAME,
      writeMyself: 'none',
    });

    this.bindProviderEvents(adapterProvider);

    const adapterFlow = deps.createFlow([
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

    return this.getState();
  }

  public async stop(): Promise<ChatbotRuntimeState> {
    try {
      if (this.provider) {
        await this.provider.stop();
      }
    } catch (error) {
      console.error('AssistantRuntime stop error:', error);
    } finally {
      this.bot = null;
      this.provider = null;
      this.state = {
        ...INITIAL_STATE,
        lastEventAt: new Date().toISOString(),
      };
    }

    return this.getState();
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
