import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseAdmin } from '@/utils/supabase/admin';

export const dynamic = 'force-dynamic';

/**
 * Reserva pública de una clase de la agenda.
 *
 * El navegador solo envía el id de la clase y los datos de contacto. El
 * horario, servicio, precio y la disponibilidad NO se confían: se vuelven a
 * consultar en el servidor antes de guardar. La reserva se realiza en una
 * función RPC atómica (`book_class_session`) que bloquea la fila de la clase
 * para evitar reservas duplicadas y conflictos entre solicitudes simultáneas.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);

    if (!body || typeof body !== 'object') {
      return NextResponse.json(
        { success: false, error: 'Solicitud inválida.' },
        { status: 400 },
      );
    }

    const { appointmentId, landingId, name, email, phone, notes } = body as {
      appointmentId?: string;
      landingId?: string;
      name?: string;
      email?: string;
      phone?: string;
      notes?: string;
    };

    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const trimmedEmail = typeof email === 'string' ? email.trim() : '';
    const trimmedPhone = typeof phone === 'string' ? phone.trim() : '';

    if (!appointmentId || typeof appointmentId !== 'string') {
      return NextResponse.json(
        { success: false, error: 'No se especificó la clase a reservar.' },
        { status: 400 },
      );
    }

    if (trimmedName.length < 2) {
      return NextResponse.json(
        { success: false, error: 'El nombre es obligatorio.' },
        { status: 400 },
      );
    }

    if (!trimmedEmail && !trimmedPhone) {
      return NextResponse.json(
        {
          success: false,
          error: 'Ingresa un email o un teléfono de contacto.',
        },
        { status: 400 },
      );
    }

    const supabase = await getSupabaseAdmin();

    // Re-consultar la clase (fuente de verdad) antes de reservar.
    const { data: appointment, error: appointmentError } = await supabase
      .from('appointments')
      .select('id, user_id, status, start_datetime, end_datetime, client_id, service_id')
      .eq('id', appointmentId)
      .maybeSingle();

    if (appointmentError || !appointment) {
      return NextResponse.json(
        { success: false, error: 'La clase seleccionada no existe.' },
        { status: 404 },
      );
    }

    // Verificar que la clase pertenece a la agenda de la landing indicada.
    if (landingId) {
      const { data: landing } = await supabase
        .from('landing_pages')
        .select('user_id')
        .eq('id', landingId)
        .maybeSingle();

      if (!landing?.user_id || landing.user_id !== appointment.user_id) {
        return NextResponse.json(
          { success: false, error: 'La clase no pertenece a esta agenda.' },
          { status: 403 },
        );
      }
    }

    if (appointment.status === 'Cancelada') {
      return NextResponse.json(
        { success: false, error: 'La clase ya no está disponible.' },
        { status: 409 },
      );
    }

    if (new Date(appointment.start_datetime).getTime() <= Date.now()) {
      return NextResponse.json(
        { success: false, error: 'La clase ya no está disponible.' },
        { status: 409 },
      );
    }

    if (appointment.client_id) {
      return NextResponse.json(
        {
          success: false,
          error: 'Ese horario ya fue reservado. Elige otro horario.',
        },
        { status: 409 },
      );
    }

    // Reserva atómica (valida de nuevo y bloquea la fila dentro de la RPC).
    const { data, error } = await supabase.rpc('book_class_session', {
      p_appointment_id: appointmentId,
      p_name: trimmedName,
      p_email: trimmedEmail || null,
      p_phone: trimmedPhone || null,
      p_notes: typeof notes === 'string' && notes.trim() ? notes.trim() : null,
    });

    if (error) {
      const code = (error as { code?: string }).code;

      if (code === 'P0003') {
        return NextResponse.json(
          {
            success: false,
            error: 'Ese horario acaba de ser reservado. Elige otro horario.',
          },
          { status: 409 },
        );
      }

      if (code === 'P0004') {
        return NextResponse.json(
          { success: false, error: 'La clase ya no está disponible.' },
          { status: 409 },
        );
      }

      if (code === 'P0002') {
        return NextResponse.json(
          { success: false, error: 'La clase seleccionada no existe.' },
          { status: 404 },
        );
      }

      if (code === '22023') {
        return NextResponse.json(
          { success: false, error: error.message },
          { status: 400 },
        );
      }

      console.error('Error en RPC book_class_session:', error);
      return NextResponse.json(
        { success: false, error: 'No se pudo completar la reserva.' },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('Error en POST /api/class-booking:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Error procesando la reserva.',
        details: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}
