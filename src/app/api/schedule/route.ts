import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/utils/supabase/server";
import { getSupabaseAdmin } from "@/utils/supabase/admin";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const landingPageId = url.searchParams.get("landingPageId");

  try {
    const supabaseAdmin = await getSupabaseAdmin();

    if (landingPageId) {
      const { data: landing, error: landingError } = await supabaseAdmin
        .from("landing_pages")
        .select("user_id")
        .eq("id", landingPageId)
        .maybeSingle();

      if (landingError || !landing?.user_id) {
        return NextResponse.json(
          { error: "Landing page no encontrada." },
          { status: 404 },
        );
      }

      const { data: schedules, error } = await supabaseAdmin
        .from("working_hours")
        .select("*")
        .eq("user_id", landing.user_id);

      if (error) {
        return NextResponse.json(
          { error: "No se pudieron obtener los horarios.", details: error.message },
          { status: 500 },
        );
      }

      return NextResponse.json({
        schedules: schedules ?? [],
        userId: landing.user_id,
      });
    }

    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "No autenticado." },
        { status: 401 },
      );
    }

    const { data: schedules, error } = await supabaseAdmin
      .from("working_hours")
      .select("*")
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json(
        { error: "No se pudieron obtener los horarios.", details: error.message },
        { status: 500 },
      );
    }

    return NextResponse.json({ schedules: schedules ?? [] });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Error interno del servidor.";
    return NextResponse.json(
      { error: "No se pudieron obtener los horarios.", details: message },
      { status: 500 },
    );
  }
}
