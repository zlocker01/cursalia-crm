'use client';

export const dynamic = 'force-dynamic';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
// Seccion inactiva: contexto, reglas y preview (no montar para no ejecutar sus scripts)
// import { ChatbotContext } from '@/components/chatbot/chatbot-context';
// import { ChatbotLogic } from '@/components/chatbot/chatbot-logic';
// import { ChatbotPreview } from '@/components/chatbot/chatbot-preview';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
// Seccion inactiva: tabs de contexto, reglas y preview
// import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/components/ui/use-toast';
import type { ChatbotRuntimeState } from '@/interfaces/chatbot/ChatbotRuntime';
import {
  Loader2,
  Power,
  PowerOff,
  QrCode,
  RefreshCcw,
  Smartphone,
} from 'lucide-react';

const STATUS_LABELS: Record<ChatbotRuntimeState['status'], string> = {
  stopped: 'Apagado',
  starting: 'Iniciando',
  waiting_qr: 'Esperando QR',
  connected: 'Conectado',
  error: 'Con error',
};

const STATUS_BADGE_VARIANTS: Record<
  ChatbotRuntimeState['status'],
  'secondary' | 'default' | 'destructive' | 'outline'
> = {
  stopped: 'outline',
  starting: 'secondary',
  waiting_qr: 'secondary',
  connected: 'default',
  error: 'destructive',
};

// Diagnostico de la configuracion de Meta Cloud API (solo en produccion).
type MetaInfo = {
  provider: 'baileys' | 'meta';
  configured: boolean;
  missing: string[];
  webhookUrl: string;
  verifyToken: string | null;
  displayPhoneNumber: string | null;
  connectionOk: boolean;
};

export default function ChatbotPage() {
  const { toast } = useToast();
  const [runtime, setRuntime] = useState<ChatbotRuntimeState | null>(null);
  const [metaInfo, setMetaInfo] = useState<MetaInfo | null>(null);
  const [isLoadingRuntime, setIsLoadingRuntime] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const runtimeRef = useRef<ChatbotRuntimeState | null>(null);

  useEffect(() => {
    runtimeRef.current = runtime;
  }, [runtime]);

  const loadRuntimeStatus = useCallback(
    async (showErrorToast = false) => {
      try {
        const response = await fetch('/api/chatbot/runtime', {
          cache: 'no-store',
        });

        if (!response.ok) {
          throw new Error('No se pudo obtener el estado del asistente.');
        }

        const data: ChatbotRuntimeState = await response.json();

        // En Vercel cada petición puede caer en una instancia fría sin estado
        // local (`lastEventAt: null`). Eso no significa que el bot esté apagado,
        // así que no borramos un QR que ya se está mostrando.
        if (!data.lastEventAt && runtimeRef.current?.qrDataUrl) {
          return;
        }

        setRuntime(data);
      } catch (error) {
        if (showErrorToast) {
          toast({
            title: 'Error',
            description: 'No se pudo consultar el estado del asistente.',
            variant: 'destructive',
          });
        }
      } finally {
        setIsLoadingRuntime(false);
      }
    },
    [toast],
  );

  // Diagnostico de Meta Cloud API: solo aplica cuando el proveedor activo es
  // 'meta'. En modo Baileys no hace falta y no se pide.
  const loadMetaStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/chatbot/meta', { cache: 'no-store' });

      if (!response.ok) {
        return;
      }

      const data: MetaInfo = await response.json();
      setMetaInfo(data);
    } catch {
      // Mejor esfuerzo: el panel de Meta es informativo.
    }
  }, []);

  useEffect(() => {
    void loadRuntimeStatus();
    void loadMetaStatus();

    // El estado del bot se refresca solo; el diagnostico de Meta hace una
    // llamada a Graph API, asi que solo se pide al montar y con "Actualizar".
    const intervalId = window.setInterval(() => {
      void loadRuntimeStatus();
    }, 5000);

    return () => window.clearInterval(intervalId);
  }, [loadRuntimeStatus, loadMetaStatus]);

  const handleStart = async (forceNewQr = false) => {
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/chatbot/runtime', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ forceNewQr }),
      });

      if (!response.ok) {
        throw new Error('No se pudo iniciar el asistente.');
      }

      const data: ChatbotRuntimeState = await response.json();
      setRuntime(data);

      if (data.provider === 'meta') {
        toast({
          title:
            data.status === 'connected'
              ? 'Asistente activo'
              : 'No se pudo activar el asistente',
          description:
            data.status === 'connected'
              ? 'WhatsApp Cloud API quedo activo. Los mensajes entrantes se procesan por el webhook.'
              : (data.lastError ??
                'Revisa la configuracion de Meta Cloud API.'),
          variant: data.status === 'connected' ? 'success' : 'destructive',
        });
        return;
      }

      toast({
        title: 'Asistente iniciado',
        description:
          data.status === 'connected'
            ? 'WhatsApp ya esta conectado.'
            : 'Escanea el QR desde WhatsApp para vincular el bot.',
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: 'No se pudo iniciar el asistente.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStop = async () => {
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/chatbot/runtime', {
        method: 'DELETE',
      });

      if (!response.ok) {
        throw new Error('No se pudo apagar el asistente.');
      }

      const data: ChatbotRuntimeState = await response.json();
      setRuntime(data);
      toast({
        title: 'Asistente apagado',
        description: 'La sesion activa del bot se ha detenido.',
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: 'No se pudo apagar el asistente.',
        variant: 'destructive',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const primaryAction = useMemo(() => {
    const isEnabled = runtime?.enabled;

    if (isEnabled) {
      return {
        label: 'Apagar asistente',
        icon: PowerOff,
        onClick: handleStop,
        variant: 'outline' as const,
      };
    }

    return {
      label: 'Encender asistente',
      icon: Power,
      onClick: handleStart,
      variant: 'default' as const,
    };
  }, [handleStart, handleStop, runtime?.enabled]);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
          Configuración del asistente de WhatsApp
        </h1>
        <p className="text-muted-foreground">
          El flujo usa el contexto y
          las reglas guardadas en la app para responder en tiempo real.
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="space-y-2">
            <CardTitle className="flex items-center gap-3 text-xl">
              Estado del bot
              <Badge
                variant={
                  runtime
                    ? STATUS_BADGE_VARIANTS[runtime.status]
                    : STATUS_BADGE_VARIANTS.stopped
                }
              >
                {runtime ? STATUS_LABELS[runtime.status] : 'Cargando'}
              </Badge>
            </CardTitle>
            <CardDescription>
              {runtime?.provider === 'meta'
                ? 'En produccion el asistente usa WhatsApp Cloud API (Meta): sin QR y sin escanear el telefono. Los mensajes entran por el webhook.'
                : 'Enciende el bot, escanea el QR una vez y deja que el flujo de bienvenida conviva con el resto del CRM. La sesion se conserva entre reinicios.'}
            </CardDescription>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              variant="outline"
              onClick={() => {
                void loadRuntimeStatus(true);
                void loadMetaStatus();
              }}
              disabled={isLoadingRuntime || isSubmitting}
            >
              <RefreshCcw className="mr-2 h-4 w-4" />
              Actualizar
            </Button>
            {runtime?.provider !== 'meta' && (
              <Button
                variant="outline"
                onClick={() => void handleStart(true)}
                disabled={isLoadingRuntime || isSubmitting}
              >
                <QrCode className="mr-2 h-4 w-4" />
                Forzar nuevo QR
              </Button>
            )}
            <Button
              variant={primaryAction.variant}
              onClick={() => void primaryAction.onClick()}
              disabled={isLoadingRuntime || isSubmitting}
            >
              {isSubmitting ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <primaryAction.icon className="mr-2 h-4 w-4" />
              )}
              {primaryAction.label}
            </Button>
          </div>
        </CardHeader>

        <CardContent className="grid gap-6 lg:grid-cols-[1.3fr_0.9fr]">
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">Estado actual</p>
                <p className="mt-2 font-medium">
                  {runtime ? STATUS_LABELS[runtime.status] : 'Cargando...'}
                </p>
              </div>

              <div className="rounded-lg border p-4">
                <p className="text-sm text-muted-foreground">
                  {runtime?.provider === 'meta'
                    ? 'Numero conectado'
                    : 'Telefono vinculado'}
                </p>
                <p className="mt-2 font-medium">
                  {runtime?.provider === 'meta'
                    ? (metaInfo?.displayPhoneNumber ??
                      metaInfo?.missing?.[0] ??
                      'Configurando...')
                    : runtime?.hostPhone || 'Aun no vinculado'}
                </p>
              </div>
            </div>

            <div className="rounded-lg border p-4">
              <p className="text-sm font-medium">Indicaciones</p>
              <div className="mt-3 space-y-2 text-sm text-muted-foreground">
                {(runtime?.instructions?.length ?? 0) > 0 ? (
                  runtime?.instructions.map((instruction) => (
                    <p key={instruction}>{instruction}</p>
                  ))
                ) : (
                  <p>
                    Al encender el bot apareceran aqui las instrucciones para
                    completar la vinculacion o diagnosticar errores.
                  </p>
                )}
              </div>
            </div>

            {runtime?.lastError && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
                {runtime.lastError}
              </div>
            )}
          </div>

          {runtime?.provider === 'meta' ? (
            <div className="rounded-lg border bg-muted/20 p-4">
              <div className="mb-4 flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-primary" />
                <p className="font-medium">WhatsApp Cloud API (Meta)</p>
                <Badge
                  variant={
                    metaInfo?.connectionOk ? 'default' : 'secondary'
                  }
                >
                  {metaInfo?.connectionOk
                    ? 'Conexion verificada'
                    : 'Sin verificar'}
                </Badge>
              </div>

              {metaInfo && !metaInfo.configured ? (
                <div className="space-y-3 text-sm">
                  <p className="text-muted-foreground">
                    Faltan variables de entorno para usar Meta Cloud API:
                  </p>
                  <ul className="list-inside list-disc space-y-1 font-mono text-xs">
                    {metaInfo.missing.map((name) => (
                      <li key={name}>{name}</li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="space-y-4 text-sm">
                  <div className="space-y-1">
                    <p className="text-muted-foreground">
                      URL del webhook (registrala en Meta App Dashboard)
                    </p>
                    <p className="break-all rounded-md border bg-background px-3 py-2 font-mono text-xs">
                      {metaInfo?.webhookUrl ?? 'Cargando...'}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-muted-foreground">
                      Verify token (hub.verify_token)
                    </p>
                    <p className="break-all rounded-md border bg-background px-3 py-2 font-mono text-xs">
                      {metaInfo?.verifyToken ?? 'Cargando...'}
                    </p>
                  </div>

                  <ol className="list-inside list-decimal space-y-1 text-muted-foreground">
                    <li>
                      Abre developers.facebook.com &rarr; tu app &rarr;
                      WhatsApp &rarr; Configuration &rarr; Webhook.
                    </li>
                    <li>Pega la URL y el verify token de arriba.</li>
                    <li>
                      Suscribe la app al campo <em>messages</em> y guarda los
                      cambios.
                    </li>
                  </ol>

                  <p className="text-xs text-muted-foreground">
                    Solo puede responder dentro de la ventana de 24 horas desde
                    el ultimo mensaje del cliente. Para escribir primero hara
                    falta una plantilla aprobada.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border bg-muted/20 p-4">
              <div className="mb-4 flex items-center gap-2">
                {runtime?.status === 'connected' ? (
                  <Smartphone className="h-5 w-5 text-primary" />
                ) : (
                  <QrCode className="h-5 w-5 text-primary" />
                )}
                <p className="font-medium">
                  {runtime?.status === 'connected'
                    ? 'Sesion conectada'
                    : 'Codigo QR de vinculacion'}
                </p>
              </div>

              {runtime?.qrDataUrl ? (
                <div className="overflow-hidden rounded-xl border bg-white p-4">
                  <img
                    src={runtime.qrDataUrl}
                    alt="QR del asistente de WhatsApp"
                    className="mx-auto h-auto w-full max-w-[280px]"
                  />
                </div>
              ) : (
                <div className="flex min-h-[320px] items-center justify-center rounded-xl border border-dashed bg-background px-6 text-center text-sm text-muted-foreground">
                  {runtime?.status === 'connected'
                    ? 'El bot ya esta conectado y listo para responder.'
                    : 'Cuando el bot genere un QR, se mostrara aqui para escanearlo desde WhatsApp.'}
                </div>
              )}

              <p className="mt-3 text-xs text-muted-foreground">
                La sesion se conserva: no hace falta escanear de nuevo en cada
                reinicio. Usa &quot;Forzar nuevo QR&quot; solo si quieres
                vincular otro numero.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Seccion inactiva: contexto, reglas y preview.
          Comentado para que no aparezca ni se ejecuten sus scripts. */}
      {/*
      <Tabs defaultValue="context" className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="context">Contexto</TabsTrigger>
          <TabsTrigger value="rules">Reglas</TabsTrigger>
          <TabsTrigger value="preview">Preview</TabsTrigger>
        </TabsList>

        <TabsContent value="context">
          <Card>
            <CardHeader>
              <CardTitle>Contexto del negocio</CardTitle>
              <CardDescription>
                Esta informacion alimenta el flujo de bienvenida y las
                respuestas contextuales del bot.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChatbotContext />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="rules">
          <Card>
            <CardHeader>
              <CardTitle>Reglas dinamicas</CardTitle>
              <CardDescription>
                Añade respuestas simples por palabra clave. El runtime las lee
                desde Supabase para responder sin rehacer el flujo.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChatbotLogic />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preview">
          <Card>
            <CardHeader>
              <CardTitle>Preview local</CardTitle>
              <CardDescription>
                Simula la conversacion base para revisar el tono del flujo de
                bienvenida antes de usar WhatsApp.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ChatbotPreview />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      */}
    </div>
  );
}
