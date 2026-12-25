export interface Appointment {
  id: string; // UUID
  client_id?: string; // UUID
  service_id?: number; // int8
  promotion_id?: number; // int8
  user_id: string; // UUID
  start_datetime: string;
  end_datetime: string;
  status: "Confirmada" | "Cancelada" | "Proceso";
  notes?: string;
  actual_duration_minutes?: number;
  price_charged: number;
  series_id?: string | null;
  appointment_source?: string | null;
  created_at: string;
  /**
   * Solo presente en la agenda pública: indica si la clase ya fue
   * reservada. No expone el cliente asociado.
   */
  is_booked?: boolean;
}
