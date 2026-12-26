export type ChatbotRuntimeStatus =
  | 'stopped'
  | 'starting'
  | 'waiting_qr'
  | 'connected'
  | 'error';

// Mensaje saliente del asistente: texto plano o un medio (imagen) con pie de
// texto opcional. Lo consume flowDynamic de BuilderBot.
export type ChatbotOutgoingMessage = string | { body?: string; media?: string };

// Datos de negocio que alimentan las respuestas del flujo. Se leen directamente
// de las tablas reales del CRM (about_sections, hero_sections, gallery_items,
// services, promotions, working_hours, faq_items, contact_sections) para no
// duplicar informacion en un "contexto".
export interface ChatbotAboutInfo {
  title: string;
  description: string;
}

export interface ChatbotBusinessService {
  title: string;
  description: string;
  targetAudience: string;
  price: number | null;
  durationMinutes: number | null;
  image: string | null;
}

export interface ChatbotBusinessPromotion extends ChatbotBusinessService {
  discountPrice: number | null;
  validUntil: string | null;
}

export interface ChatbotWorkingHour {
  dayOfWeek: string;
  isWorkingDay: boolean;
  startTime: string | null;
  endTime: string | null;
  breakStartTime: string | null;
  breakEndTime: string | null;
}

export interface ChatbotFaqEntry {
  question: string;
  answer: string;
}

export interface ChatbotContactInfo {
  address: string;
  phone: string;
  email: string;
  facebook: string;
  instagram: string;
  tikTok: string;
}

export interface ChatbotBusinessData {
  about: ChatbotAboutInfo | null;
  heroImage: string | null;
  galleryImages: string[];
  services: ChatbotBusinessService[];
  promotions: ChatbotBusinessPromotion[];
  workingHours: ChatbotWorkingHour[];
  faqs: ChatbotFaqEntry[];
  contact: ChatbotContactInfo | null;
}

export interface ChatbotRuntimeConfiguration {
  business: ChatbotBusinessData;
}

export interface ChatbotRuntimeState {
  // Proveedor activo del canal: 'baileys' (QR, desarrollo) o 'meta'
  // (WhatsApp Cloud API, produccion). La UI lo usa para decidir si muestra
  // el QR o las instrucciones del webhook.
  provider: 'baileys' | 'meta';
  status: ChatbotRuntimeStatus;
  enabled: boolean;
  ownerUserId: string | null;
  qrDataUrl: string | null;
  instructions: string[];
  hostPhone: string | null;
  lastError: string | null;
  lastEventAt: string | null;
}
