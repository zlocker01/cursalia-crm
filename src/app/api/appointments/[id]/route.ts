import { type NextRequest, NextResponse } from "next/server";
import { getAppointmentById } from "@/data/appointments/getAppointmentById";
import { deleteAppointment } from "@/data/appointments/deleteAppointment";
import { updateAppointment } from "@/data/appointments/updateAppointment";
import { createClient } from "@/utils/supabase/server";

export async function GET(_: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const appointment = await getAppointmentById(params.id);
  if (!appointment) {
    return NextResponse.json({ error: "Cita no encontrada." }, { status: 404 });
  }
  return NextResponse.json({ appointment });
}

export async function PUT(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const id = params.id;
  if (!id || id === "undefined") {
    return NextResponse.json(
      { message: "Falta el ID de la cita." },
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
      { message: "No autenticado.", details: "Inicia sesión para continuar." },
      { status: 401 },
    );
  }

  const body = await req.json().catch(() => ({}));
  const updatedAppointment = await updateAppointment(id, body);
  if (!updatedAppointment) {
    return NextResponse.json({ error: "Cita no encontrada o no se pudo actualizar." }, { status: 404 });
  }
  return NextResponse.json({
    message: "Cita actualizada correctamente.",
    appointment: updatedAppointment,
  });
}

export async function DELETE(_: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const error = await deleteAppointment(params.id);
  if (error) {
    return NextResponse.json({ error }, { status: 500 });
  }
  return NextResponse.json({
    message: "Cita eliminada correctamente.",
  });
}
