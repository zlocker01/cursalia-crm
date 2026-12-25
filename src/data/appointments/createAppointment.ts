import { createClient } from "@/utils/supabase/server";
import type { Appointment } from "@/interfaces/appointments/Appointment";

type CreateAppointmentData = Omit<Appointment, "id" | "created_at">;

export const createAppointment = async (
  data: CreateAppointmentData,
): Promise<Appointment> => {
  const supabase = await createClient();

  const { data: newAppointment, error } = await supabase
    .from("appointments")
    .insert([data])
    .select("*")
    .single();

  if (error) {
    console.error("Error creating appointment in DB:", error.message);
    throw new Error(`Supabase error: ${error.message}`);
  }

  if (!newAppointment) {
    throw new Error("Appointment data was not returned after creation.");
  }

  return newAppointment as Appointment;
};
