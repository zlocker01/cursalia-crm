'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type {
  ChatMessage,
  ConversationMode,
  ConversationSummary,
} from '@/lib/chatbot/conversation';
import { Loader2, RefreshCcw, Send } from 'lucide-react';

const MODE_LABELS: Record<ConversationMode, string> = {
  bot: 'Bot',
  advisor: 'Asesor',
  closed: 'Cerrada',
};

const MODE_BADGE_VARIANTS: Record<
  ConversationMode,
  'default' | 'secondary' | 'outline'
> = {
  bot: 'default',
  advisor: 'secondary',
  closed: 'outline',
};

const HOURS_24_MS = 24 * 60 * 60 * 1000;

const formatTime = (iso: string | null): string => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
  });
};

const formatFull = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('es-MX', {
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export function ChatPanel() {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [mode, setMode] = useState<ConversationMode>('bot');
  const [clientName, setClientName] = useState<string | null>(null);
  const [lastClientMessageAt, setLastClientMessageAt] = useState<string | null>(
    null,
  );
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'todos' | 'advisor'>('todos');

  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  // Si el usuario está cerca del final del hilo (para no arrancarlo de una
  // lectura hacia arriba con el auto-scroll).
  const isAtBottomRef = useRef(true);
  // Último mensaje visto: sirve para detectar cuándo llega un mensaje nuevo y
  // no hacer scroll en cada poll con el mismo contenido.
  const lastMessageIdRef = useRef<string | null>(null);

  const handleMessagesScroll = () => {
    const el = messagesScrollRef.current;
    if (!el) return;
    isAtBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const loadList = useCallback(async () => {
    try {
      const res = await fetch('/api/chatbot/conversations', {
        cache: 'no-store',
      });
      if (!res.ok) return;
      const json = await res.json();
      setConversations(json.conversations ?? []);
    } catch {
      // Mejor esfuerzo: el siguiente poll lo reintenta.
    } finally {
      setLoadingList(false);
    }
  }, []);

  const loadDetail = useCallback(async (phone: string) => {
    setLoadingDetail(true);
    try {
      const res = await fetch(
        `/api/chatbot/conversations/${encodeURIComponent(phone)}`,
        { cache: 'no-store' },
      );
      if (!res.ok) throw new Error('no ok');
      const json = await res.json();
      setMessages(json.messages ?? []);
      setMode(json.conversation?.mode ?? 'bot');
      setLastClientMessageAt(json.conversation?.lastClientMessageAt ?? null);
    } catch {
      setError('No se pudo cargar el chat.');
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  // Poll de la lista.
  useEffect(() => {
    void loadList();
    const id = window.setInterval(() => void loadList(), 4000);
    return () => window.clearInterval(id);
  }, [loadList]);

  // Poll del detalle mientras haya un chat seleccionado.
  useEffect(() => {
    if (!selectedPhone) return;
    void loadDetail(selectedPhone);
    const id = window.setInterval(() => void loadDetail(selectedPhone), 4000);
    return () => window.clearInterval(id);
  }, [selectedPhone, loadDetail]);

  // Al cambiar de chat, resetea el ancla y pega el scroll al final.
  useEffect(() => {
    isAtBottomRef.current = true;
    lastMessageIdRef.current = null;
    const el = messagesScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [selectedPhone]);

  // Auto-scroll solo cuando cambia el último mensaje (no en cada poll con el
  // mismo contenido) y el usuario está cerca del final.
  useEffect(() => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const lastId =
      messages.length > 0 ? messages[messages.length - 1].id : null;
    const changed = lastId !== lastMessageIdRef.current;
    lastMessageIdRef.current = lastId;

    if (changed && isAtBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  const handleSelect = (phone: string) => {
    setSelectedPhone(phone);
    setClientName(
      conversations.find((c) => c.contactPhone === phone)?.clientName ?? null,
    );
    // Abrir el chat = leer.
    void fetch(
      `/api/chatbot/conversations/${encodeURIComponent(phone)}/read`,
      { method: 'POST' },
    ).then(() => void loadList());
  };

  const changeMode = async (newMode: ConversationMode) => {
    if (!selectedPhone) return;
    try {
      const res = await fetch(
        `/api/chatbot/conversations/${encodeURIComponent(selectedPhone)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: newMode }),
        },
      );
      if (!res.ok) {
        setError('No se pudo cambiar el modo.');
        return;
      }
      setMode(newMode);
      void loadList();
    } catch {
      setError('No se pudo cambiar el modo.');
    }
  };

  const sendMessage = async () => {
    const text = draft.trim();
    if (!text || !selectedPhone) return;
    setSending(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/chatbot/conversations/${encodeURIComponent(selectedPhone)}/messages`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ body: text }),
        },
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          typeof json?.error === 'string'
            ? json.error
            : 'No se pudo enviar el mensaje.',
        );
        return;
      }
      setDraft('');
      void loadDetail(selectedPhone);
      void loadList();
    } catch {
      setError('No se pudo enviar el mensaje.');
    } finally {
      setSending(false);
    }
  };

  const filteredConversations = conversations.filter((c) =>
    filter === 'advisor' ? c.mode === 'advisor' : true,
  );

  const windowExpired = lastClientMessageAt
    ? Date.now() - Date.parse(lastClientMessageAt) >= HOURS_24_MS
    : true;

  return (
    <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
      {/* Lista de chats */}
      <div className="flex h-[46vh] min-h-[300px] flex-col overflow-hidden rounded-lg border lg:h-[640px]">
        <div className="border-b p-3">
          <div className="flex items-center justify-between">
            <p className="font-medium">Chats</p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void loadList()}
              disabled={loadingList}
            >
              <RefreshCcw className="h-4 w-4" />
            </Button>
          </div>
          <div className="mt-2 flex gap-2">
            <Button
              size="sm"
              className="flex-1"
              variant={filter === 'todos' ? 'default' : 'outline'}
              onClick={() => setFilter('todos')}
            >
              Todos
            </Button>
            <Button
              size="sm"
              className="flex-1"
              variant={filter === 'advisor' ? 'default' : 'outline'}
              onClick={() => setFilter('advisor')}
            >
              Esperando asesor
            </Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loadingList ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : filteredConversations.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              Sin conversaciones todavía.
            </p>
          ) : (
            <ul>
              {filteredConversations.map((c) => (
                <li key={c.contactPhone}>
                  <button
                    type="button"
                    onClick={() => handleSelect(c.contactPhone)}
                    className={`flex w-full items-center gap-3 border-b px-3 py-3 text-left transition-colors hover:bg-muted ${
                      selectedPhone === c.contactPhone ? 'bg-muted' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">
                          {c.clientName ?? c.contactPhone}
                        </span>
                        {c.unreadCount > 0 && (
                          <Badge variant="destructive">{c.unreadCount}</Badge>
                        )}
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span className="truncate">
                          {c.lastMessagePreview ?? 'Sin mensajes'}
                        </span>
                        <span className="shrink-0">
                          {formatTime(c.lastMessageAt)}
                        </span>
                      </div>
                    </div>
                    <Badge variant={MODE_BADGE_VARIANTS[c.mode]}>
                      {MODE_LABELS[c.mode]}
                    </Badge>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Detalle del chat */}
      <div className="flex h-[60vh] min-h-[360px] flex-col overflow-hidden rounded-lg border lg:h-[640px]">
        {!selectedPhone ? (
          <div className="flex flex-1 items-center justify-center p-6 text-sm text-muted-foreground">
            Selecciona un chat para ver la conversación.
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-2 border-b p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {clientName ?? selectedPhone}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {selectedPhone}
                  </p>
                </div>
                <Badge variant={MODE_BADGE_VARIANTS[mode]}>
                  {MODE_LABELS[mode]}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-2">
                {mode !== 'advisor' && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 whitespace-nowrap"
                    onClick={() => void changeMode('advisor')}
                  >
                    Tomar chat
                  </Button>
                )}
                {mode !== 'bot' && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 whitespace-nowrap"
                    onClick={() => void changeMode('bot')}
                  >
                    Devolver al bot
                  </Button>
                )}
                {mode !== 'closed' && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 whitespace-nowrap"
                    onClick={() => void changeMode('closed')}
                  >
                    Cerrar chat
                  </Button>
                )}
              </div>
            </div>

            <div
              ref={messagesScrollRef}
              onScroll={handleMessagesScroll}
              className="flex-1 space-y-3 overflow-y-auto p-4"
            >
              {loadingDetail && messages.length === 0 ? (
                <div className="flex h-full items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : messages.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Sin mensajes todavía.
                </p>
              ) : (
                messages.map((m) => {
                  const isClient = m.direction === 'inbound';
                  return (
                    <div
                      key={m.id}
                      className={`flex ${isClient ? 'justify-start' : 'justify-end'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-lg px-3 py-2 text-sm ${
                          isClient
                            ? 'bg-muted text-foreground'
                            : m.direction === 'bot'
                              ? 'bg-primary text-primary-foreground'
                              : 'bg-emerald-600 text-white'
                        }`}
                      >
                        <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide opacity-80">
                          {isClient
                            ? 'Cliente'
                            : m.direction === 'bot'
                              ? 'Bot'
                              : 'Asesor'}
                        </div>
                        {m.body && <p className="whitespace-pre-wrap">{m.body}</p>}
                        {m.mediaUrl && (
                          <img
                            src={m.mediaUrl}
                            alt="adjunto"
                            className="mt-2 max-h-40 rounded"
                          />
                        )}
                        <div className="mt-1 text-right text-[10px] opacity-70">
                          {formatFull(m.createdAt)}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="border-t p-3">
              {windowExpired && (
                <p className="mb-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-700">
                  La ventana de 24 horas expiró: solo puedes enviar una
                  plantilla aprobada, no texto libre.
                </p>
              )}
              {error && (
                <p className="mb-2 rounded-md border border-destructive/30 bg-destructive/5 p-2 text-xs text-destructive">
                  {error}
                </p>
              )}
              <div className="flex items-end gap-2">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void sendMessage();
                    }
                  }}
                  disabled={windowExpired}
                  placeholder={
                    windowExpired
                      ? 'Ventana de 24 h expirada'
                      : 'Escribe una respuesta…'
                  }
                  className="min-h-[44px] flex-1 resize-none rounded-md border bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                  rows={1}
                />
                <Button
                  onClick={() => void sendMessage()}
                  disabled={windowExpired || !draft.trim() || sending}
                  aria-label="Enviar mensaje"
                  className="h-11 w-11 shrink-0 p-0"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
