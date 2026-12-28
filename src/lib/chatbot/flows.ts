import { getChatbotRuntimeConfigByUserId } from '@/data/chatbot/getChatbotRuntimeConfigByUserId';
import { CLINIC_NAME, CLINIC_SHORT_NAME } from '@/lib/brand';
import {
  cancelAppointment,
  clearCancelFlowState,
  findClientByPhone,
  getCancelFlowState,
  listUpcomingClasses,
  setCancelFlowState,
} from '@/lib/chatbot/cancel-data';
import { formatDurationHours } from '@/lib/duration';
import { setConversationMode } from '@/lib/chatbot/conversation';
import type {
  ChatbotBusinessData,
  ChatbotOutgoingMessage,
} from '@/interfaces/chatbot/ChatbotRuntime';

// Logica pura de conversacion del asistente (menu, keywords y respuestas).
//
// Este modulo NO conoce el proveedor: lo consumen tanto el runtime de Baileys
// (desarrollo) como el webhook de Meta Cloud API (produccion), para que ambos
// respondan exactamente igual.

export const normalizeText = (value: string | undefined): string =>
  (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

export const includesAnyKeyword = (message: string, keywords: string[]) =>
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

const sortWorkingHours = <T extends { dayOfWeek: string }>(hours: T[]): T[] =>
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
const MENU_HINT =
  'Escribe *menú* para ver las opciones o un número del *1 al 9* para elegir una.';

// Mensaje de cortesia que el bot envia al traspasar la conversacion a un asesor
// humano. Despues de enviarlo, el bot deja de responder.
const ADVISOR_HANDOFF_MESSAGE =
  '👋 Listo, en un momento te atiende un asesor. Yo me quedo por aqui.';

// URL base publica de la app, usada para enlaces de la app.
const APP_BASE_URL = (
  process.env.NEXT_PUBLIC_BASE_URL ?? 'http://localhost:3000'
).replace(/\/+$/, '');

export type MenuOption =
  | 'info'
  | 'schedule'
  | 'appointment'
  | 'faq'
  | 'promos'
  | 'services'
  | 'contact'
  | 'advisor'
  | 'cancel';

// Mapa numero -> opcion (menu principal).
const MENU_OPTION_BY_NUMBER: Record<string, MenuOption> = {
  '1': 'info',
  '2': 'schedule',
  '3': 'appointment',
  '4': 'faq',
  '5': 'promos',
  '6': 'services',
  '7': 'contact',
  '8': 'advisor',
  '9': 'cancel',
};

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
  'clase',
  'clases',
  'agendar',
  'agenda',
  'reservar',
  'reserva',
];

const CANCEL_KEYWORDS = [
  'cancelar',
  'cancelacion',
  'cancelación',
  'cancelar clase',
  'cancelar mi clase',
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

// Mapa palabra clave -> opcion (para quien prefiere escribir en vez de numerar).
const MENU_OPTION_KEYWORDS: { option: MenuOption; keywords: string[] }[] = [
  // Va primero para que "cancelar clase" resuelva a cancelar y no a agendar.
  { option: 'cancel', keywords: CANCEL_KEYWORDS },
  {
    option: 'advisor',
    keywords: ['asesor', 'humano', 'agente', 'hablar con alguien', 'hablar con una persona'],
  },
  {
    option: 'info',
    keywords: [
      'informacion',
      'info',
      'conocer',
      'sobre',
      'nosotros',
      'escuela',
      'gastronomia',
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
export const resolveMenuOption = (
  normalizedMessage: string,
): MenuOption | null => {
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
    `🍰 *${CLINIC_NAME}*`,
    '',
    '¡Hola! Soy el asistente virtual de la escuela de gastronomía. 😊',
    'Elige una opción escribiendo su *número*:',
    '',
    '1️⃣ Conoce la escuela',
    '2️⃣ Horarios de atención 🕐',
    '3️⃣ Agendar una clase 📅',
    '4️⃣ Preguntas frecuentes ❓',
    '5️⃣ Promociones 🎁',
    '6️⃣ Servicios 🍽️',
    '7️⃣ Ubicación y contacto 📍',
    '8️⃣ Hablar con un asesor',
    '9️⃣ Cancelar una clase ❌',
    '',
    MENU_HINT,
  ].join('\n');

// Bienvenida: solo texto (el menu). Las imagenes se reservan para promociones
// y servicios; la bienvenida no envia media.
export const buildWelcomeMessages = (
  _business: ChatbotBusinessData,
): ChatbotOutgoingMessage[] => [buildMenuMessage()];

// Opcion 1: informacion de la clinica (about_sections). Sin imagenes: las
// imagenes solo se envian en promociones y servicios.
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
    messages.push('Pronto agregaremos mas informacion sobre la escuela de gastronomía.');
  }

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

// Opcion 3: agendar clase, redirigiendo al flujo de clases de la app.
const buildAppointmentMessage = (): ChatbotOutgoingMessage[] => {
  const url = `${APP_BASE_URL}/citas`;

  const lines = [
    '📅 *Agenda tu clase*',
    `Abre el formulario para registrar tu clase: ${url}\nSelecciona un servicio o promoción, consulta las fechas y horarios disponibles y completa tus datos para confirmar la reserva.`,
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

// Opciones 5 y 6: una ficha de WhatsApp por promocion o servicio.
const buildCatalogMessage = (
  business: ChatbotBusinessData,
  section: 'promotions' | 'services',
): ChatbotOutgoingMessage[] => {
  const items = business[section];
  const promos = section === 'promotions';
  if (!items.length) {
    const empty = promos
      ? 'Por ahora no hay promociones activas.'
      : 'Por ahora no hay servicios publicados.';
    return [`${empty}\n\n${MENU_HINT}`];
  }

  return items.map((item, index) => {
    const body = [
      `*${compactText(item.title)}*`,
      compactText(item.description),
      item.price != null && `Precio: $${item.price}`,
      'discountPrice' in item &&
        item.discountPrice != null &&
        `Precio promocional: $${item.discountPrice}`,
      item.durationMinutes != null &&
        `Duración: ${formatDurationHours(item.durationMinutes)}`,
      item.targetAudience && `Dirigido a: ${item.targetAudience}`,
      'validUntil' in item &&
        item.validUntil &&
        `Válida hasta: ${item.validUntil}`,
      index === items.length - 1 && `\n${MENU_HINT}`,
    ]
      .filter(Boolean)
      .join('\n');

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
      return [ADVISOR_HANDOFF_MESSAGE];
    }
    default:
      return buildFallbackMessage();
  }
};

// Determina si el mensaje recibido debe disparar la bienvenida (primer
// contacto, saludo explicito o peticion de menu).
export const shouldSendWelcome = (
  normalizedMessage: string,
  hasWelcomed: boolean,
): boolean =>
  !hasWelcomed ||
  includesAnyKeyword(normalizedMessage, GREETING_KEYWORDS) ||
  includesAnyKeyword(normalizedMessage, MENU_KEYWORDS);

// Respuestas para mensajes que no son texto (imagen, documento, nota de voz).
// Se usa tanto en Baileys (EVENTS.MEDIA/DOCUMENT/VOICE_NOTE) como en el
// webhook de Meta, donde llegan con `type: image|audio|document|...`.
export type IncomingMediaKind = 'media' | 'document' | 'voice';

// Textos compartidos: Baileys los pasa a `addAnswer` y el webhook de Meta los
// envia por Graph API, asi que estan en un solo sitio.
export const MEDIA_REPLY_TEXTS: Record<IncomingMediaKind, string> = {
  media:
    'Gracias por enviar un archivo. Por ahora me entiendo mejor con mensajes de texto. Si quieres, escribe tu consulta y te ayudo enseguida.',
  document:
    'Recibi tu documento. Para responderte mejor, escribe tambien tu consulta en texto.',
  voice:
    'Recibi tu nota de voz. En este flujo inicial me manejo mejor con texto, asi que puedes escribir tu consulta y sigo contigo.',
};

export const buildMediaReply = (
  kind: IncomingMediaKind,
): ChatbotOutgoingMessage[] => [MEDIA_REPLY_TEXTS[kind]];

export interface ChatbotReply {
  messages: ChatbotOutgoingMessage[];
  // Nuevo valor de `hasWelcomed` para persistir junto al contacto.
  hasWelcomed: boolean;
}

// Nucleo compartido: dada la configuracion del negocio y el mensaje entrante,
// devuelve las respuestas a enviar y el estado de bienvenida resultante.
//
// El caller (Baileys o webhook de Meta) es responsable de:
//   - cargar `business` con getChatbotRuntimeConfigByUserId(ownerUserId)
//   - persistir `hasWelcomed`
//   - comprobar si el bot esta apagado para todos
export const buildReply = (
  business: ChatbotBusinessData,
  rawMessage: string,
  hasWelcomed: boolean,
): ChatbotReply => {
  const normalizedMessage = normalizeText(rawMessage);

  if (shouldSendWelcome(normalizedMessage, hasWelcomed)) {
    return {
      messages: buildWelcomeMessages(business),
      hasWelcomed: true,
    };
  }

  const option = resolveMenuOption(normalizedMessage);

  if (option) {
    return {
      messages: buildOptionMessages(business, option),
      hasWelcomed,
    };
  }

  const faqAnswer = findFaqAnswer(business, normalizedMessage);

  if (faqAnswer) {
    return {
      messages: [faqAnswer, MENU_HINT],
      hasWelcomed,
    };
  }

  return {
    messages: buildFallbackMessage(),
    hasWelcomed,
  };
};

// ---------------------------------------------------------------------------
// Flujo de cancelación de clase (multi-turno, con estado en Supabase).
// ---------------------------------------------------------------------------

const CONFIRM_YES = ['si', 'sí', 'confirmar', 'confirmo', 'yes', 'ok', 'dale', 'cancela'];
const CONFIRM_NO = ['no', 'nop', 'mejor no', 'no gracias'];

const TIME_ZONE = 'America/Mexico_City';

// Formatea una fecha ISO como "miércoles 7 de enero a las 10:00".
const formatClassDateTime = (iso: string): string => {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat('es-MX', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: TIME_ZONE,
  }).format(date);
  const time = new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: TIME_ZONE,
  }).format(date);
  return `${day} a las ${time}`;
};

const exitCancelFlow = async (
  ownerUserId: string,
  contactPhone: string,
): Promise<void> => {
  await clearCancelFlowState(ownerUserId, contactPhone);
};

// Orquesta el flujo de cancelación. Devuelve `null` cuando el mensaje no
// pertenece a este flujo (y debe caer en el menú normal).
const resolveCancelFlow = async (
  ownerUserId: string,
  contactPhone: string,
  rawMessage: string,
  hasWelcomed: boolean,
): Promise<ChatbotReply | null> => {
  const normalized = normalizeText(rawMessage);
  const state = await getCancelFlowState(ownerUserId, contactPhone);

  // Paso 2: el cliente ya vio su lista y responde con el número de la clase.
  if (state.step === 'select' && state.clientId) {
    const digit = normalized.replace(/\D+/g, '');

    if (/^\d$/.test(digit)) {
      const classes = await listUpcomingClasses(ownerUserId, state.clientId);
      const selected = classes[Number(digit) - 1];

      if (!selected) {
        await exitCancelFlow(ownerUserId, contactPhone);
        return {
          messages: [
            'Ese número no está en tu lista. Escribe *menú* para ver las opciones.',
          ],
          hasWelcomed,
        };
      }

      await setCancelFlowState(ownerUserId, contactPhone, {
        step: 'confirm',
        clientId: state.clientId,
        appointmentId: selected.id,
      });

      return {
        messages: [
          `Vas a cancelar la clase del *${formatClassDateTime(selected.start_datetime)}*.\n\n¿Confirmas la cancelación? Responde *sí* o *no*.`,
        ],
        hasWelcomed,
      };
    }

    // Respuesta no numérica durante la selección: salimos del flujo.
    await exitCancelFlow(ownerUserId, contactPhone);
    return null;
  }

  // Paso 3: confirmación sí/no.
  if (state.step === 'confirm' && state.appointmentId && state.clientId) {
    if (CONFIRM_YES.some((k) => normalized === k || normalized.includes(k))) {
      const ok = await cancelAppointment(
        ownerUserId,
        state.clientId,
        state.appointmentId,
      );
      await exitCancelFlow(ownerUserId, contactPhone);

      return {
        messages: ok
          ? ['✅ Tu clase fue cancelada correctamente.\n\nEscribe *menú* para ver las opciones.']
          : ['No pude cancelar tu clase en este momento. Inténtalo más tarde o contacta a un asesor con la opción *8*.'],
        hasWelcomed,
      };
    }

    if (CONFIRM_NO.some((k) => normalized === k || normalized.includes(k))) {
      await exitCancelFlow(ownerUserId, contactPhone);
      return {
        messages: [
          'De acuerdo, no cancelamos nada.\n\nEscribe *menú* para ver las opciones.',
        ],
        hasWelcomed,
      };
    }

    // Respuesta ambigua durante la confirmación: salimos del flujo.
    await exitCancelFlow(ownerUserId, contactPhone);
    return null;
  }

  // Paso 1: el cliente pide cancelar (opción 9 o keyword "cancelar").
  if (resolveMenuOption(normalized) === 'cancel') {
    const client = await findClientByPhone(ownerUserId, contactPhone);

    if (!client) {
      return {
        messages: [
          'No encontré una cuenta con este número en nuestros registros. Escribe *8* para hablar con un asesor.',
        ],
        hasWelcomed,
      };
    }

    const classes = await listUpcomingClasses(ownerUserId, client.id);

    if (!classes.length) {
      return {
        messages: [
          'No tienes clases próximas programadas.\n\nEscribe *menú* para ver las opciones.',
        ],
        hasWelcomed,
      };
    }

    await setCancelFlowState(ownerUserId, contactPhone, {
      step: 'select',
      clientId: client.id,
      appointmentId: null,
    });

    const list = classes
      .map(
        (item, index) => `${index + 1}. ${formatClassDateTime(item.start_datetime)}`,
      )
      .join('\n');

    return {
      messages: [
        `Estas son tus próximas clases:\n\n${list}\n\nEscribe el *número* de la clase que quieres cancelar.`,
      ],
      hasWelcomed,
    };
  }

  return null;
};

// Carga la configuracion de negocio y calcula la respuesta para un mensaje.
// Usado por el webhook de Meta, que no tiene estado en memoria.
export const respondToMessage = async (
  ownerUserId: string,
  rawMessage: string,
  hasWelcomed: boolean,
  contactPhone: string,
): Promise<ChatbotReply> => {
  const normalized = normalizeText(rawMessage);

  // El flujo de cancelación (multi-turno) tiene prioridad: si el cliente está
  // eligiendo clase o confirmando, su entrada (incluido un número) se interpreta
  // dentro de ese flujo antes que como petición de asesor.
  const cancelReply = await resolveCancelFlow(
    ownerUserId,
    contactPhone,
    rawMessage,
    hasWelcomed,
  );

  if (cancelReply) {
    return cancelReply;
  }

  // Traspaso a asesor humano: al elegir "hablar con un asesor" (opcion 8 o
  // keyword "asesor"/"humano") la conversacion cambia a modo asesor y el bot
  // deja de responder. El cambio de modo se persiste aqui, en el unico punto
  // compartido por Baileys y el webhook de Meta.
  if (resolveMenuOption(normalized) === 'advisor') {
    await setConversationMode(ownerUserId, contactPhone, 'advisor');
    return { messages: [ADVISOR_HANDOFF_MESSAGE], hasWelcomed };
  }

  const config = await getChatbotRuntimeConfigByUserId(ownerUserId);
  return buildReply(config.business, rawMessage, hasWelcomed);
};
