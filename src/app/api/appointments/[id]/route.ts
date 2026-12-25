import { type NextRequest, NextResponse } from 'next/server';
import { getAppointmentById } from '@/data/appointments/getAppointmentById';
import { deleteAppointment } from '@/data/appointments/deleteAppointment';
import { updateAppointment } from '@/data/appointments/updateAppointment';
import { findConflicts } from '@/data/appointments/findConflicts';
import { createClient } from '@/utils/supabase/server';
import { addDays, addYears, getDay } from 'date-fns';

export async function GET(
  _: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const appointment = await getAppointmentById(params.id);
  if (!appointment) {
    return NextResponse.json({ error: 'Cita no encontrada.' }, { status: 404 });
  }
  return NextResponse.json({ appointment });
}

export async function PUT(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const id = params.id;
  if (!id || id === 'undefined') {
    return NextResponse.json(
      { message: 'Falta el ID de la cita.' },
      { status: 400 },
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { message: 'No autenticado.', details: 'Inicia sesión para continuar.' },
      { status: 401 },
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { applyTo, ...updateData } = body as Record<string, any> & {
      applyTo?: 'single' | 'future' | 'series';
    };

    // Limpiar datos antes de actualizar
    if (updateData.client_id === '') {
      updateData.client_id = null;
    }
    // updateAppointment no debe recibir campos de recurrencia ni applyTo
    delete updateData.is_recurring;
    const recurringDays: number[] | undefined = Array.isArray(
      updateData.recurring_days,
    )
      ? updateData.recurring_days
      : undefined;
    delete updateData.recurring_days;
    const recurringEndDate: string | undefined = updateData.recurring_end_date;
    delete updateData.recurring_end_date;

    // =============================================
    // ACTUALIZACIÓN SIMPLE (solo esta clase)
    // =============================================
    if (!applyTo || applyTo === 'single') {
      const current = await getAppointmentById(id);
      if (!current) {
        return NextResponse.json(
          { error: 'Cita no encontrada.' },
          { status: 404 },
        );
      }

      // Si cambia la hora de inicio y no se envía fin, recalcular el fin
      // manteniendo la duración original de la clase.
      if (updateData.start_datetime && !updateData.end_datetime) {
        const durationMs =
          new Date(current.end_datetime).getTime() -
          new Date(current.start_datetime).getTime();
        if (durationMs > 0) {
          updateData.end_datetime = new Date(
            new Date(updateData.start_datetime).getTime() + durationMs,
          ).toISOString();
        }
      }

      const start = updateData.start_datetime || current.start_datetime;
      const end = updateData.end_datetime || current.end_datetime;

      // Solo validamos conflictos cuando cambian los horarios de la clase.
      if (updateData.start_datetime || updateData.end_datetime) {
        const conflicts = await findConflicts({
          userId: user.id,
          occurrences: [{ start_datetime: start, end_datetime: end }],
          excludeId: id,
        });
        if (conflicts.length > 0) {
          return NextResponse.json(
            {
              success: false,
              message:
                'Conflicto de horario: ya existe una clase en ese horario.',
            },
            { status: 409 },
          );
        }
      }

      const updatedAppointment = await updateAppointment(id, updateData);
      if (!updatedAppointment) {
        return NextResponse.json(
          { error: 'Cita no encontrada o no se pudo actualizar.' },
          { status: 404 },
        );
      }
      return NextResponse.json({
        message: 'Clase actualizada correctamente.',
        appointment: updatedAppointment,
      });
    }

    // Obtener la clase para conocer series_id y start_datetime
    const current = await getAppointmentById(id);
    if (!current) {
      return NextResponse.json(
        { error: 'Cita no encontrada.' },
        { status: 404 },
      );
    }

    if (!current.series_id) {
      // Si no pertenece a serie, actualización simple
      const updatedAppointment = await updateAppointment(id, updateData);
      if (!updatedAppointment) {
        return NextResponse.json(
          { error: 'Cita no encontrada o no se pudo actualizar.' },
          { status: 404 },
        );
      }
      return NextResponse.json({
        message: 'Clase actualizada (no pertenece a serie).',
        appointment: updatedAppointment,
      });
    }

    if (applyTo === 'series') {
      // --- Regeneración con nuevos días de recurrencia ---
      if (recurringDays && recurringDays.length > 0) {
        const startDate = new Date(
          updateData.start_datetime || current.start_datetime,
        );
        const durationMs = updateData.end_datetime
          ? new Date(updateData.end_datetime).getTime() - startDate.getTime()
          : new Date(current.end_datetime).getTime() -
            new Date(current.start_datetime).getTime();

        // Borrar futuras (>= startDate) de la serie
        const { error: deleteError } = await supabase
          .from('appointments')
          .delete()
          .eq('series_id', current.series_id)
          .gte('start_datetime', startDate.toISOString());

        if (deleteError) {
          return NextResponse.json(
            { error: deleteError.message },
            { status: 500 },
          );
        }

        // Regenerar
        const rows: Array<Record<string, unknown>> = [];
        const limitDate = recurringEndDate
          ? new Date(recurringEndDate)
          : addYears(new Date(), 1);
        limitDate.setHours(23, 59, 59, 999);

        let cursor = new Date(startDate);
        while (cursor <= limitDate) {
          if (recurringDays.includes(getDay(cursor))) {
            const startForDay = new Date(cursor);
            startForDay.setHours(
              startDate.getHours(),
              startDate.getMinutes(),
              0,
              0,
            );
            const endForDay = new Date(startForDay.getTime() + durationMs);

            rows.push({
              client_id: updateData.client_id ?? current.client_id,
              service_id: updateData.service_id ?? current.service_id,
              promotion_id: updateData.promotion_id ?? current.promotion_id ?? null,
              status: updateData.status ?? current.status,
              notes: updateData.notes ?? current.notes ?? null,
              user_id: user.id,
              series_id: current.series_id,
              start_datetime: startForDay.toISOString(),
              end_datetime: endForDay.toISOString(),
            });
          }
          cursor = addDays(cursor, 1);
        }

        if (rows.length > 0) {
          const { error: insertError } = await supabase
            .from('appointments')
            .insert(rows);

          if (insertError) {
            return NextResponse.json(
              { error: insertError.message },
              { status: 500 },
            );
          }
        }

        return NextResponse.json({
          message: 'Serie regenerada con nuevos días de recurrencia.',
          applyTo: 'series',
        });
      }

      // --- Ajuste de fecha/hora preservando la diferencia ---
      const newStart = updateData.start_datetime
        ? new Date(updateData.start_datetime)
        : null;
      const currentStart = new Date(current.start_datetime);
      const timeDiff = newStart
        ? newStart.getTime() - currentStart.getTime()
        : 0;

      if (newStart && timeDiff !== 0) {
        const { data: seriesAppointments, error: fetchError } = await supabase
          .from('appointments')
          .select('*')
          .eq('series_id', current.series_id);

        if (fetchError) {
          return NextResponse.json(
            { error: fetchError.message },
            { status: 500 },
          );
        }

        if (!seriesAppointments || seriesAppointments.length === 0) {
          return NextResponse.json(
            { message: 'No se encontraron clases de la serie.' },
            { status: 404 },
          );
        }

        const updates = seriesAppointments.map((app: any) => {
          const appStart = new Date(app.start_datetime);
          const appEnd = new Date(app.end_datetime);
          const newAppStart = new Date(appStart.getTime() + timeDiff);
          const newAppEnd = new Date(appEnd.getTime() + timeDiff);

          return supabase
            .from('appointments')
            .update({
              ...updateData,
              start_datetime: newAppStart.toISOString(),
              end_datetime: newAppEnd.toISOString(),
            })
            .eq('id', app.id);
        });

        await Promise.all(updates);

        return NextResponse.json({
          message: 'Serie actualizada correctamente con ajuste de fechas.',
          applyTo: 'series',
        });
      }

      // --- Actualización masiva directa (sin cambiar fechas) ---
      const { start_datetime, end_datetime, ...dataWithoutDates } = updateData;

      const { error } = await supabase
        .from('appointments')
        .update(dataWithoutDates)
        .eq('series_id', current.series_id);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({
        message: 'Serie actualizada correctamente.',
        applyTo: 'series',
      });
    }

    if (applyTo === 'future') {
      const newStart = updateData.start_datetime
        ? new Date(updateData.start_datetime)
        : null;
      const currentStart = new Date(current.start_datetime);
      const timeDiff = newStart
        ? newStart.getTime() - currentStart.getTime()
        : 0;

      if (newStart && timeDiff !== 0) {
        const { data: futureAppointments, error: fetchError } = await supabase
          .from('appointments')
          .select('*')
          .eq('series_id', current.series_id)
          .gte('start_datetime', current.start_datetime);

        if (fetchError) {
          return NextResponse.json(
            { error: fetchError.message },
            { status: 500 },
          );
        }

        if (!futureAppointments || futureAppointments.length === 0) {
          return NextResponse.json(
            { message: 'No se encontraron clases futuras.' },
            { status: 404 },
          );
        }

        const updates = futureAppointments.map((app: any) => {
          const appStart = new Date(app.start_datetime);
          const appEnd = new Date(app.end_datetime);
          const newAppStart = new Date(appStart.getTime() + timeDiff);
          const newAppEnd = new Date(appEnd.getTime() + timeDiff);

          return supabase
            .from('appointments')
            .update({
              ...updateData,
              start_datetime: newAppStart.toISOString(),
              end_datetime: newAppEnd.toISOString(),
            })
            .eq('id', app.id);
        });

        await Promise.all(updates);

        return NextResponse.json({
          message: 'Clases futuras actualizadas con ajuste de fechas.',
          applyTo: 'future',
        });
      }

      const { error } = await supabase
        .from('appointments')
        .update(updateData)
        .eq('series_id', current.series_id)
        .gte('start_datetime', current.start_datetime);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      return NextResponse.json({
        message: 'Clases futuras de la serie actualizadas correctamente.',
        applyTo: 'future',
      });
    }

    const updatedAppointment = await updateAppointment(id, updateData);
    if (!updatedAppointment) {
      return NextResponse.json(
        { error: 'Cita no encontrada o no se pudo actualizar.' },
        { status: 404 },
      );
    }
    return NextResponse.json({
      message: 'Clase actualizada correctamente.',
      appointment: updatedAppointment,
    });
  } catch (error) {
    console.error('Unexpected error in PUT /api/appointments/[id]:', error);
    return NextResponse.json(
      {
        error: 'Internal Server Error',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;

  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json(
      { message: 'No autenticado.', details: 'Inicia sesión para continuar.' },
      { status: 401 },
    );
  }

  const { searchParams } = new URL(req.url);
  const applyTo = searchParams.get('applyTo');

  if (applyTo === 'series') {
    const current = await getAppointmentById(params.id);

    if (!current) {
      return NextResponse.json(
        { error: 'Cita no encontrada.' },
        { status: 404 },
      );
    }

    if (!current.series_id) {
      const success = await deleteAppointment(params.id);
      if (!success) {
        return NextResponse.json(
          { error: 'Error al eliminar la cita' },
          { status: 500 },
        );
      }
      return NextResponse.json({
        message: 'Cita eliminada (no era serie).',
      });
    }

    const { error } = await supabase
      .from('appointments')
      .delete()
      .eq('series_id', current.series_id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      message: 'Serie completa eliminada correctamente.',
    });
  }

  const success = await deleteAppointment(params.id);
  if (!success) {
    return NextResponse.json(
      { error: 'Error al eliminar la cita' },
      { status: 500 },
    );
  }
  return NextResponse.json({
    message: 'Cita eliminada correctamente.',
  });
}
