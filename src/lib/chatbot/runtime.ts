import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { MEDIA_REPLY_TEXTS, respondToMessage } from '@/lib/chatbot/flows';
import {
  getMissingMetaConfig,
  isMetaConfigured,
} from '@/lib/chatbot/meta-config';
import { resolveChatbotProvider } from '@/lib/chatbot/provider';
import { setBotOff } from '@/lib/chatbot/contact-state';
import type {
  ChatbotOutgoingMessage,
  ChatbotRuntimeState,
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

// En desarrollo la sesion de Baileys se conserva: el QR se escanea una sola
// vez y sobrevive a los reinicios de `next dev`. Para volver a pedir un QR
// nuevo hay que forzarlo (variable CHATBOT_FORCE_NEW_QR=true o el flag
// `forceNewQr` que envia la UI en el POST del runtime).
const shouldForceNewQr = (forced = false): boolean => {
  if (forced) {
    return true;
  }

  const flag = (process.env.CHATBOT_FORCE_NEW_QR ?? '').trim().toLowerCase();
  return flag === 'true' || flag === '1';
};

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
  flowDynamic: (messages: unknown[]) => Promise<void>;
  endFlow: (message?: string) => void | Promise<void>;
  globalState: FlowGlobalState;
};

type FlowBuilder = {
  addAction: (
    callback: (
      ctx: { body?: string; name?: string; from?: string },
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

// Convierte los mensajes del flujo (texto, media, interactivo) al formato que
// entiende el `flowDynamic` de BuilderBot/Baileys. Baileys soporta botones de
// respuesta rapida pero no listas nativas: las listas se degradan a texto
// numerado (el mismo orden que usa la resolucion por numero).
const toBuilderBotMessages = (messages: ChatbotOutgoingMessage[]): unknown[] =>
  messages.map((message) => {
    if (typeof message === 'string') {
      return message;
    }

    if ('interactive' in message) {
      const interactive = message.interactive;

      if (interactive.type === 'button') {
        return {
          body: interactive.body,
          buttons: interactive.buttons.map((button) => ({ body: button.title })),
        };
      }

      const rows = interactive.sections.flatMap((section) => section.rows);
      const lines = rows.map((row, index) => `${index + 1}. ${row.title}`);
      return [interactive.body, '', ...lines, 'Escribe el *número* de la opción.'].join(
        '\n',
      );
    }

    return message;
  });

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
  provider: resolveChatbotProvider(),
  status: 'stopped',
  enabled: false,
  ownerUserId: null,
  qrDataUrl: null,
  instructions: [],
  hostPhone: null,
  lastError: null,
  lastEventAt: null,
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

  private async ensureRuntimeDirectory(forceNewQr: boolean) {
    await mkdir(BOT_RUNTIME_DIR, { recursive: true });

    const fs = require('node:fs') as typeof import('node:fs');

    // Por defecto conservamos la sesion para que el numero quede vinculado
    // entre reinicios. Solo se borra el store cuando se pide un QR nuevo.
    if (!forceNewQr) {
      return;
    }

    // Baileys guarda las credenciales en `${name}_sessions` (resuelto contra
    // process.cwd()). Si encuentra un store valido se conecta en silencio y
    // NUNCA emite el evento `require_action` con el QR, por eso borramos todo
    // rastro de sesion antes de arrancar.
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

        const hasWelcomed = Boolean(methods.state.get<boolean>('hasWelcomed'));

        // Toda la logica de menu/keywords vive en `@/lib/chatbot/flows` para
        // que este mismo flujo se use tanto aqui (Baileys) como en el webhook
        // de Meta Cloud API. `respondToMessage` tambien gestiona el flujo de
        // cancelacion de clase, que usa el numero del remitente.
        const reply = await respondToMessage(
          ownerUserId,
          ctx.body ?? '',
          hasWelcomed,
          ctx.from ?? '',
        );

        if (reply.hasWelcomed !== hasWelcomed) {
          await methods.state.update({ hasWelcomed: reply.hasWelcomed });
        }

        await methods.flowDynamic(toBuilderBotMessages(reply.messages));
      });
  }

  private createMediaFlow(deps: BuilderBotDependencies) {
    return deps
      .addKeyword(deps.EVENTS.MEDIA)
      .addAction((_ctx, methods) => this.guardBotOff(methods))
      .addAnswer(MEDIA_REPLY_TEXTS.media);
  }

  private createDocumentFlow(deps: BuilderBotDependencies) {
    return deps
      .addKeyword(deps.EVENTS.DOCUMENT)
      .addAction((_ctx, methods) => this.guardBotOff(methods))
      .addAnswer(MEDIA_REPLY_TEXTS.document);
  }

  private createVoiceNoteFlow(deps: BuilderBotDependencies) {
    return deps
      .addKeyword(deps.EVENTS.VOICE_NOTE)
      .addAction((_ctx, methods) => this.guardBotOff(methods))
      .addAnswer(MEDIA_REPLY_TEXTS.voice);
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
      // Se recalcula en cada lectura por si el estado persistido es anterior
      // a la introduccion del campo `provider`.
      provider: resolveChatbotProvider(),
      instructions: [...this.state.instructions],
    };
  }

  public async start(
    ownerUserId: string,
    options: { forceNewQr?: boolean } = {},
  ): Promise<ChatbotRuntimeState> {
    // En produccion no se arranca Baileys: el canal es WhatsApp Cloud API y
    // los mensajes llegan por el webhook. Solo validamos la configuracion.
    if (resolveChatbotProvider() === 'meta') {
      return this.startMeta(ownerUserId);
    }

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

    this.startingPromise = this.startInternal(
      ownerUserId,
      shouldForceNewQr(options.forceNewQr),
    )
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
    forceNewQr: boolean,
  ): Promise<ChatbotRuntimeState> {
    if (this.provider || this.bot) {
      await this.teardown();
    }

    await this.ensureRuntimeDirectory(forceNewQr);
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
      // Por defecto se conserva el store de credenciales para que la sesion
      // sobreviva a los reinicios en desarrollo. Solo se desactiva cuando se
      // pide expresamente un QR nuevo (forceNewQr), asi se vuelve a vincular
      // sin conectar en silencio con credenciales guardadas.
      useBaileysStore: !forceNewQr,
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

  // Arranque en modo Meta (produccion): no hay socket ni QR, solo validamos
  // las credenciales y reflejamos el flag de encendido guardado en Supabase.
  private async startMeta(ownerUserId: string): Promise<ChatbotRuntimeState> {
    const missing = getMissingMetaConfig();
    const lastEventAt = new Date().toISOString();

    if (missing.length) {
      const message = `Faltan variables de entorno de Meta Cloud API: ${missing.join(', ')}`;
      this.state = {
        ...INITIAL_STATE,
        status: 'error',
        enabled: false,
        ownerUserId,
        instructions: missing,
        lastError: message,
        lastEventAt,
      };
      this.persistState();
      return this.getState();
    }

    if (!isMetaConfigured()) {
      // Defensa extra: getMissingMetaConfig ya cubre los campos requeridos.
      this.state = {
        ...INITIAL_STATE,
        status: 'error',
        enabled: false,
        ownerUserId,
        lastError: 'Configuracion de Meta Cloud API incompleta.',
        lastEventAt,
      };
      this.persistState();
      return this.getState();
    }

    // Reactivar el asistente: limpiamos el flag de apagado en Supabase.
    await setBotOff(ownerUserId, false);

    this.state = {
      ...INITIAL_STATE,
      status: 'connected',
      enabled: true,
      ownerUserId,
      instructions: [
        'WhatsApp Cloud API (Meta) activo. Los mensajes entrantes se procesan por el webhook.',
      ],
      lastEventAt,
    };
    this.persistState();
    return this.getState();
  }

  // Apaga el bot para todos sin desconectar WhatsApp: el provider de Baileys no
  // expone un stop real, así que marcamos el flag global para que los flujos
  // ignoren los mensajes entrantes.
  public async stop(ownerUserId?: string): Promise<ChatbotRuntimeState> {
    // En modo Meta no hay instancia que apagar: el flag vive en Supabase para
    // que lo lean todas las invocaciones del webhook.
    if (resolveChatbotProvider() === 'meta') {
      const userId = ownerUserId ?? this.state.ownerUserId;

      if (userId) {
        await setBotOff(userId, true);
      }

      this.updateState({
        status: 'stopped',
        enabled: false,
        instructions: ['Asistente apagado.'],
        lastError: null,
      });

      return this.getState();
    }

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
