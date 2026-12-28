import { createClient } from "@/utils/supabase/server";
import type { Client } from "@/interfaces/client/Client";

// Columnas editables desde el formulario. El resto (id, user_id, is_active…)
// nunca viaja en el payload para no pisar campos por accidente.
const EDITABLE_COLUMNS = [
  "name",
  "email",
  "phone",
  "birthday",
  "notes",
  "avatar",
] as const;

// Postgres rechaza "" en columnas tipo date con
// "invalid input syntax for type date" (500 al editar). Si el campo viene
// vacío, lo mandamos como null.
const sanitize = (clientData: Partial<Client>): Partial<Client> => {
  const payload: Record<string, unknown> = {};

  for (const column of EDITABLE_COLUMNS) {
    const value = clientData[column];
    if (value === undefined) continue;
    payload[column] = value === "" ? null : value;
  }

  return payload as Partial<Client>;
};

export const updateClient = async (
  id: string,
  clientData: Partial<Client>,
): Promise<string | undefined> => {
  const supabase = await createClient();

  const { error } = await supabase
    .from("clients")
    .update(sanitize(clientData))
    .eq("id", id);

  if (error) {
    console.error("🚀 ~ updateClient error:", error.message);
    return error.message;
  }

  return;
};
