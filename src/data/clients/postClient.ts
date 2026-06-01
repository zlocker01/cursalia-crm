import { createClient } from "@/utils/supabase/server";
import { getUserId } from "@/data/getUserIdServer";
import type { Client } from "@/interfaces/client/Client";
import { getUserRole } from "@/data/getUserRole";

export const postClient = async (
  clientData: Omit<
    Client,
    "id" | "registration_date" | "user_id" | "client_source"
  >,
): Promise<boolean> => {
  const supabase = await createClient();
  const userId = await getUserId();
  const userRole = await getUserRole();

  const insertWithColumnFallback = async (initial: Record<string, unknown>) => {
    const workingPayload: Record<string, unknown> = { ...initial };
    let lastError: any = null;

    for (let attempt = 0; attempt < 6; attempt++) {
      const res = await supabase.from("clients").insert([workingPayload]);
      if (!res.error) return { error: null };

      lastError = res.error;
      const message = String(res.error?.message || "");
      const missingColumnMatch = message.match(/Could not find the '([^']+)' column/i);
      if (missingColumnMatch?.[1]) {
        delete workingPayload[missingColumnMatch[1]];
        continue;
      }
      return { error: res.error };
    }

    return { error: lastError };
  };

  const payload: Record<string, unknown> = {
    ...clientData,
    user_id: userId,
    registration_date: new Date().toISOString(),
    client_source: userRole || "employee",
    is_active: true,
    status: "active",
  };

  const { error } = await insertWithColumnFallback(payload);

  if (error) {
    console.error("🚀 ~ postClient error:", error.message);
    return false;
  }

  return true;
};
