import { NextRequest, NextResponse } from 'next/server';
import { createAppointment } from '@/data/appointments/createAppointment';
import { findConflicts } from '@/data/appointments/findConflicts';
import { createClient } from '@/utils/supabase/server';
import { getSupabaseAdmin } from '@/utils/supabase/admin';
import { addDays, addYears, getDay } from 'date-fns';

export const dynamic = 'force-dynamic';

const getErrorDetails = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  if (error && typeof error === 'object') {
    const maybeMessage =
      (error as any).message ?? (error as any).details ?? (error as any).error;
    if (typeof maybeMessage === 'string') return maybeMessage;
  }
  return 'Unknown error';
};

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const privateMode = url.searchParams.get('private') === '1';
    const landingPageId = url.searchParams.get('landingPageId');
    const date = url.searchParams.get('date');

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const supabaseAdmin = await getSupabaseAdmin();

    if (landingPageId) {
      const { data: landing, error: landingError } = await supabaseAdmin
        .from('landing_pages')
        .select('user_id')
        .eq('id', landingPageId)
        .maybeSingle();

      if (landingError || !landing?.user_id) {
        return NextResponse.json(
          { success: false, message: 'Landing page no encontrada.' },
          { status: 404 },
        );
      }

      let query = supabaseAdmin
        .from('appointments')
        .select(
          'id, start_datetime, end_datetime, status, actual_duration_minutes, service_id, promotion_id, created_at, client_id',
        )
        .eq('user_id', landing.user_id);

      if (date) {
        const dayStart = new Date(`${date}T00:00:00.000Z`);
        const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
        query = query
          .gte('start_datetime', dayStart.toISOString())
          .lt('start_datetime', dayEnd.toISOString());
      }

      const { data: appointments, error } = await query;
      if (error) {
        return NextResponse.json(
          {
            success: false,
            message: 'No se pudieron obtener las citas.',
            details: error.message,
          },
          { status: 500 },
        );
      }

      const publicAppointments = (appointments ?? []).map((app: any) => ({
        id: app.id,
        start_datetime: app.start_datetime,
        end_datetime: app.end_datetime,
        status: app.status,
        actual_duration_minutes: app.actual_duration_minutes,
        service_id: app.service_id,
        promotion_id: app.promotion_id,
        created_at: app.created_at,
        // La agenda pública solo expone si la clase está reservada,
        // nunca los datos del cliente asociado.
        is_booked: app.client_id != null,
      }));

      return NextResponse.json({
        success: true,
        data: publicAppointments,
      });
    }

    if (privateMode) {
      if (!user) {
        return NextResponse.json(
          {
            success: false,
            message: 'No autenticado.',
            details: 'Inicia sesión para ver el calendario completo.',
          },
          { status: 401 },
        );
      }

      let ownerUserId = user.id;

      if (landingPageId) {
        const { data: userData, error: userRoleError } = await supabaseAdmin
          .from('users')
          .select('role')
          .eq('id', user.id)
          .maybeSingle();

        const role = userData?.role;

        if (!userRoleError && role && role !== 'admin') {
          const { data: landing, error: landingError } = await supabaseAdmin
            .from('landing_pages')
            .select('user_id')
            .eq('id', landingPageId)
            .maybeSingle();

          if (!landingError && landing?.user_id) {
            ownerUserId = landing.user_id;
          }
        }
      }

      const { data: appointments, error } = await supabaseAdmin
        .from('appointments')
        .select('*')
        .eq('user_id', ownerUserId);

      if (error) {
        return NextResponse.json(
          {
            success: false,
            message: 'No se pudieron obtener las citas.',
            details: error.message,
          },
          { status: 500 },
        );
      }

      return NextResponse.json({
        success: true,
        ownerUserId,
        data: appointments ?? [],
      });
    }

    // Si el usuario está autenticado y es admin o empleado, devolver todos los datos
    if (user) {
      const { data: userData } = await supabase
        .from('users')
        .select('role')
        .eq('id', user.id)
        .single();

      if (userData?.role === 'admin' || userData?.role === 'employee') {
        const { data: appointments, error } = await supabaseAdmin
          .from('appointments')
          .select('*')
          .eq('user_id', user.id);

        if (error) {
          return NextResponse.json(
            {
              success: false,
              message: 'No se pudieron obtener las citas.',
              details: error.message,
            },
            { status: 500 },
          );
        }

        return NextResponse.json({
          success: true,
          data: appointments ?? [],
        });
      }
    }

    return NextResponse.json({
      success: true,
      data: [],
    });
  } catch (error) {
    console.error('Error fetching appointments:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to fetch appointments',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { success: false, message: 'Payload inválido.' },
        { status: 400 },
      );
    }

    const {
      client_id,
      service_id,
      promotion_id,
      start_datetime,
      end_datetime: providedEndDatetime,
      status,
      notes,
      price_charged: providedPriceCharged,
      is_recurring,
      recurring_days,
      recurring_end_date,
    } = body as any;

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        {
          success: false,
          message: 'No autenticado.',
          details: 'Inicia sesión para crear una clase.',
        },
        { status: 401 },
      );
    }

    const normalizedClientId =
      typeof client_id === 'string' && client_id ? client_id : null;

    if (!start_datetime || typeof start_datetime !== 'string') {
      return NextResponse.json(
        { success: false, message: 'La fecha y hora de inicio es requerida.' },
        { status: 400 },
      );
    }

    if (!service_id && !promotion_id) {
      return NextResponse.json(
        {
          success: false,
          message: 'Selecciona un servicio o una promoción.',
        },
        { status: 400 },
      );
    }

    // Extraer duración y precio desde service o promotion
    let duration_minutes: number | null = null;
    let price: number | null = null;

    if (promotion_id) {
      const { data: promoData, error: promoError } = await supabase
        .from('promotions')
        .select('duration_minutes, discount_price')
        .eq('id', promotion_id)
        .single();

      if (promoError) throw new Error(promoError.message);
      duration_minutes = promoData?.duration_minutes;
      price = promoData?.discount_price;
    } else if (service_id) {
      const { data: serviceData, error: serviceError } = await supabase
        .from('services')
        .select('duration_minutes, price')
        .eq('id', service_id)
        .single();

      if (serviceError) throw new Error(serviceError.message);
      duration_minutes = serviceData?.duration_minutes;
      price = serviceData?.price;
    }

    // Calcular end_datetime
    let end_datetime: string | null = null;

    if (typeof providedEndDatetime === 'string' && providedEndDatetime) {
      end_datetime = providedEndDatetime;
    } else if (duration_minutes !== null) {
      const start = new Date(start_datetime);
      if (Number.isNaN(start.getTime())) {
        return NextResponse.json(
          { success: false, message: 'La fecha de inicio no es válida.' },
          { status: 400 },
        );
      }
      const end = new Date(start.getTime() + duration_minutes * 60 * 1000);
      end_datetime = end.toISOString();
    }

    if (!end_datetime) {
      return NextResponse.json(
        {
          success: false,
          message:
            'No se pudo calcular la hora de fin. Selecciona un servicio/promoción con duración.',
        },
        { status: 400 },
      );
    }

    const startDate = new Date(start_datetime);
    if (Number.isNaN(startDate.getTime())) {
      return NextResponse.json(
        { success: false, message: 'La fecha de inicio no es válida.' },
        { status: 400 },
      );
    }

    const price_charged =
      typeof providedPriceCharged === 'number'
        ? providedPriceCharged
        : typeof price === 'number'
          ? price
          : 0;

    const allowedStatuses = ['Confirmada', 'Cancelada', 'Proceso'] as const;
    const normalizedStatus =
      typeof status === 'string' &&
      (allowedStatuses as readonly string[]).includes(status)
        ? (status as (typeof allowedStatuses)[number])
        : 'Confirmada';

    const normalizedServiceId =
      typeof service_id === 'number' ? service_id : undefined;
    const normalizedPromotionId =
      typeof promotion_id === 'number' ? promotion_id : undefined;

    // Rol/origen de la clase
    const { data: userData } = await supabase
      .from('users')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();
    const appointmentSource = userData?.role ?? 'web';

    const baseAppointmentData = {
      client_id: normalizedClientId,
      service_id: normalizedServiceId ?? null,
      promotion_id: normalizedPromotionId ?? null,
      user_id: user.id,
      status: normalizedStatus,
      notes: typeof notes === 'string' ? notes : null,
      actual_duration_minutes:
        typeof duration_minutes === 'number' ? duration_minutes : null,
      price_charged,
      appointment_source: appointmentSource,
    };

    // =============================================
    // CREACIÓN DE SERIE RECURRENTE
    // =============================================
    const shouldRecur =
      is_recurring === true &&
      Array.isArray(recurring_days) &&
      recurring_days.length > 0;

    if (shouldRecur) {
      const seriesId =
        globalThis.crypto?.randomUUID?.() ??
        Math.random().toString(36).slice(2) +
          Math.random().toString(36).slice(2);

      const startMs = startDate.getTime();
      const endMs = new Date(end_datetime).getTime();
      const durationMs = endMs - startMs;

      // Si no hay fecha límite, repetir por defecto durante 1 año
      const limitDate = recurring_end_date
        ? new Date(recurring_end_date)
        : addYears(new Date(), 1);
      limitDate.setHours(23, 59, 59, 999);

      const rows: Array<Record<string, unknown>> = [];
      let cursor = new Date(startDate);

      while (cursor <= limitDate) {
        if (recurring_days.includes(getDay(cursor))) {
          // Mantener la hora original seleccionada
          const startForDay = new Date(cursor);
          startForDay.setHours(
            startDate.getHours(),
            startDate.getMinutes(),
            0,
            0,
          );
          const endForDay = new Date(startForDay.getTime() + durationMs);

          rows.push({
            ...baseAppointmentData,
            series_id: seriesId,
            start_datetime: startForDay.toISOString(),
            end_datetime: endForDay.toISOString(),
          });
        }
        cursor = addDays(cursor, 1);
      }

      if (rows.length === 0) {
        return NextResponse.json(
          {
            success: false,
            message:
              'No se generó ninguna clase. Revisa los días de recurrencia respecto a la fecha de inicio.',
          },
          { status: 400 },
        );
      }

      // Validación de conflictos de horario (servidor)
      const conflicts = await findConflicts({
        userId: user.id,
        occurrences: rows as any,
      });
      if (conflicts.length > 0) {
        return NextResponse.json(
          {
            success: false,
            message:
              'Conflicto de horario: ya existe una clase en uno de los horarios seleccionados.',
            details: `${conflicts.length} ocurrencia(s) en conflicto.`,
            conflicts,
          },
          { status: 409 },
        );
      }

      const { data: createdAppointments, error: insertError } = await supabase
        .from('appointments')
        .insert(rows)
        .select();

      if (insertError) throw insertError;

      return NextResponse.json(
        {
          success: true,
          data: createdAppointments ?? [],
          count: createdAppointments?.length ?? 0,
        },
        { status: 201 },
      );
    }

    // =============================================
    // CREACIÓN DE CLASE ÚNICA
    // =============================================
    const conflicts = await findConflicts({
      userId: user.id,
      occurrences: [{ start_datetime, end_datetime }],
    });
    if (conflicts.length > 0) {
      return NextResponse.json(
        {
          success: false,
          message: 'Conflicto de horario: ya existe una clase en ese horario.',
          details: 'Conflicto de horario.',
        },
        { status: 409 },
      );
    }

    const appointmentData = {
      ...baseAppointmentData,
      user_id: user.id,
      start_datetime,
      end_datetime,
      series_id: null,
    };

    const appointment = await createAppointment(appointmentData as any);

    return NextResponse.json(
      {
        success: true,
        data: appointment,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error('Error creating appointment:', error);
    return NextResponse.json(
      {
        success: false,
        message: 'No se pudo guardar la clase.',
        details: getErrorDetails(error),
      },
      { status: 500 },
    );
  }
}
