import { NextRequest, NextResponse } from "next/server";
import { postClient } from "@/data/clients/postClient";
import { createClient } from "@/utils/supabase/server";
import { getSupabaseAdmin } from "@/utils/supabase/admin";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ clients: [] });
    }

    const url = new URL(request.url);
    const landingPageId = url.searchParams.get("landingPageId");

    const supabaseAdmin = await getSupabaseAdmin();

    let ownerUserId = user.id;

    const { data: userData } = await supabaseAdmin
      .from("users")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const role = userData?.role;

    if (role && role !== "admin") {
      const landingQuery = landingPageId
        ? supabaseAdmin
            .from("landing_pages")
            .select("user_id")
            .eq("id", landingPageId)
            .maybeSingle()
        : supabaseAdmin.from("landing_pages").select("user_id").limit(1).maybeSingle();

      const { data: landing } = await landingQuery;
      if (landing?.user_id) {
        ownerUserId = landing.user_id;
      }
    }

    let clientsQuery = supabaseAdmin
      .from("clients")
      .select("*")
      .eq("user_id", ownerUserId);

    const activeRes = await clientsQuery.eq("status", "active");
    if (!activeRes.error) {
      return NextResponse.json({ clients: activeRes.data ?? [] });
    }

    // La columna "status" no existe: filtramos por is_active para que los
    // alumnos eliminados (is_active = false) no reaparezcan en la lista.
    const activeFallbackRes = await supabaseAdmin
      .from("clients")
      .select("*")
      .eq("user_id", ownerUserId)
      .eq("is_active", true);

    if (activeFallbackRes.error) {
      // Sin columna is_active tampoco: último recurso, todos los del dueño.
      const fallbackAll = await supabaseAdmin
        .from("clients")
        .select("*")
        .eq("user_id", ownerUserId);
      return NextResponse.json({ clients: fallbackAll.data ?? [] });
    }

    return NextResponse.json({ clients: activeFallbackRes.data ?? [] });
  } catch (e: any) {
    return NextResponse.json(
      { error: "No se pudieron obtener los clientes.", details: e?.message },
      { status: 500 },
    );
  }
}

export async function POST(req: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }

    const supabaseAdmin = await getSupabaseAdmin();

    let ownerUserId = user.id;

    const { data: userData } = await supabaseAdmin
      .from("users")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    const role = userData?.role;
    if (role && role !== "admin") {
      const { data: landing } = await supabaseAdmin
        .from("landing_pages")
        .select("user_id")
        .limit(1)
        .maybeSingle();
      if (landing?.user_id) ownerUserId = landing.user_id;
    }

    const body = await req.json();

    const normalizeEmail = (value: unknown) => {
      const v = typeof value === "string" ? value.trim().toLowerCase() : "";
      return v || null;
    };

    const normalizePhone = (value: unknown) => {
      if (typeof value !== "string") return null;
      const trimmed = value.trim();
      if (!trimmed) return null;
      const hasPlus = trimmed.startsWith("+");
      const digits = trimmed.replace(/\D/g, "");
      if (!digits) return null;
      return hasPlus ? `+${digits}` : digits;
    };

    const normalizedEmail = normalizeEmail(body?.email);
    const normalizedPhone = normalizePhone(body?.phone);

    if (normalizedEmail || normalizedPhone) {
      let query = supabaseAdmin
        .from("clients")
        .select("id, is_active")
        .eq("user_id", ownerUserId)
        .limit(1);

      if (normalizedEmail && normalizedPhone) {
        query = query.or(
          `email.ilike.${normalizedEmail},phone.eq.${normalizedPhone}`,
        );
      } else if (normalizedEmail) {
        query = query.ilike("email", normalizedEmail);
      } else if (normalizedPhone) {
        query = query.eq("phone", normalizedPhone);
      }

      const { data: existing } = await query.maybeSingle();
      if (existing?.id) {
        // Si el duplicado es un alumno eliminado (is_active = false), lo
        // reactivamos con los datos nuevos en vez de bloquear la creación:
        // un borrado no debería impedir volver a dar de alta a la misma persona.
        if (existing.is_active === false) {
          const { error: reactivateError } = await supabaseAdmin
            .from("clients")
            .update({
              is_active: true,
              name:
                typeof body?.name === "string" ? body.name.trim() : body?.name,
              email: normalizedEmail,
              phone: normalizedPhone,
              notes: body?.notes ?? null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id);

          if (!reactivateError) {
            return NextResponse.json({
              message: "Alumno reactivado correctamente.",
              clientId: existing.id,
            });
          }
          console.error(
            "🚀 ~ postClient reactivate error:",
            reactivateError.message,
          );
        }

        return NextResponse.json(
          {
            error: "Ya existe un alumno con ese email o teléfono.",
            clientId: existing.id,
          },
          { status: 409 },
        );
      }
    }

    const insertPayload: Record<string, any> = {
      name: typeof body?.name === "string" ? body.name.trim() : body?.name,
      email: normalizedEmail,
      phone: normalizedPhone,
      notes: body?.notes,
      user_id: ownerUserId,
      client_source: body?.client_source ?? "manual",
      status: "active",
      is_active: true,
    };

    const tryInsert = async (payload: Record<string, any>) => {
      return await supabaseAdmin
        .from("clients")
        .insert(payload)
        .select("id")
        .single();
    };

    let insertRes = await tryInsert(insertPayload);
    if (insertRes.error?.message) {
      const msg = insertRes.error.message;
      if (/could not find the 'is_active' column|column .*is_active.* does not exist/i.test(msg)) {
        const { is_active, ...rest } = insertPayload;
        insertRes = await tryInsert(rest);
      } else if (/could not find the 'status' column|column .*status.* does not exist/i.test(msg)) {
        const { status, ...rest } = insertPayload;
        insertRes = await tryInsert(rest);
      }
    }

    if (insertRes.error) {
      return NextResponse.json(
        { error: "No se pudo crear el cliente.", details: insertRes.error.message },
        { status: 500 },
      );
    }

    return NextResponse.json({
      message: "Cliente creado correctamente.",
      clientId: insertRes.data?.id,
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: "No se pudo crear el cliente.", details: e?.message },
      { status: 500 },
    );
  }
}
