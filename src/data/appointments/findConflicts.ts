import { createClient } from "@/utils/supabase/server";

export interface ConflictOccurrence {
  start_datetime: string;
  end_datetime: string;
}

interface ExistingAppointment {
  id: string;
  start_datetime: string;
  end_datetime: string;
  status: string | null;
}

/**
 * Devuelve el subconjunto de `occurrences` que se solapa con citas existentes
 * del mismo usuario (excluyendo las canceladas y, opcionalmente, la propia).
 *
 * Se usa para validar conflictos de horario en el servidor antes de crear o
 * actualizar clases (únicas o recurrentes).
 */
export const findConflicts = async ({
  userId,
  occurrences,
  excludeId,
}: {
  userId: string;
  occurrences: ConflictOccurrence[];
  excludeId?: string;
}): Promise<ConflictOccurrence[]> => {
  if (occurrences.length === 0) return [];

  const starts = occurrences.map((o) => new Date(o.start_datetime).getTime());
  const ends = occurrences.map((o) => new Date(o.end_datetime).getTime());
  const rangeStart = new Date(Math.min(...starts)).toISOString();
  const rangeEnd = new Date(Math.max(...ends)).toISOString();

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("appointments")
    .select("id, start_datetime, end_datetime, status")
    .eq("user_id", userId)
    .neq("status", "Cancelada")
    .lt("start_datetime", rangeEnd)
    .gt("end_datetime", rangeStart);

  if (error) {
    throw new Error(error.message);
  }

  const existing = (data ?? []) as ExistingAppointment[];

  return occurrences.filter((occurrence) => {
    const start = new Date(occurrence.start_datetime).getTime();
    const end = new Date(occurrence.end_datetime).getTime();

    return existing.some((app) => {
      if (excludeId && app.id === excludeId) return false;
      const appStart = new Date(app.start_datetime).getTime();
      const appEnd = new Date(app.end_datetime).getTime();
      // Solapamiento de intervalos [start, end)
      return start < appEnd && end > appStart;
    });
  });
};
