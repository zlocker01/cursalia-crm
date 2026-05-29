import { NextRequest, NextResponse } from 'next/server';
import { getClientById } from '@/data/clients/getClientById';
import { updateClient } from '@/data/clients/updateClient';
import { createClient } from '@/utils/supabase/server';
import { getSupabaseAdmin } from '@/utils/supabase/admin';

export async function GET(
  _: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const client = await getClientById(params.id);
  if (!client) {
    return NextResponse.json(
      { error: 'Cliente no encontrado.' },
      { status: 404 },
    );
  }
  return NextResponse.json({ client });
}

export async function PUT(
  req: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const body = await req.json();
  const error = await updateClient(params.id, body);
  if (error) {
    return NextResponse.json({ error }, { status: 500 });
  }
  return NextResponse.json({ message: 'Cliente actualizado correctamente.' });
}

export async function DELETE(
  _: NextRequest,
  props: { params: Promise<{ id: string }> },
) {
  const params = await props.params;
  const clientId = params.id;

  if (!clientId || clientId === 'undefined') {
    return NextResponse.json(
      { message: 'Falta el ID del paciente.' },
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
    const supabaseAdmin = await getSupabaseAdmin();

    const { error: softError } = await supabaseAdmin
      .from('clients')
      .update({ is_active: false })
      .eq('id', clientId);

    if (softError) {
      return NextResponse.json(
        {
          message: 'No se pudo eliminar el paciente.',
          details: softError.message,
        },
        { status: 500 },
      );
    }

    return NextResponse.json({
      message: 'Paciente eliminado correctamente.',
    });
  } catch (e) {
    const message =
      e instanceof Error ? e.message : 'Error interno del servidor.';
    return NextResponse.json(
      { message: 'No se pudo eliminar el paciente.', details: message },
      { status: 500 },
    );
  }
}
