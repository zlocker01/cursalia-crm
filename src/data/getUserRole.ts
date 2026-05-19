import { getSupabaseAdmin } from "@/utils/supabase/admin";
import { getUserId } from "./getUserIdServer";

export const getUserRole = async (): Promise<string | null> => {
  const userId = await getUserId();

  if (!userId) {
    console.error("No user ID found");
    return null;
  }

  const supabaseAdmin = await getSupabaseAdmin();

  const { data, error } = await supabaseAdmin
    .from("users")
    .select("role")
    .eq("id", userId)
    .single();

  if (error || !data) {
    console.error("Error fetching user role:", error?.message);
    return null;
  }

  return data.role;
};
