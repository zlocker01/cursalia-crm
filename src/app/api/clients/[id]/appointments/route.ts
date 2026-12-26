import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';

export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const { id: clientId } = await props.params;

  if (!clientId) {
    return NextResponse.json(
      { success: false, message: 'Falta el ID del cliente.' },
      { status: 400 }
    );
  }

  const supabase = await createClient();

  const { data: appointments, error } = await supabase
    .from('appointments')
    .select('*, services(id, title)')
    .eq('client_id', clientId)
    .order('start_datetime', { ascending: false });

  if (error) {
    return NextResponse.json(
      { success: false, message: 'Error al obtener citas.', error: error.message },
      { status: 500 }
    );
  }

  const mappedAppointments = (appointments || []).map((appointment: any) => ({
    ...appointment,
    service:
      appointment.services?.title ||
      (appointment.service_id ? `Servicio ${appointment.service_id}` : 'Clase'),
  }));

  return NextResponse.json({ success: true, appointments: mappedAppointments });
}