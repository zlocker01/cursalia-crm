import { NextRequest, NextResponse } from 'next/server';
import { addMinutes } from 'date-fns';
import { getSupabaseAdmin } from '@/utils/supabase/admin';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const payload = await request.json();
    const {
      landingId,
      service, // service_id as string
      promotion, // promotion_id as string
      date, // yyyy-MM-dd
      time, // HH:mm
      name,
      email,
      phone,
      notes,
      tzOffsetMinutes,
    } = payload;

    const supabase = await getSupabaseAdmin();

    const insertWithColumnFallback = async <T>(
      table: string,
      initial: Record<string, any>,
    ): Promise<{ data: T | null; error: any }> => {
      const workingPayload: Record<string, any> = { ...initial };
      let lastError: any = null;

      for (let attempt = 0; attempt < 4; attempt++) {
        const res = await supabase
          .from(table as any)
          .insert(workingPayload)
          .select('*')
          .single();

        if (!res.error) return { data: res.data as T, error: null };

        lastError = res.error;
        const message = String(res.error?.message || '');
        const missingColumnMatch = message.match(
          /Could not find the '([^']+)' column/i,
        );

        if (missingColumnMatch?.[1]) {
          delete workingPayload[missingColumnMatch[1]];
          continue;
        }

        return { data: null, error: res.error };
      }

      return { data: null, error: lastError };
    };

    // 1. Validar datos mínimos
    if (!landingId || !date || !time || !name || !email || !phone) {
      return NextResponse.json(
        { success: false, error: 'Faltan campos obligatorios' },
        { status: 400 },
      );
    }

    if (!service && !promotion) {
      return NextResponse.json(
        { success: false, error: 'Debe seleccionar un servicio o promoción' },
        { status: 400 },
      );
    }

    const tzOffset =
      typeof tzOffsetMinutes === 'number' && Number.isFinite(tzOffsetMinutes)
        ? tzOffsetMinutes
        : 0;

    const [yearStr, monthStr, dayStr] = String(date).split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);
    if (!year || !month || !day) {
      return NextResponse.json(
        { success: false, error: 'La fecha no es válida' },
        { status: 400 },
      );
    }

    const [hours, minutes] = String(time).split(':').map(Number);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
      return NextResponse.json(
        { success: false, error: 'La hora no es válida' },
        { status: 400 },
      );
    }

    const { data: landing, error: landingError } = await supabase
      .from('landing_pages')
      .select('user_id')
      .eq('id', landingId)
      .maybeSingle();

    if (landingError || !landing?.user_id) {
      return NextResponse.json(
        { success: false, error: 'Landing page no encontrada' },
        { status: 404 },
      );
    }

    const ownerUserId = landing.user_id as string;

    // 2. Obtener duración y precio
    let durationMinutes = 30;
    let priceCharged = 0;
    let serviceId: number | null = null;
    let promotionId: number | null = null;

    if (service) {
      serviceId = parseInt(service);
      const { data: serviceData } = await supabase
        .from('services')
        .select('duration_minutes, price')
        .eq('id', serviceId)
        .single();

      if (serviceData) {
        durationMinutes = serviceData.duration_minutes || 30;
        priceCharged = serviceData.price || 0;
      }
    } else if (promotion) {
      promotionId = parseInt(promotion);
      const { data: promoData } = await supabase
        .from('promotions')
        .select('duration_minutes, discount_price')
        .eq('id', promotionId)
        .single();

      if (promoData) {
        durationMinutes = promoData.duration_minutes || 30;
        priceCharged = promoData.discount_price || 0;
      }
    }

    const startUtcMs =
      Date.UTC(year, month - 1, day, hours, minutes, 0, 0) + tzOffset * 60000;
    const endUtcMs = addMinutes(new Date(startUtcMs), durationMinutes).getTime();
    const startDateTime = new Date(startUtcMs);
    const endDateTime = new Date(endUtcMs);
    const appointmentDate = String(date);

    const daysMap = [
      'sunday',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
    ];
    const localMidnightUtcMs =
      Date.UTC(year, month - 1, day, 0, 0, 0, 0) + tzOffset * 60000;
    const localDayKey = daysMap[new Date(localMidnightUtcMs).getUTCDay()];

    const normalizeDayKey = (value: string) => {
      const v = (value || '').trim().toLowerCase();
      const map: Record<string, string> = {
        lunes: 'monday',
        martes: 'tuesday',
        miércoles: 'wednesday',
        miercoles: 'wednesday',
        jueves: 'thursday',
        viernes: 'friday',
        sábado: 'saturday',
        sabado: 'saturday',
        domingo: 'sunday',
      };
      return map[v] ?? v;
    };

    const { data: workingHours, error: whError } = await supabase
      .from('working_hours')
      .select('*')
      .eq('user_id', ownerUserId);

    if (whError) {
      return NextResponse.json(
        { success: false, error: 'No se pudieron obtener los horarios.' },
        { status: 500 },
      );
    }

    const hasWorkingHoursConfigured = (workingHours ?? []).length > 0;
    const daySchedule = hasWorkingHoursConfigured
      ? (workingHours ?? []).find(
          (s: any) => normalizeDayKey(s.day_of_week) === localDayKey,
        )
      : null;

    if (hasWorkingHoursConfigured) {
      if (!daySchedule || !daySchedule.is_working_day) {
        return NextResponse.json(
          { success: false, error: 'No hay horarios disponibles para ese día.' },
          { status: 400 },
        );
      }

      const parseTimeStr = (timeStr: string) => {
        const [h, m] = String(timeStr).split(':').map(Number);
        return { h: h || 0, m: m || 0 };
      };

      const toMinutes = (h: number, m: number) => h * 60 + m;

      const startLocalMinutes = toMinutes(hours, minutes);
      const endLocalMinutes = startLocalMinutes + durationMinutes;

      const startWH = parseTimeStr(daySchedule.start_time || '09:00');
      const endWH = parseTimeStr(daySchedule.end_time || '19:00');
      const openMinutes = toMinutes(startWH.h, startWH.m);
      const closeMinutes = toMinutes(endWH.h, endWH.m);

      if (startLocalMinutes < openMinutes || endLocalMinutes > closeMinutes) {
        return NextResponse.json(
          { success: false, error: 'La hora seleccionada está fuera del horario laboral.' },
          { status: 400 },
        );
      }

      if (daySchedule.break_start_time && daySchedule.break_end_time) {
        const bStart = parseTimeStr(daySchedule.break_start_time);
        const bEnd = parseTimeStr(daySchedule.break_end_time);
        const bStartMinutes = toMinutes(bStart.h, bStart.m);
        const bEndMinutes = toMinutes(bEnd.h, bEnd.m);
        const overlapsBreak =
          startLocalMinutes < bEndMinutes && endLocalMinutes > bStartMinutes;
        if (overlapsBreak) {
          return NextResponse.json(
            { success: false, error: 'La hora seleccionada cae dentro del descanso.' },
            { status: 400 },
          );
        }
      }
    }

    const { data: conflicts, error: conflictError } = await supabase
      .from('appointments')
      .select('id')
      .eq('user_id', ownerUserId)
      .eq('date', appointmentDate)
      .neq('status', 'Cancelada')
      .lt('start_datetime', endDateTime.toISOString())
      .gt('end_datetime', startDateTime.toISOString())
      .limit(1);

    if (conflictError) {
      return NextResponse.json(
        { success: false, error: 'No se pudo validar disponibilidad.' },
        { status: 500 },
      );
    }

    if (conflicts && conflicts.length > 0) {
      return NextResponse.json(
        { success: false, error: 'Ese horario ya fue reservado. Elige otro horario.' },
        { status: 409 },
      );
    }

    // 4. Gestionar Cliente (Buscar o Crear)
    let client: { id: string; name?: string; email?: string; phone?: string };

    const normalizeEmail = (value: unknown) => {
      const v = typeof value === 'string' ? value.trim().toLowerCase() : '';
      return v || null;
    };

    const normalizePhone = (value: unknown) => {
      if (typeof value !== 'string') return null;
      const trimmed = value.trim();
      if (!trimmed) return null;
      const hasPlus = trimmed.startsWith('+');
      const digits = trimmed.replace(/\D/g, '');
      if (!digits) return null;
      return hasPlus ? `+${digits}` : digits;
    };

    const normalizedEmail = normalizeEmail(email);
    const normalizedPhone = normalizePhone(phone);

    const findByEmail = async () => {
      if (!normalizedEmail) return null;
      const { data, error } = await supabase
        .from('clients')
        .select('id, name, email, phone')
        .ilike('email', normalizedEmail)
        .eq('user_id', ownerUserId)
        .maybeSingle();
      if (error) {
        throw new Error(`Error buscando cliente por email: ${error.message}`);
      }
      return data ?? null;
    };

    const findByPhone = async () => {
      if (!normalizedPhone) return null;
      const { data, error } = await supabase
        .from('clients')
        .select('id, name, email, phone')
        .eq('phone', normalizedPhone)
        .eq('user_id', ownerUserId)
        .maybeSingle();
      if (error) {
        throw new Error(`Error buscando cliente por teléfono: ${error.message}`);
      }
      return data ?? null;
    };

    const clientByEmail = await findByEmail();
    const clientByPhone = await findByPhone();

    if (clientByEmail && clientByPhone && clientByEmail.id !== clientByPhone.id) {
      return NextResponse.json(
        {
          success: false,
          error:
            'El email y el teléfono coinciden con pacientes diferentes. Por favor contacta al consultorio para validar tus datos.',
        },
        { status: 409 },
      );
    }

    const matchedClient = clientByEmail ?? clientByPhone;
    if (matchedClient) {
      client = matchedClient;

      const updates: Record<string, unknown> = {};
      if (!matchedClient.email && normalizedEmail) updates.email = normalizedEmail;
      if (!matchedClient.phone && normalizedPhone) updates.phone = normalizedPhone;
      if (
        (!matchedClient.name || matchedClient.name.trim() === '') &&
        typeof name === 'string' &&
        name.trim()
      ) {
        updates.name = name.trim();
      }

      if (Object.keys(updates).length > 0) {
        await supabase
          .from('clients')
          .update(updates)
          .eq('id', matchedClient.id)
          .eq('user_id', ownerUserId);
      }
    } else {
      const { data: newClient, error: createClientError } =
        await insertWithColumnFallback<{
          id: string;
          name?: string;
          email?: string;
          phone?: string;
        }>('clients', {
          name: typeof name === 'string' ? name.trim() : name,
          email: normalizedEmail,
          phone: normalizedPhone,
          user_id: ownerUserId,
          notes: notes ? `Nota de reserva: ${notes}` : undefined,
          client_source: 'web',
          is_active: true,
          status: 'active',
        });

      if (createClientError || !newClient?.id) {
        throw new Error(
          `Error creando cliente: ${createClientError?.message || 'unknown error'}`,
        );
      }

      client = newClient;
    }

    // 5. Crear Cita
    const { data: newAppointment, error: createAppointmentError } =
      await insertWithColumnFallback<any>('appointments', {
        client_id: client.id,
        service_id: serviceId,
        promotion_id: promotionId,
        user_id: ownerUserId,
        start_datetime: startDateTime.toISOString(),
        end_datetime: endDateTime.toISOString(),
        date: appointmentDate,
        status: 'Confirmada',
        notes: notes,
        price_charged: priceCharged,
        actual_duration_minutes: durationMinutes,
        appointment_source: 'web',
      });

    if (createAppointmentError) {
      throw new Error(`Error creando cita: ${createAppointmentError.message}`);
    }

    try {
      const { data: currentClient, error: countReadError } = await supabase
        .from('clients')
        .select('appoinments')
        .eq('id', client.id)
        .eq('user_id', ownerUserId)
        .maybeSingle();

      if (!countReadError) {
        const current = Number((currentClient as any)?.appoinments ?? 0);
        await supabase
          .from('clients')
          .update({ appoinments: current + 1 })
          .eq('id', client.id)
          .eq('user_id', ownerUserId);
      }
    } catch {}

    return NextResponse.json({
      success: true,
      data: {
        appointment: newAppointment,
        client,
      },
    });
  } catch (error: any) {
    console.error('Error en POST /api/booking:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Error procesando la reserva',
        details: error.message,
      },
      { status: 500 },
    );
  }
}
