---
author: Diego Beristain
branch: main
status: in-progress
---
# Reparar el CRUD de alumnos (editar y borrar)

## Intent

El usuario no podía editar ni borrar alumnos desde el panel:

- **Editar** → 500: `🚀 ~ updateClient error: invalid input syntax for type
  date: ""` (logs de Vercel, 2 intentos a las 02:05 y 02:08). El formulario
  envía `birthday: ""` y la columna `clients.birthday` es tipo `date`.
- **Borrar** → parecía no funcionar: el `DELETE` sí ejecutaba
  (`is_active = false` visible en la BD), pero el `GET /api/clients` caía en un
  fallback que devolvía **todos** los clientes sin filtrar, resucitando a los
  eliminados. La columna `status` que el query principal usa no existe en la
  tabla `clients` (verificado en `information_schema`).

## Scope

**Dentro:**

- `src/data/clients/updateClient.ts` — sanitizar payload: sólo columnas
  editables conocidas y `""` → `null` (fechas).
- `src/app/api/clients/route.ts` (GET) — fallback filtra `is_active = true`.
- `src/data/clients/getClients.ts` — ambos fallbacks filtran `is_active = true`
  en vez de devolver todos.
- `src/components/clients/client-details.tsx` + `clients-page-client.tsx` —
  tras guardar, `mutate('/api/clients')` + `onSaveSuccess` para refrescar la
  lista y el panel al instante.

**Fuera:**

- El esquema de la BD (no hay migración; no se añade columna `status`).
- El flujo de borrado (soft delete por `is_active`) — se mantiene.
- El formulario (`client-form.tsx`) — sin cambios.

## Checklist

- [x] Edición ya no envía `""` a columnas date — prueba: `tsc --noEmit` sin errores
- [x] Listado excluye `is_active = false` — prueba: revisión del fallback del GET
- [x] Lista se refresca tras guardar — prueba: `onSaveSuccess` conectado en la página
- [x] `pnpm ts-lint` y `biome check` en verde — prueba: salida de los comandos
- [x] `rsc risk` ejecutado y tier registrado — prueba: salida del comando
- [ ] Edición y borrado verificados en producción — prueba: prueba manual
      del usuario tras el deploy

## Evidence

- Logs de Vercel: `PUT /api/clients/de06a745…` → `invalid input syntax for
  type date: ""` (2 ocurrencias).
- BD: `clients` no tiene columna `status`; único cliente con `is_active=false`.
- `pnpm ts-lint` → sin errores.
- `biome check` sobre los 5 archivos → sin errores.
- `npx @ericrisco/rsc risk` → **tier 1** (classes: default; 1 reviewer
  sugerido; sin aprobación humana requerida; sin migraciones).

## Next

Commit en main, push y prueba manual de editar/borrar en el navegador.

## Seguimiento (ronda 2): "se guarda pero no aparece en /clients"

Evidencia: la BD no tiene fila nueva y no hay `POST /api/clients` con error en
logs (60m) → el guardado no llegaba a insertar y el form aun así mostraba
"Cliente guardado".

Dos causas:

1. **Toast de éxito falso**: `client-form.tsx` tosteaba éxito siempre (el
   `onSubmit` no lanzaba) aunque el POST fallara. Ahora `handleCreateClient`
   lanza `Error` con el motivo del servidor y el form muestra ese mensaje.
2. **Duplicado bloqueado por un alumno borrado**: el chequeo de email/teléfono
   no miraba `is_active`, así que re-crear a una persona eliminada daba 409
   silencioso. Ahora, si el duplicado está `is_active = false`, se **reactiva**
   con los datos nuevos (200) en vez de rechazar.

Verificado: `tsc --noEmit` y `biome check` en verde; `rsc risk` tier 1.
