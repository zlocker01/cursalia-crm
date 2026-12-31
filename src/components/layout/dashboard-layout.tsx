'use client';

import type React from 'react';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Calendar,
  CameraIcon,
  Clock,
  ExternalLink,
  IdCardLanyard,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Package,
  Pencil,
  ShoppingBasket,
  Tag,
  User,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetHeader,
} from '@/components/ui/sheet';
import { ThemeToggle } from '@/components/theme-toggle';
import { useMediaQuery } from '@/hooks/use-media-query';
import { createClient } from '@/utils/supabase/client';
import { toast } from '@/components/ui/use-toast';

// Reproduce un tono corto de notificación con Web Audio (sin archivos). Se usa
// cuando el app está en primer plano, porque la notificación del sistema solo
// suena cuando la pestaña/PWA está en segundo plano.
function playNotificationSound() {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const now = ctx.currentTime;
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.25, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
    [880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(gain);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.28);
    });
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Sin audio disponible: la notificación visual sigue funcionando.
  }
}

// Emite una notificación: toast en pantalla + sonido, y notificación del
// sistema cuando la pestaña/PWA está en segundo plano. Solo actúa si el
// usuario ya concedió el permiso de notificaciones.
function emitNotification(title: string, body: string, tag?: string) {
  if (
    typeof Notification === 'undefined' ||
    Notification.permission !== 'granted'
  ) {
    return;
  }

  toast({ title, description: body, variant: 'gold' });
  playNotificationSound();

  if (document.visibilityState !== 'visible') {
    try {
      new Notification(title, { body, tag });
    } catch {
      // La notificación del sistema puede fallar en HTTP o sin soporte.
    }
  }
}

// Devuelve la marca de tiempo de "última vez que se abrió la campanita". Si
// aún no existe (primera visita), la inicializa a "ahora" para que la campanita
// arranque limpia y solo marque las notificaciones realmente nuevas.
function getLastSeen(uid: string): number {
  const key = `notif_last_seen_${uid}`;
  const value = Number(localStorage.getItem(key) || 0);
  if (!value) {
    const now = Date.now();
    localStorage.setItem(key, String(now));
    return now;
  }
  return value;
}

// Cada notificación se limpia sola 24 horas después de aparecer.
const NOTIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

const isStaleNotification = (createdAt?: string): boolean => {
  if (!createdAt) return false;
  const ms = Date.parse(createdAt);
  if (Number.isNaN(ms)) return false;
  return Date.now() - ms > NOTIFICATION_TTL_MS;
};

export function DashboardLayout({
  children,
  landingId,
}: {
  children: React.ReactNode;
  landingId: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const isMobile = useMediaQuery('(max-width: 768px)');
  const [scrolled, setScrolled] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsOpenRef = useRef(false);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >('unsupported');
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notifications, setNotifications] = useState<
    Array<{
      id: string;
      created_at?: string;
      start_datetime?: string;
      end_datetime?: string;
      status?: string;
    }>
  >([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [advisorUnreadCount, setAdvisorUnreadCount] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const userIdRef = useRef<string | null>(null);
  const [appointmentsUserId, setAppointmentsUserId] = useState<string | null>(
    null,
  );
  const appointmentsUserIdRef = useRef<string | null>(null);
  const refreshNotificationsRef = useRef<(() => void) | null>(null);
  // Chats de asesor que ya notificamos (para no repetir el aviso en cada poll).
  const notifiedAdvisorRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 0) {
        setScrolled(true);
      } else {
        setScrolled(false);
      }
    };

    window.addEventListener('scroll', handleScroll);

    return () => {
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  useEffect(() => {
    notificationsOpenRef.current = notificationsOpen;
  }, [notificationsOpen]);

  useEffect(() => {
    if (typeof Notification === 'undefined') {
      setNotificationPermission('unsupported');
      return;
    }
    setNotificationPermission(Notification.permission);
  }, []);

  useEffect(() => {
    userIdRef.current = userId;
  }, [userId]);

  useEffect(() => {
    appointmentsUserIdRef.current = appointmentsUserId;
  }, [appointmentsUserId]);

  // Notificacion de chats que esperan asesor (encuesta ligera cada 10 s).
  useEffect(() => {
    let cancelled = false;

    const pollAdvisor = async () => {
      const uid = userIdRef.current;
      if (!uid) return;

      try {
        const res = await fetch('/api/chatbot/conversations', {
          cache: 'no-store',
        });
        if (!res.ok) return;
        const json = await res.json();
        const list = Array.isArray(json?.conversations)
          ? json.conversations
          : [];

        // Solo cuentan como "nuevos" los chats de asesor donde el cliente
        // escribio despues de la ultima vez que se abrio la campanita.
        const lastSeen = getLastSeen(uid);

        const pending = list.filter(
          (c: any) =>
            c?.mode === 'advisor' &&
            c?.lastClientMessageAt &&
            Date.parse(c.lastClientMessageAt) > lastSeen,
        );

        if (cancelled) return;
        setAdvisorUnreadCount(pending.length);

        // Avisa (una sola vez) por cada chat de asesor nuevo sin notificar.
        for (const conv of pending) {
          const key = `${conv.contactPhone}:${conv.lastClientMessageAt}`;
          if (notifiedAdvisorRef.current.has(key)) continue;
          notifiedAdvisorRef.current.add(key);
          emitNotification(
            'Nuevo chat esperando asesor',
            conv.clientName
              ? `${conv.clientName} pidió hablar con un asesor.`
              : 'Un cliente pidió hablar con un asesor.',
            `advisor:${conv.contactPhone}`,
          );
        }
      } catch {
        // Mejor esfuerzo: el siguiente poll lo reintenta.
      }
    };

    void pollAdvisor();
    const id = window.setInterval(() => void pollAdvisor(), 10000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  // Limpia cada notificación 24 horas después de aparecer, aunque el usuario
  // mantenga la pestaña abierta sin recargar.
  useEffect(() => {
    const id = window.setInterval(() => {
      setNotifications((prev) =>
        prev.filter((n) => !isStaleNotification(n.created_at)),
      );
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const supabase = createClient();

    const formatDateTime = (iso?: string) => {
      if (!iso) return 'Fecha no disponible';
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return 'Fecha no disponible';
      return d.toLocaleString('es-MX', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    };

    const normalizeStatus = (value?: string) =>
      (value || '').trim().toLowerCase();
    const isTerminalStatus = (value?: string) => {
      const s = normalizeStatus(value);
      return (
        s === 'cancelada' ||
        s === 'completada' ||
        s === 'finalizada' ||
        s === 'terminada' ||
        s === 'completed' ||
        s === 'done' ||
        s === 'cancelled'
      );
    };

    const isExpired = (endIso?: string) => {
      if (!endIso) return false;
      const ms = Date.parse(endIso);
      if (Number.isNaN(ms)) return false;
      return ms < Date.now();
    };

    const loadInitial = async (uid: string) => {
      setNotificationsLoading(true);
      try {
        const res = await fetch(
          `/api/appointments?private=1&landingPageId=${encodeURIComponent(landingId)}`,
        );
        const json = await res.json();
        const ownerUserId =
          typeof json?.ownerUserId === 'string' ? json.ownerUserId : uid;
        appointmentsUserIdRef.current = ownerUserId;
        setAppointmentsUserId(ownerUserId);
        const list = Array.isArray(json?.data) ? json.data : [];
        const mapped = list
          .map((a: any) => ({
            id: String(a.id),
            created_at: a.created_at as string | undefined,
            start_datetime: a.start_datetime as string | undefined,
            end_datetime: a.end_datetime as string | undefined,
            status: a.status as string | undefined,
          }))
          .filter(
            (n: any) =>
              !isTerminalStatus(n.status) &&
              !isExpired(n.end_datetime) &&
              !isStaleNotification(n.created_at),
          )
          .sort((a: any, b: any) => {
            const am = a.created_at ? Date.parse(a.created_at) : 0;
            const bm = b.created_at ? Date.parse(b.created_at) : 0;
            return bm - am;
          })
          .slice(0, 10);

        if (cancelled) return;

        setNotifications(mapped);

        const lastSeen = getLastSeen(uid);
        const unread = mapped.filter((n: { created_at?: string }) => {
          const ms = n.created_at ? Date.parse(n.created_at) : 0;
          return ms > lastSeen;
        }).length;
        if (!notificationsOpenRef.current) {
          setUnreadCount(unread);
        }
      } catch {
        if (!cancelled) {
          setNotifications([]);
          setUnreadCount(0);
        }
      } finally {
        if (!cancelled) {
          setNotificationsLoading(false);
        }
      }
    };

    const init = async () => {
      const { data, error } = await supabase.auth.getUser();
      const uid = data?.user?.id;
      if (error || !uid || cancelled) return;
      setUserId(uid);
      await loadInitial(uid);

      const subscriptionUserId = appointmentsUserIdRef.current ?? uid;

      const upsertNotification = (row: any) => {
        const item = {
          id: String(row.id),
          created_at: row.created_at as string | undefined,
          start_datetime: row.start_datetime as string | undefined,
          end_datetime: row.end_datetime as string | undefined,
          status: row.status as string | undefined,
        };

        setNotifications((prev) => {
          if (
            isTerminalStatus(item.status) ||
            isExpired(item.end_datetime) ||
            isStaleNotification(item.created_at)
          ) {
            return prev.filter((p) => p.id !== item.id);
          }
          const next = [item, ...prev.filter((p) => p.id !== item.id)];
          return next.slice(0, 10);
        });
      };

      const channel = supabase
        .channel(`appointments-notifications-${uid}`)
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'appointments',
            filter: `user_id=eq.${subscriptionUserId}`,
          },
          (payload) => {
            if (cancelled) return;
            const row = (payload as any)?.new ?? {};
            if (isTerminalStatus(row?.status) || isExpired(row?.end_datetime))
              return;
            upsertNotification(row);

            const lastSeen = getLastSeen(uid);
            const createdMs = row?.created_at ? Date.parse(row.created_at) : 0;
            const shouldCountAsUnread =
              createdMs > lastSeen && !notificationsOpenRef.current;
            if (shouldCountAsUnread) {
              setUnreadCount((c) => Math.min(99, c + 1));
            }

            emitNotification(
              'Nueva cita agendada',
              `Fecha: ${formatDateTime(row?.start_datetime)}`,
              String(row.id),
            );
          },
        )
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'appointments',
            filter: `user_id=eq.${subscriptionUserId}`,
          },
          (payload) => {
            if (cancelled) return;
            const row = (payload as any)?.new ?? {};
            if (!row?.id) return;
            upsertNotification(row);
          },
        )
        .on(
          'postgres_changes',
          {
            event: 'DELETE',
            schema: 'public',
            table: 'appointments',
            filter: `user_id=eq.${subscriptionUserId}`,
          },
          (payload) => {
            if (cancelled) return;
            const row = (payload as any)?.old ?? {};
            const id = row?.id ? String(row.id) : null;
            if (!id) return;
            setNotifications((prev) => prev.filter((p) => p.id !== id));
          },
        )
        .subscribe();

      refreshNotificationsRef.current = () => {
        const currentUid = userIdRef.current;
        if (!currentUid) return;
        void loadInitial(currentUid);
      };

      const handleVisibility = () => {
        if (document.visibilityState === 'visible') {
          refreshNotificationsRef.current?.();
        }
      };
      window.addEventListener('visibilitychange', handleVisibility);
      window.addEventListener('focus', handleVisibility);

      return () => {
        window.removeEventListener('visibilitychange', handleVisibility);
        window.removeEventListener('focus', handleVisibility);
        supabase.removeChannel(channel);
      };
    };

    let cleanup: void | (() => void);
    init().then((c) => {
      cleanup = c;
    });

    return () => {
      cancelled = true;
      if (cleanup) cleanup();
    };
  }, []);

  const requestNotificationsPermission = async () => {
    if (typeof Notification === 'undefined') {
      setNotificationPermission('unsupported');
      return;
    }
    const permission = await Notification.requestPermission();
    setNotificationPermission(permission);
  };

  const routes = [
    {
      title: 'Dashboard',
      href: '/session/admin/dashboard',
      icon: LayoutDashboard,
    },
    {
      title: 'Editor de Landing',
      href: '/session/admin/landing-editor',
      icon: Pencil,
    },
    {
      title: 'Personal',
      href: '/session/admin/employees',
      icon: Users,
    },
    {
      title: 'Galeria de Imagenes',
      href: '/session/admin/images-gallery',
      icon: CameraIcon,
    },
    {
      title: 'Gestión de Horarios',
      href: '/session/admin/schedule',
      icon: Clock,
    },
    {
      title: 'Servicios',
      href: '/session/admin/services',
      icon: ShoppingBasket,
    },
    {
      title: 'Inventario',
      href: '/session/admin/inventory',
      icon: Package,
    },
    {
      title: 'Promociones',
      href: '/session/admin/promotions',
      icon: Tag,
    },
    {
      title: 'Horario de Clases',
      href: `/session/admin/calendar/${landingId}`,
      icon: Calendar,
    },
    {
      title: 'Alumnos',
      href: '/session/admin/clients',
      icon: IdCardLanyard,
    },
    {
      title: 'Asistente',
      href: '/session/admin/chatbot',
      icon: MessageSquare,
    },
    {
      title: 'Perfil',
      href: '/session/admin/profile',
      icon: User,
    },
  ];

  // Cerrar el menú móvil cuando cambia el tamaño de la pantalla
  useEffect(() => {
    if (!isMobile) {
      setOpen(false);
    }
  }, [isMobile]);

  // Cerrar el menú móvil cuando cambia la ruta
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <div className="flex min-h-screen flex-col md:flex-row bg-background text-foreground transition-colors duration-300">
      {/* Desktop Sidebar */}
      <div className="hidden w-64 flex-col border-r bg-blushLight dark:bg-card md:flex">
        <div className="flex h-16 items-center border-b px-0">
          <Link
            href="/session/admin/dashboard"
            className="flex h-full w-full items-center justify-center gap-2 overflow-hidden font-semibold font-serif"
          >
            <img
              src="/landing-page/logo.webp"
              alt="Cursalia Experiencias Gastronómicas"
              className="h-40 w-auto max-w-full shrink-0 object-contain hidden dark:block"
            />
            <img
              src="/landing-page/logoDark.webp"
              alt="Cursalia Experiencias Gastronómicas"
              className="h-40 w-auto max-w-full shrink-0 object-contain dark:hidden"
            />
          </Link>
        </div>
        <div className="flex-1 overflow-auto py-2">
          <nav className="grid gap-1 px-2">
            {routes.map((route) => (
              <Button
                key={route.href}
                variant={pathname === route.href ? 'secondary' : 'ghost'}
                className={cn(
                  'justify-start gap-2',
                  pathname === route.href && 'font-medium',
                )}
                asChild
              >
                <Link href={route.href}>
                  <route.icon className="h-5 w-5" />
                  {route.title}
                </Link>
              </Button>
            ))}
          </nav>
        </div>
        <div className="border-t p-4">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
              <Users className="h-4 w-4 text-primary" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium">Cursalia</p>
              <p className="text-xs text-muted-foreground">Administrador</p>
            </div>
            <ThemeToggle />
          </div>
        </div>
      </div>

      {/* Mobile Sidebar */}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="left"
          className="p-0 w-[80%] max-w-[300px] bg-blushLight dark:bg-card"
        >
          <SheetHeader className="border-b px-0 py-0">
            <SheetTitle className="flex items-center justify-center gap-2 overflow-hidden p-0 font-serif">
              <Link
                href="/session/admin/dashboard"
                className="flex h-16 w-full items-center justify-center gap-2 overflow-hidden font-semibold"
              >
                <img
                  src="/landing-page/logo.webp"
                  alt="Cursalia Experiencias Gastronómicas"
                  className="h-40 w-auto max-w-full shrink-0 object-contain hidden dark:block"
                />
                <img
                  src="/landing-page/logoDark.webp"
                  alt="Cursalia Experiencias Gastronómicas"
                  className="h-40 w-auto max-w-full shrink-0 object-contain dark:hidden"
                />
              </Link>
            </SheetTitle>
          </SheetHeader>
          <div className="flex-1 overflow-auto">
            <div className="flex flex-col gap-1 p-2">
              {routes.map((route) => (
                <Button
                  key={route.href}
                  variant={pathname === route.href ? 'secondary' : 'ghost'}
                  className={cn(
                    'justify-start gap-2',
                    pathname === route.href && 'font-medium',
                  )}
                  asChild
                  onClick={() => setOpen(false)}
                >
                  <Link href={route.href}>
                    <route.icon className="h-5 w-5" />
                    {route.title}
                  </Link>
                </Button>
              ))}
            </div>
          </div>
          <div className="border-t p-4">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center">
                <Users className="h-4 w-4 text-primary" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium">Cursalia</p>
                <p className="text-xs text-muted-foreground">Administrador</p>
              </div>
              <ThemeToggle />
            </div>
          </div>
        </SheetContent>
      </Sheet>

      {/* Main Content */}
      <div className="flex flex-1 flex-col">
        <header
          className={`sticky top-0 z-10 flex h-14 items-center gap-4 border-b px-4 md:px-6 transition-colors duration-300 ${
            scrolled
              ? 'bg-blushLight/90 shadow-lg dark:bg-secondary/90'
              : 'bg-blushLight dark:bg-card'
          }`}
        >
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden text-gold"
            onClick={() => setOpen(true)}
          >
            <Menu className="h-5 w-5" />
            <span className="sr-only">Toggle Menu</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            asChild
            className="self-start sm:self-auto"
          >
            <Link href="/" target="_blank" className="mt-3 md:mt-0">
              <ExternalLink className="mr-2 h-4 w-4" />
              Ver Landing Page en Vivo
            </Link>
          </Button>
          <div className="ml-auto flex items-center gap-2">
            <DropdownMenu
              open={notificationsOpen}
              onOpenChange={(value) => {
                setNotificationsOpen(value);
                const uid = userIdRef.current;
                if (value && uid) {
                  refreshNotificationsRef.current?.();
                  const now = Date.now();
                  localStorage.setItem(`notif_last_seen_${uid}`, String(now));
                  setUnreadCount(0);
                  setAdvisorUnreadCount(0);
                }
              }}
            >
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="relative">
                  <Bell className="h-5 w-5" />
                  {unreadCount + advisorUnreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-[11px] font-medium text-destructive-foreground">
                      {unreadCount + advisorUnreadCount > 9
                        ? '9+'
                        : unreadCount + advisorUnreadCount}
                    </span>
                  )}
                  <span className="sr-only">Notificaciones</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80">
                <DropdownMenuLabel>Notificaciones</DropdownMenuLabel>
                <DropdownMenuSeparator />

                {notificationPermission !== 'unsupported' &&
                  notificationPermission !== 'granted' && (
                    <>
                      <DropdownMenuItem
                        onSelect={(e) => {
                          e.preventDefault();
                          void requestNotificationsPermission();
                        }}
                      >
                        Activar notificaciones
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                    </>
                  )}

                {advisorUnreadCount > 0 && (
                  <>
                    <DropdownMenuItem
                      onSelect={(e) => {
                        e.preventDefault();
                        router.push('/session/admin/chatbot');
                      }}
                      className="flex flex-col items-start gap-0.5"
                    >
                      <span className="text-sm font-medium">
                        {advisorUnreadCount === 1
                          ? 'Un chat esperando asesor'
                          : `${advisorUnreadCount} chats esperando asesor`}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Un cliente pidió hablar con un asesor.
                      </span>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}

                {notificationsLoading ? (
                  <DropdownMenuItem disabled>Cargando...</DropdownMenuItem>
                ) : notifications.length === 0 && advisorUnreadCount === 0 ? (
                  <DropdownMenuItem disabled>
                    Sin notificaciones
                  </DropdownMenuItem>
                ) : (
                  notifications.map((n) => (
                    <DropdownMenuItem
                      key={n.id}
                      onSelect={(e) => {
                        e.preventDefault();
                        router.push(`/session/admin/calendar/${landingId}`);
                      }}
                      className="flex flex-col items-start gap-0.5"
                    >
                      <span className="text-sm font-medium">
                        Nueva cita agendada
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {n.start_datetime
                          ? new Date(n.start_datetime).toLocaleString('es-MX', {
                              year: 'numeric',
                              month: 'short',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Fecha no disponible'}
                        {n.status ? ` · ${n.status}` : ''}
                      </span>
                    </DropdownMenuItem>
                  ))
                )}

                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    router.push(`/session/admin/calendar/${landingId}`);
                  }}
                >
                  Ver calendario
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <ThemeToggle />
          </div>
        </header>
        <main className="flex-1 p-4 md:p-6 overflow-x-hidden">{children}</main>
      </div>
    </div>
  );
}
