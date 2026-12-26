This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Chatbot de WhatsApp

El asistente puede operar por dos canales, elegidos con `WHATSAPP_PROVIDER`:

| Entorno | Proveedor | Cómo se conecta |
| --- | --- | --- |
| Desarrollo local (`pnpm dev`) | `baileys` | Conexión directa a WhatsApp Web con QR |
| Producción (Vercel) | `meta` | WhatsApp Cloud API oficial, sin QR |

Si `WHATSAPP_PROVIDER` no está definido, se usa `meta` en Vercel/producción y
`baileys` en local.

### Desarrollo: Baileys con QR

1. `pnpm dev` y abre **Session → Admin → Configuración del asistente**.
2. Pulsa **Encender asistente** y escanea el QR una sola vez desde WhatsApp
   (Ajustes → Dispositivos vinculados → Vincular dispositivo).
3. La sesión se guarda en `.whatsapp-bot/runtime/` y **sobrevive a los
   reinicios de `next dev`**: no hay que volver a escanear.
4. Para vincular otro número, pulsa **Forzar nuevo QR** (o define
   `CHATBOT_FORCE_NEW_QR=true`), que borra el store y vuelve a pedir escaneo.

### Producción: Meta WhatsApp Cloud API

Variables obligatorias (ver `.env.example`):

```
META_PHONE_NUMBER_ID     # Meta App Dashboard → WhatsApp → API setup
META_ACCESS_TOKEN        # token permanente con whatsapp_business_messaging
META_VERIFY_TOKEN        # cadena libre que tú eliges
META_APP_SECRET          # App Dashboard → Settings → Advanced
CHATBOT_OWNER_USER_ID    # user id del CRM dueño del bot
```

Configuración del webhook en [developers.facebook.com](https://developers.facebook.com):

1. App Dashboard → **WhatsApp → Configuration → Webhook**.
2. Callback URL: `https://<tu-dominio>/api/chatbot/webhook`
3. Verify token: el valor de `META_VERIFY_TOKEN`.
4. Suscribe la app al campo **messages** y guarda.

La ruta `GET /api/chatbot/webhook` responde a la verificación de Meta y
`POST /api/chatbot/webhook`:

- valida la firma `X-Hub-Signature-256` con `META_APP_SECRET`;
- reclama cada mensaje de forma atómica en
  `chatbot_processed_messages` (Supabase), con lease de 90 s y política
  *fail-closed*: si no se puede deduplicar se devuelve `500` para que Meta
  reintente, nunca se procesa a ciegas;
- responde con la misma lógica de menú que usa Baileys
  (`src/lib/chatbot/flows.ts`);
- marca el mensaje como procesado **sólo** cuando las respuestas se enviaron;
  si algo falla después de reclamarlo, borra la fila para que el reintento de
  Meta pueda volver a tomarla.

Aplica la migración antes de activar el webhook:

```bash
supabase db push   # aplica supabase/migrations/0024_chatbot_runtime_state.sql
```

> Meta sólo deja responder dentro de la ventana de 24 h desde el último
> mensaje del cliente. Para escribir primero hace falta una plantilla
> aprobada.

El código que lee `META_PHONE_NUMBER_ID` y `META_ACCESS_TOKEN` está aislado en
`src/lib/chatbot/meta-config.ts` (`getMetaConfig()`), de modo que pasar a varios
números por usuario (consulta a Supabase) no obliga a reescribir el webhook.


You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
