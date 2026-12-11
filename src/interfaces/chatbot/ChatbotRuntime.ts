import type { ChatbotContext } from '@/interfaces/chatbot/ChatbotContext';
import type { ChatbotRule } from '@/interfaces/chatbot/ChatbotRule';

export type ChatbotRuntimeStatus =
  | 'stopped'
  | 'starting'
  | 'waiting_qr'
  | 'connected'
  | 'error';

export interface ChatbotRuntimeConfiguration {
  context: ChatbotContext | null;
  rules: ChatbotRule[];
}

export interface ChatbotRuntimeState {
  status: ChatbotRuntimeStatus;
  enabled: boolean;
  ownerUserId: string | null;
  qrDataUrl: string | null;
  instructions: string[];
  hostPhone: string | null;
  lastError: string | null;
  lastEventAt: string | null;
}
