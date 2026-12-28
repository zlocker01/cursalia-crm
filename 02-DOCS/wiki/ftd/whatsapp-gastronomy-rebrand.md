---
author: Diego Beristain
branch: main
status: in-progress
---
# Alinear el flujo del bot con la escuela de gastronomía (y añadir cancelar clase)

## Intent

El dominio ya es una escuela de gastronomía (clases, alumnos), pero el texto del
asistente seguía hablando de "clínica" y "cita", con emojis de diente, y enviaba
la imagen de hero de Supabase. Se alinea el copy, se añade el flujo de cancelar
clase y se cambia la imagen de bienvenida por el logo oscuro de la marca.

## Scope

**Dentro (`src/lib/chatbot/flows.ts`):**

- "clínica" → "escuela de gastronomía" (menú, saludo, opción 1, texto de info).
- "cita" → "clase" (opción 3, mensaje de agenda, keywords).
- Emojis de diente (🦷) → pastel/comida (🍰 🍽️).
- Menú pasa de 8 a 9 opciones: nueva opción "9️⃣ Cancelar una clase ❌".
- `buildCancelMessage` (pasos + teléfono/correo de contacto, sin página nueva).
- Bienvenida envía el logo (`/landing-page/logoDark.webp`) en vez del hero de BD.

**Fuera:**

- `brand.ts` (CLINIC_NAME ya apunta a "Cursalia - Experiencias Gastronómicas").
- El formulario `/citas` y la cancelación real (sigue en el panel admin).
- `meta-sender.ts`, `route.ts`, `runtime.ts` — sin cambios.

## Checklist

- [x] Copy y emojis actualizados — prueba: `tsc --noEmit` sin errores
- [x] Opción 9 "cancelar clase" + keywords `cancelar*` — prueba: revisión del diff
- [x] Logo en bienvenida en vez de hero — prueba: `buildWelcomeMessages` usa `WELCOME_LOGO_URL`
- [x] `pnpm ts-lint` y `biome check` en verde — prueba: salida de comandos
- [x] `rsc risk` ejecutado y tier registrado — prueba: salida del comando

## Evidence

- `pnpm ts-lint` → sin errores.
- `pnpm exec biome check src/lib/chatbot/flows.ts` → sin errores.
- `npx @ericrisco/rsc risk` → **tier 1** (classes: default, docs; 1 reviewer sugerido;
  sin aprobación humana requerida).

## Next

Commit en main, push, y confirmar en el bot que el menú muestra las 9 opciones.
