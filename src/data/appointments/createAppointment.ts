import { createClient } from "@/utils/supabase/server";
import type { Appointment } from "@/interfaces/appointments/Appointment";

type CreateAppointmentData = Omit<Appointment, "id" | "created_at"> & {
  appointment_source?: string;
};

export const createAppointment = async (
  data: CreateAppointmentData,
): Promise<Appointment> => {
  const supabase = await createClient();

  const tryInsert = async (payload: Record<string, unknown>) => {
    return supabase.from("appointments").insert([payload]).select("*").single();
  };

  const { data: newAppointment, error } = await tryInsert(data);

  if (error && /column .* does not exist/i.test(error.message)) {
    const maybePayload: Record<string, unknown> = { ...data };
    delete maybePayload.appointment_source;
    delete maybePayload.date;

    const retry = await tryInsert(maybePayload);
    if (retry.error) {
      throw new Error(`Supabase error: ${retry.error.message}`);
    }
    if (!retry.data) {
      throw new Error("Appointment data was not returned after creation.");
    }
    return retry.data as Appointment;
  }

  if (error) {
    console.error("Error creating appointment in DB:", error.message);
    throw new Error(`Supabase error: ${error.message}`);
  }

  if (!newAppointment) {
    throw new Error("Appointment data was not returned after creation.");
  }

  return newAppointment;
};
