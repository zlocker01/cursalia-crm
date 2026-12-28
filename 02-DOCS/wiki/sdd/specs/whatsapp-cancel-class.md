---
type: spec
title: Spec - Cancelar clase desde el asistente de WhatsApp
description: WHAT and WHY: el cliente cancela su propia clase por WhatsApp usando su número, con confirmación.
tags: [sdd, spec]
timestamp: 2026-12-27T00:00:00Z
topic: sdd
slug: whatsapp-cancel-class
status: draft
branch: main
---

# Spec - Cancelar clase desde el asistente de WhatsApp

> Slug: `whatsapp-cancel-class` · Status: draft · Created: 2026-12-27
> Inherits: [constitution](../constitution.md)

## Problem & why

Un cliente (alumno de la escuela de gastronomía) no puede cancelar una clase por
su cuenta desde WhatsApp: hoy la cancelación se hace en el panel admin, lo que
obliga al alumno a escribir por otro canal y a un humano a intervenir.

## Cost of not building it

Cada cancelación sigue consumiendo tiempo del equipo en un canal manual, y los
alumnos no tienen forma autónoma de liberar su cupo. El costo es operativo y de
experiencia, no de pérdida de datos.

## The cheapest alternative

Seguir derivando al alumno a un asesor (la opción actual del menú, que sólo da
pasos + contacto). No resuelve el problema: exige intervención humana igual.

## Goals

- El alumno identifica sus clases próximas a partir de su número de WhatsApp.
- El alumno selecciona una clase y la cancela con una confirmación explícita.
- La cancelación queda registrada (clase pasa a "Cancelada"), sin borrado físico.

## Non-goals / out of scope

- No se borra (DELETE) la clase: se marca como "Cancelada" (reversible, conserva historial).
- No se cancelan clases pasadas ni clases de otro cliente.
- No se gestionan reactivaciones ni reprogramaciones desde el bot.
- No se toca el formulario público `/citas` ni el panel admin.

## Users & context

El alumno (cliente con `client_id`) que ya tiene clases reservadas y escribe al
bot desde el número registrado en su ficha.

## What the user can do

Un cliente con número registrado y clases futuras puede, desde el chat, elegir
"cancelar clase", ver sus próximas clases, elegir una por número y confirmar la
cancelación. Un número no registrado recibe un mensaje que lo deriva a un asesor.

## What result they get

Una lista numerada de sus próximas clases y, tras confirmar, un mensaje de
"clase cancelada". El número se asocia al cliente comparando los últimos 10
dígitos (tolera 521…, +52 …, 246…).

## What it must respect

- No cruzar datos entre clientes: la cancelación sólo aplica a clases del cliente
  dueño del número (`user_id` + `client_id` + `id`).
- El resto del menú (opciones 1–8) sigue funcionando igual.
- El estado multi-turno sobrevive al serverless (persistido, no en memoria).

## How it proves it

E2E en producción: escribir "cancelar clase" → ver lista → elegir número →
confirmar "sí" → verificar en `appointments` que el `status` pasó a "Cancelada".

## Behaviour

- Main path: pedir cancelar → lista de clases → elegir → confirmar → clase cancelada.
- Edge cases: sin cliente por teléfono, sin clases próximas, número fuera de rango, respuesta ambigua.
- Error paths: fallo de BD al cancelar → mensaje de reintento; no se revela detalle técnico.

## Acceptance criteria

- Given un cliente con clases futuras, When escribe "cancelar clase", Then ve sus clases numeradas.
- Given la lista mostrada, When elige un número válido, Then se le pide confirmación.
- Given la confirmación, When responde "sí", Then la clase pasa a "Cancelada" y recibe confirmación.
- Given un número sin cliente, When pide cancelar, Then recibe derivación a asesor (sin datos ajenos).

## Points to clarify

- **suposición tomada** - Se cancela con estado "Cancelada" (soft), no DELETE. *Base:* lo eligió el usuario. *Riesgo:* si más adelante quieren borrado físico, cambia una línea.
- **suposición tomada** - Horas mostradas en `America/Mexico_City`. *Base:* negocio en México. *Riesgo:* si operan en otra zona, cambia el formato.
- **suposición tomada** - Máximo 6 clases listadas. *Base:* legibilidad. *Riesgo:* un alumno con más clases verá un recorte.
