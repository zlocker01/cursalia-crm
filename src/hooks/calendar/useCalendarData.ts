import useSWR from "swr";
import type { Appointment } from "@/interfaces/appointments/Appointment";
import type { Client } from "@/interfaces/client/Client";
import type { Promotion } from "@/interfaces/promotions/Promotion";
import type { Service } from "@/interfaces/services/Service";

interface CalendarData {
  appointments: Appointment[];
  clients: Client[];
  services: Service[];
  promotions: Promotion[];
}

const fetchJson = async <T,>(url: string): Promise<T> => {
  const res = await fetch(url);
  const raw = await res.text().catch(() => "");

  let json: any = null;
  try {
    json = raw ? JSON.parse(raw) : null;
  } catch {
    json = null;
  }

  if (!res.ok) {
    const message =
      json?.message ||
      json?.details ||
      json?.error ||
      (raw || `Request failed: ${res.status}`);
    throw new Error(message);
  }

  return json as T;
};

const fetchCalendarData = async ([_, landingPageId]: [
  string,
  string,
]): Promise<CalendarData> => {
  try {
    const [
      appointmentsResponse,
      clientsResponse,
      servicesResponse,
      promotionsResponse,
    ] = await Promise.all([
      fetchJson<any>(`/api/appointments?private=1`),
      fetchJson<any>(`/api/clients`),
      fetchJson<any>(`/api/services?landingPageId=${landingPageId}`),
      fetchJson<any>(`/api/promotions?landingPageId=${landingPageId}`),
    ]);

    const appointments = Array.isArray(appointmentsResponse?.data)
      ? appointmentsResponse.data
      : [];

    const clients = Array.isArray(clientsResponse?.clients)
      ? clientsResponse.clients
      : [];

    const services = Array.isArray(servicesResponse?.services)
      ? servicesResponse.services
      : [];

    const promotions = Array.isArray(promotionsResponse?.promotions)
      ? promotionsResponse.promotions
      : [];

    return {
      appointments,
      clients,
      services,
      promotions,
    };
  } catch (error) {
    console.error("[useCalendarData] Error:", error);
    return {
      appointments: [],
      clients: [],
      services: [],
      promotions: [],
    };
  }
};

export const useCalendarData = (landingPageId: string) => {
  const { data, error, isLoading, mutate } = useSWR(
    ["calendar-data", landingPageId],
    fetchCalendarData,
  );

  return {
    appointments: data?.appointments || [],
    clients: data?.clients || [],
    services: data?.services || [],
    promotions: data?.promotions || [],
    isLoading,
    error: error?.message || null,
    mutate,
  };
};
