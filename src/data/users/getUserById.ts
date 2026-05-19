import { getSupabaseAdmin } from "@/utils/supabase/admin";

export const getUserById = async (user_id: string) => {
  try {
    const supabaseAdmin = await getSupabaseAdmin();
    const { data, error } = await supabaseAdmin
      .from("users")
      .select("*")
      .eq("id", user_id)
      .single();

    if (error) {
      console.error("Error fetching user:", error);
      return null;
    }

    return data;
  } catch (error) {
    console.error("Error en getUserById:", error);
    return null;
  }
};
