import { createClient } from "@/utils/supabase/client";

export const updateUser = async (
  id: string,
  userData: Record<string, unknown>,
) => {
  try {
    const supabase = createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      console.error("Error de autenticación:", authError?.message);
      return null;
    }

    if (user.id !== id) {
      console.error("No autorizado para actualizar este usuario");
      return null;
    }

    const updateData = Object.fromEntries(
      Object.entries(userData).filter(([, value]) => value !== undefined),
    );

    const { data, error } = await supabase
      .from("users")
      .update(updateData)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) {
      console.error("Error updating user:", error);
      return null;
    }

    return data;
  } catch (error) {
    console.error("Error en updateUser:", error);
    return null;
  }
};
