---
author: Diego Beristain
branch: main
status: in-progress
---
# Normalizar el formato del destinatario en WhatsApp Cloud API (521 → 52)

## Intent

El bot responde a mensajes entrantes de WhatsApp pero Meta rechaza el envío con
`(#131030) Recipient phone number not in allowed list`, y el webhook devuelve 500.

Causa raíz verificada con experimento en Graph API Explorer (2026-12-27):

- `to: "522461271229"` → **éxito** (wamid entregado).
- `to: "5212461271229"` → **131030**.

El webhook de Meta entrega el campo `from` con el prefijo de móvil antiguo de México
(`521` + 10 dígitos); nuestro código lo ecoa tal cual (`route.ts: to: message.from`),
pero la lista de permitidos del modo test guarda el número en formato largo estándar
(`52` + 10 dígitos). Meta compara dígitos crudos → rechazo.

Fix: normalizar `to` en el punto único de envío (`meta-sender.ts`) antes del POST a
`/{phone_number_id}/messages`.

## Scope

**Dentro:**

- `src/lib/chatbot/meta-sender.ts` — normalizar el destinatario una sola vez en
  `sendMetaMessages`, con regla conservadora: sólo `^(\+)?521\d{10}$` → quitar el `1`
  (México es el único país con código 52; 11 dígitos nacionales sin el prefijo
  antiguo no existen, así que la regla no puede tocar otros números válidos).
- Log cuando se aplique la normalización (evidencia en logs de Vercel).

**Fuera:**

- `route.ts`, `flows.ts` — sin cambios; siguen ecoando `message.from`.
- El modo de reintentos del webhook (500 + liberar claim) — diseño propio, no tocar.
- El toggle Test/Live de Meta — decisión del usuario, ajena a este fix.

## Checklist

- [x] Normalización aplicada en `sendMetaMessages` — prueba: `tsc --noEmit` sin errores
- [x] Regla acotada a `521` + 10 dígitos, con comentario del porqué — prueba: revisión del diff
- [x] `pnpm ts-lint` y `biome check` en verde — prueba: salida de los comandos
- [x] `rsc risk` ejecutado y tier registrado — prueba: salida del comando
- [ ] Envío real verificado en producción (131030 desaparece) — prueba: logs de Vercel
      tras escribir "hola" al bot

## Evidence

- `pnpm ts-lint` → sin errores (tsc --noEmit).
- `pnpm exec biome check src/lib/chatbot/meta-sender.ts` → sin errores.
- `npx @ericrisco/rsc risk` → **tier 1** (classes: default, docs; 1 reviewer sugerido;
  sin aprobación humana requerida). Cambio localizado: una función + un call-site.

## Next

Commit en main, push, y confirmar en producción que el 131030 desaparece.
