export const dynamic = 'force-dynamic';

import Link from 'next/link';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Bot, Calendar, Users } from 'lucide-react';
import { SummaryCard } from '@/components/dashboard/summary-card';
import { MetricsOverviewChart } from '@/components/dashboard/metrics-overview-chart';
import { RevenueChart } from '@/components/dashboard/revenue-chart';
import { ServiceRevenueChart } from '@/components/dashboard/service-revenue-chart';
import { ClientsOverviewChart } from '@/components/dashboard/clients-overview-chart';
import { AppointmentsAnalysis } from '@/components/dashboard/appointments-analysis';
import { RecentAppointments } from '@/components/dashboard/recent-appointments';
import { TotalClassesChart } from '@/components/dashboard/total-classes-chart';
import { InfoDialog } from '@/components/navegation/InfoDialog';

import { getAppointments } from '@/data/appointments/getAppointments';
import { getClients } from '@/data/clients/getClients';
import { createClient } from '@/utils/supabase/server';

import type { Appointment } from '@/interfaces/appointments/Appointment';
import type { Client } from '@/interfaces/client/Client';
import type { Service } from '@/interfaces/services/Service';
import type {
  MetricData,
  RevenueData,
  ClientSegmentData,
  ServiceRevenueData,
  AppointmentByDayData,
  AppointmentByHourData,
  AppointmentByServiceData,
  AppointmentStatusData,
  HeatmapData,
  PopularServiceData,
} from '@/interfaces/dashboard';
import { formatDurationHours } from '@/lib/duration';

function monthLabel(d: Date) {
  return d.toLocaleString('es-ES', { month: 'short' }).replace('.', '');
}

function dayLabel(d: Date) {
  const days = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  return days[d.getDay()];
}

// Una clase cuenta como cita/ingreso real solo si fue reservada por un
// alumno (tiene client_id) y no está cancelada. Las filas de appointments
// sin client_id son solo horarios creados en el calendario.
function isBookedClass(a: Appointment): boolean {
  return Boolean(a.client_id) && a.status !== 'Cancelada';
}

function groupByMonth(appointments: Appointment[]): MetricData[] {
  const map = new Map<
    string,
    { citas: number; ingresos: number; clientes: Set<string> }
  >();
  appointments.forEach((a) => {
    const d = new Date(a.start_datetime);
    const key = monthLabel(d);
    const entry = map.get(key) || {
      citas: 0,
      ingresos: 0,
      clientes: new Set<string>(),
    };
    entry.citas += 1;
    entry.ingresos += a.price_charged || 0;
    if (a.client_id) entry.clientes.add(a.client_id);
    map.set(key, entry);
  });

  // Orden mensual aproximado: Ene..Dic según aparición; mejor orden fijo es complejo sin año, mantenemos según Intl order
  const order = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  return Array.from(map.entries())
    .sort(
      (a, b) =>
        order.indexOf(a[0].toLowerCase()) - order.indexOf(b[0].toLowerCase())
    )
    .map(([name, v]) => ({
      name,
      citas: v.citas,
      ingresos: v.ingresos,
      clientes: v.clientes.size,
    }));
}

function computeRevenueSeriesMonthly(
  appointments: Appointment[]
): RevenueData[] {
  const byMonth = new Map<string, number>();
  appointments.forEach((a) => {
    const d = new Date(a.start_datetime);
    const key = monthLabel(d);
    byMonth.set(key, (byMonth.get(key) || 0) + (a.price_charged || 0));
  });
  const order = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  return Array.from(byMonth.entries())
    .sort(
      (a, b) =>
        order.indexOf(a[0].toLowerCase()) - order.indexOf(b[0].toLowerCase())
    )
    .map(([name, ingresos]) => ({
      name,
      ingresos,
      gastos: 0,
      beneficio: ingresos,
    }));
}

function computeRevenueSeriesWeekly(
  appointments: Appointment[]
): RevenueData[] {
  // últimos 7 días por día de semana
  const now = new Date();
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(now.getDate() - 6);
  const byDay = new Map<string, number>();
  appointments.forEach((a) => {
    const d = new Date(a.start_datetime);
    if (d >= sevenDaysAgo && d <= now) {
      const key = dayLabel(d);
      byDay.set(key, (byDay.get(key) || 0) + (a.price_charged || 0));
    }
  });
  const order = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  return Array.from(byDay.entries())
    .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))
    .map(([name, ingresos]) => ({
      name,
      ingresos,
      gastos: 0,
      beneficio: ingresos,
    }));
}

const QUAL_PALETTE = [
  '#B89B68',
  '#C9A7A1',
  '#D8B8B2',
  '#E7D7D3',
  '#D6C2A1',
  '#8A3B3E',
  '#7A6C69',
  '#4E403D',
  '#A1998A',
  '#C6A961',
  '#B78E3D',
  '#DCC8C2',
];

function hashStringToInt(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function distinctColorForKey(key: string, idx: number): string {
  // 1) Determinista por nombre usando paleta amplia
  const h = hashStringToInt(key);
  const paletteColor = QUAL_PALETTE[h % QUAL_PALETTE.length];
  if (paletteColor) return paletteColor;
  // 2) Fallback: HSL con ángulo dorado y alternancia de luminosidad para mayor contraste
  const golden = 137.508;
  const hue = (idx * golden) % 360;
  const lightness = idx % 2 === 0 ? 45 : 60; // alterna 45%/60%
  const saturation = 70;
  return `hsl(${hue} ${saturation}% ${lightness}%)`;
}

function computeServiceRevenue(
  appointments: Appointment[],
  services: { id: number; title: string }[]
): ServiceRevenueData[] {
  const titleById = new Map<number, string>();
  services.forEach((s) => titleById.set(s.id, s.title));
  const byService = new Map<string, number>();
  appointments.forEach((a) => {
    if (!a.service_id) return;
    const name =
      titleById.get(Number(a.service_id)) || `Servicio ${a.service_id}`;
    byService.set(name, (byService.get(name) || 0) + (a.price_charged || 0));
  });
  return Array.from(byService.entries()).map(([name, value], idx) => ({
    name,
    value,
    color: distinctColorForKey(name, idx),
  }));
}

function computeClassesOverviewByPeriod(
  appointments: Appointment[],
  services: Service[]
) {
  const titleById = new Map<number, string>();
  services.forEach((s) => titleById.set(Number(s.id), s.title));

  const valid = appointments.filter((a) => a.status !== 'Cancelada');

  const monthlyMap = new Map<string, Record<string, number>>();
  const weeklyMap = new Map<string, Record<string, number>>();
  const yearlyMap = new Map<string, Record<string, number>>();

  const orderMonth = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const orderWeek = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

  const now = new Date();
  const sevenDaysAgo = new Date(now);
  sevenDaysAgo.setDate(now.getDate() - 6);

  valid.forEach((a) => {
    const d = new Date(a.start_datetime);
    const serviceName = (a.service_id ? titleById.get(Number(a.service_id)) : null) || 'Clase General';

    // Mes (ej: Ene)
    const mKey = monthLabel(d);
    let mObj = monthlyMap.get(mKey) || {};
    mObj[serviceName] = (mObj[serviceName] || 0) + 1;
    monthlyMap.set(mKey, mObj);

    // Año (ej: 2026)
    const yKey = String(d.getFullYear());
    let yObj = yearlyMap.get(yKey) || {};
    yObj[serviceName] = (yObj[serviceName] || 0) + 1;
    yearlyMap.set(yKey, yObj);

    // Semana (últimos 7 días por día de semana)
    if (d >= sevenDaysAgo && d <= now) {
      const wKey = dayLabel(d);
      let wObj = weeklyMap.get(wKey) || {};
      wObj[serviceName] = (wObj[serviceName] || 0) + 1;
      weeklyMap.set(wKey, wObj);
    }
  });

  // Obtener todas las categorías / nombres de servicios únicos para armar llaves de barras múltiples
  const allServicesSet = new Set<string>();
  valid.forEach((a) => {
    const sName = (a.service_id ? titleById.get(Number(a.service_id)) : null) || 'Clase General';
    allServicesSet.add(sName);
  });
  const serviceNames = Array.from(allServicesSet);

  // Formatear datos mensuales
  const monthlyData = Array.from(monthlyMap.entries())
    .sort((a, b) => orderMonth.indexOf(a[0].toLowerCase()) - orderMonth.indexOf(b[0].toLowerCase()))
    .map(([name, counts]) => {
      const item: any = { name };
      serviceNames.forEach((s) => {
        item[s] = counts[s] || 0;
      });
      return item;
    });

  // Formatear datos semanales
  const weeklyData = Array.from(weeklyMap.entries())
    .sort((a, b) => orderWeek.indexOf(a[0]) - orderWeek.indexOf(b[0]))
    .map(([name, counts]) => {
      const item: any = { name };
      serviceNames.forEach((s) => {
        item[s] = counts[s] || 0;
      });
      return item;
    });

  // Formatear datos anuales
  const yearlyData = Array.from(yearlyMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, counts]) => {
      const item: any = { name };
      serviceNames.forEach((s) => {
        item[s] = counts[s] || 0;
      });
      return item;
    });

  return {
    serviceNames,
    monthlyData,
    weeklyData,
    yearlyData,
  };
}

function computeClientsOverview(
  appointments: Appointment[],
  clients: Client[]
): ClientSegmentData[] {
  const now = new Date();
  const ninety = new Date(now);
  ninety.setDate(now.getDate() - 90);
  const oneEighty = new Date(now);
  oneEighty.setDate(now.getDate() - 180);
  const firstAppt = new Map<string, Date>();
  const recentCount = new Map<string, number>();
  appointments.forEach((a) => {
    if (!a.client_id) return;
    const d = new Date(a.start_datetime);
    const fa = firstAppt.get(a.client_id);
    if (!fa || d < fa) firstAppt.set(a.client_id, d);
    if (d >= oneEighty) {
      recentCount.set(a.client_id, (recentCount.get(a.client_id) || 0) + 1);
    }
  });

  let nuevos = 0,
    recurrentes = 0,
    inactivos = 0;
  clients.forEach((c) => {
    const fa = firstAppt.get(c.id);
    const rc = recentCount.get(c.id) || 0;
    if (fa && fa >= ninety) {
      nuevos += 1;
    } else if (rc > 0) {
      // tuvo actividad en últimos 180 días
      recurrentes += 1;
    } else {
      inactivos += 1;
    }
  });

  return [
    { name: 'Nuevos', value: nuevos, color: '#B89B68' },
    { name: 'Recurrentes', value: recurrentes, color: '#C9A7A1' },
    { name: 'Inactivos', value: inactivos, color: '#8A3B3E' },
  ];
}

function computeClientSummary(appointments: Appointment[], clients: Client[]) {
  const now = new Date();
  const startThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const startPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0);

  const booked = appointments.filter(isBookedClass);
  const inThisMonth = (d: Date) => d >= startThisMonth && d < startNextMonth;
  const inPrevMonth = (d: Date) => d >= startPrevMonth && d <= endPrevMonth;

  const newThisMonth = new Set<string>();
  const newPrevMonth = new Set<string>();
  const firstAppt = new Map<string, Date>();
  booked.forEach((a) => {
    if (!a.client_id) return;
    const d = new Date(a.start_datetime);
    const fa = firstAppt.get(a.client_id);
    if (!fa || d < fa) firstAppt.set(a.client_id, d);
  });
  firstAppt.forEach((d, clientId) => {
    if (inThisMonth(d)) newThisMonth.add(clientId);
    else if (inPrevMonth(d)) newPrevMonth.add(clientId);
  });

  const growthPercent =
    newPrevMonth.size === 0
      ? 100
      : Number(
          (
            ((newThisMonth.size - newPrevMonth.size) /
              Math.max(1, newPrevMonth.size)) *
            100
          ).toFixed(1)
        );

  // Retención: clientes con cita en mes actual que también tuvieron en el mes anterior
  const hadThisMonth = new Set<string>();
  const hadPrevMonth = new Set<string>();
  booked.forEach((a) => {
    if (!a.client_id) return;
    const d = new Date(a.start_datetime);
    if (inThisMonth(d)) hadThisMonth.add(a.client_id);
    else if (inPrevMonth(d)) hadPrevMonth.add(a.client_id);
  });
  const retained = Array.from(hadThisMonth).filter((id) =>
    hadPrevMonth.has(id)
  ).length;
  const retentionRate =
    hadThisMonth.size === 0
      ? 0
      : Number(((retained / hadThisMonth.size) * 100).toFixed(1));

  // Valor promedio cliente: ingreso de clases reservadas en el mes / clientes activos mes actual
  let ingresosMes = 0;
  booked.forEach((a) => {
    const d = new Date(a.start_datetime);
    if (inThisMonth(d)) ingresosMes += a.price_charged || 0;
  });
  const avgValue =
    hadThisMonth.size === 0 ? 0 : Math.round(ingresosMes / hadThisMonth.size);

  return {
    total: clients.length,
    growthPercent,
    retentionRate,
    retentionGrowth: 0,
    avgValue,
    avgValueGrowth: 0,
  };
}

function computeTotalClassesSummary(appointments: Appointment[], services: Service[]) {
  const now = new Date();
  const startThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0);

  // Consideramos todas las clases creadas en el calendario (excepto canceladas)
  const valid = appointments.filter((a) => a.status !== 'Cancelada');
  const startNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  const thisMonth = valid.filter((a) => {
    const d = new Date(a.start_datetime);
    return d >= startThisMonth && d < startNextMonth;
  }).length;
  const prevMonth = valid.filter((a) => {
    const d = new Date(a.start_datetime);
    return d >= startPrevMonth && d <= endPrevMonth;
  }).length;

  const growth =
    prevMonth === 0
      ? 100
      : Number((((thisMonth - prevMonth) / Math.max(1, prevMonth)) * 100).toFixed(1));

  return {
    total: valid.length,
    thisMonth,
    growth,
  };
}

function computeAppointmentSummary(appointments: Appointment[]) {
  const now = new Date();
  const startThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const startPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0);

  // Solo clases reservadas por un alumno (client_id) y no canceladas
  const validAppointments = appointments.filter(isBookedClass);
  const inThisMonth = (d: Date) => d >= startThisMonth && d < startNextMonth;
  const inPrevMonth = (d: Date) => d >= startPrevMonth && d <= endPrevMonth;

  const totalThisMonth = validAppointments.filter((a) =>
    inThisMonth(new Date(a.start_datetime))
  ).length;
  const totalPrevMonth = validAppointments.filter((a) =>
    inPrevMonth(new Date(a.start_datetime))
  ).length;
  const growthPercent =
    totalPrevMonth === 0
      ? 100
      : Number(
          (
            ((totalThisMonth - totalPrevMonth) / Math.max(1, totalPrevMonth)) *
            100
          ).toFixed(1)
        );

  const monthAppointments = validAppointments.filter((a) =>
    inThisMonth(new Date(a.start_datetime))
  );
  const attended = monthAppointments.filter(
    (a) => a.status === 'Confirmada'
  ).length;
  const attendanceRate =
    monthAppointments.length === 0
      ? 0
      : Number(((attended / monthAppointments.length) * 100).toFixed(1));

  const avgDuration = Math.round(
    monthAppointments.reduce(
      (sum, a) => sum + (a.actual_duration_minutes || 0),
      0
    ) / Math.max(1, monthAppointments.length)
  );

  return {
    total: totalThisMonth,
    growthPercent,
    attendanceRate,
    attendanceGrowth: 0,
    avgDuration,
    durationChange: 0,
  };
}

// ---- Datasets para AppointmentsAnalysis ----
function computeAppointmentsByDayData(
  appts: Appointment[]
): AppointmentByDayData[] {
  const labels = [
    'Lunes',
    'Martes',
    'Miércoles',
    'Jueves',
    'Viernes',
    'Sábado',
    'Domingo',
  ];
  const counts = new Map<string, number>(labels.map((l) => [l, 0] as const));
  appts.forEach((a) => {
    const d = new Date(a.start_datetime);
    const idx = (d.getDay() + 6) % 7; // 0=Dom -> 6
    const key = labels[idx];
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  return labels.map((day) => ({ day, citas: counts.get(day) || 0 }));
}

function computeAppointmentsByHourData(
  appts: Appointment[]
): AppointmentByHourData[] {
  const hours = Array.from({ length: 12 }, (_, i) => 8 + i); // 8..19
  const labels = hours.map((h) => `${h}-${h + 1}`);
  const counts = new Map<string, number>(labels.map((l) => [l, 0] as const));
  appts.forEach((a) => {
    const d = new Date(a.start_datetime);
    const h = d.getHours();
    if (h >= 8 && h < 20) {
      const key = `${h}-${h + 1}`;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  });
  return labels.map((hour) => ({ hour, citas: counts.get(hour) || 0 }));
}

function computeAppointmentsByServiceData(
  appts: Appointment[],
  services: Service[]
): AppointmentByServiceData[] {
  const byService = new Map<number, number>();
  appts.forEach((a) => {
    if (a.service_id) {
      const id = Number(a.service_id);
      byService.set(id, (byService.get(id) || 0) + 1);
    }
  });
  const colorPool = [
    '#B89B68',
    '#C9A7A1',
    '#D8B8B2',
    '#E7D7D3',
    '#D6C2A1',
    '#8A3B3E',
    '#7A6C69',
    '#4E403D',
  ];
  return Array.from(byService.entries()).map(([id, value], idx) => {
    const svc = services.find((s) => Number(s.id) === id);
    return {
      name: svc?.title || `Servicio ${id}`,
      value,
      color: colorPool[idx % colorPool.length],
    };
  });
}

function computeAppointmentStatusData(
  appts: Appointment[]
): AppointmentStatusData[] {
  const keys = ['Confirmada', 'Cancelada', 'Proceso'] as const;
  const colors: Record<(typeof keys)[number], string> = {
    Confirmada: '#B89B68',
    Cancelada: '#8A3B3E',
    Proceso: '#C9A7A1',
  };
  const counts: Record<(typeof keys)[number], number> = {
    Confirmada: 0,
    Cancelada: 0,
    Proceso: 0,
  };
  appts.forEach((a) => {
    counts[a.status] += 1;
  });
  return keys.map((k) => ({
    name:
      k === 'Proceso'
        ? 'En proceso'
        : k === 'Confirmada'
        ? 'Completadas'
        : 'Canceladas',
    value: counts[k],
    color: colors[k],
  }));
}

function computeHeatmapData(appts: Appointment[]): HeatmapData[] {
  const dayLabels = [
    'Lunes',
    'Martes',
    'Miércoles',
    'Jueves',
    'Viernes',
    'Sábado',
    'Domingo',
  ];
  const hourRanges = ['8-10', '10-12', '12-14', '14-16', '16-18', '18-20'];
  const map = new Map<string, number>();
  function bucket(h: number) {
    if (h < 10) return '8-10';
    if (h < 12) return '10-12';
    if (h < 14) return '12-14';
    if (h < 16) return '14-16';
    if (h < 18) return '16-18';
    return '18-20';
  }
  appts.forEach((a) => {
    const d = new Date(a.start_datetime);
    const idx = (d.getDay() + 6) % 7; // Lunes=0
    const day = dayLabels[idx];
    const y = bucket(d.getHours());
    const key = `${day}|${y}`;
    map.set(key, (map.get(key) || 0) + 1);
  });
  const data: HeatmapData[] = [];
  dayLabels.forEach((x) =>
    hourRanges.forEach((y) =>
      data.push({ x, y, value: map.get(`${x}|${y}`) || 0 })
    )
  );
  return data;
}

function computePopularServicesData(
  appts: Appointment[],
  services: Service[]
): PopularServiceData[] {
  const now = new Date();
  const startThisMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const startPrevMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const endPrevMonth = new Date(now.getFullYear(), now.getMonth(), 0);

  const bookedAppts = appts.filter(isBookedClass);

  // Filtrar citas por mes actual y mes anterior
  const thisMonthAppts = bookedAppts.filter((a) => {
    const d = new Date(a.start_datetime);
    return d >= startThisMonth && d < startNextMonth;
  });
  const prevMonthAppts = bookedAppts.filter((a) => {
    const d = new Date(a.start_datetime);
    return d >= startPrevMonth && d <= endPrevMonth;
  });

  // Contar citas por servicio para el mes actual
  const countsThisMonth = new Map<number, number>();
  const totalDuration = new Map<number, number>();
  thisMonthAppts.forEach((a) => {
    if (a.service_id) {
      const id = Number(a.service_id);
      countsThisMonth.set(id, (countsThisMonth.get(id) || 0) + 1);
      totalDuration.set(
        id,
        (totalDuration.get(id) || 0) + (a.actual_duration_minutes || 0)
      );
    }
  });

  // Contar citas por servicio para el mes anterior
  const countsPrevMonth = new Map<number, number>();
  prevMonthAppts.forEach((a) => {
    if (a.service_id) {
      const id = Number(a.service_id);
      countsPrevMonth.set(id, (countsPrevMonth.get(id) || 0) + 1);
    }
  });

  // Calcular crecimiento y crear objetos de datos
  const items: PopularServiceData[] = Array.from(countsThisMonth.entries()).map(
    ([id, count]) => {
      const svc = services.find((s) => Number(s.id) === id);
      const prevCount = countsPrevMonth.get(id) || 0;

      // Calcular porcentaje de crecimiento
      let growthPercent = 0;
      if (prevCount === 0) {
        growthPercent = 100; // Nuevo servicio (100% de crecimiento)
      } else {
        growthPercent = Number(
          (((count - prevCount) / prevCount) * 100).toFixed(1)
        );
      }

      // Formatear el crecimiento con signo
      const growthFormatted =
        growthPercent > 0 ? `+${growthPercent}%` : `${growthPercent}%`;

      const avg = Math.round((totalDuration.get(id) || 0) / Math.max(1, count));
      return {
        service: svc?.title || `Servicio ${id}`,
        appointments: count,
        growth: growthFormatted,
        avgDuration:
          formatDurationHours(avg || svc?.duration_minutes || 0) || '0 horas',
      };
    }
  );

  // Ordenar por número de citas y tomar los 5 más populares
  return items.sort((a, b) => b.appointments - a.appointments).slice(0, 5);
}

function computeCancellationTrendData(
  appts: Appointment[]
): { month: string; tasa: number }[] {
  // últimos 12 meses
  const now = new Date();
  const months: string[] = [];
  const data: { month: string; tasa: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const label = monthLabel(d).replace('.', '');
    months.push(label);
  }
  months.forEach((m, idx) => {
    const start = new Date(now.getFullYear(), now.getMonth() - (11 - idx), 1);
    const end = new Date(
      now.getFullYear(),
      now.getMonth() - (11 - idx) + 1,
      0,
      23,
      59,
      59,
      999
    );
    const slice = appts.filter((a) => {
      const d = new Date(a.start_datetime);
      return d >= start && d <= end;
    });
    const canceled = slice.filter((a) => a.status === 'Cancelada').length;
    const tasa =
      slice.length === 0
        ? 0
        : Number(((canceled / slice.length) * 100).toFixed(0));
    data.push({ month: m, tasa });
  });
  return data;
}

// ---- Helpers de filtrado por rango temporal ----
type TimeRange = 'week' | 'month' | 'quarter' | 'year';

function getRangeStart(range: TimeRange, ref = new Date()): Date {
  const d = new Date(ref);
  switch (range) {
    case 'week': {
      const start = new Date(d);
      start.setDate(d.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      return start;
    }
    case 'month': {
      return new Date(d.getFullYear(), d.getMonth(), 1);
    }
    case 'quarter': {
      const q = Math.floor(d.getMonth() / 3);
      const qm = q * 3; // 0,3,6,9
      return new Date(d.getFullYear(), qm, 1);
    }
    case 'year':
    default: {
      return new Date(d.getFullYear(), 0, 1);
    }
  }
}

function filterAppointmentsByRange(
  appts: Appointment[],
  range: TimeRange
): Appointment[] {
  const start = getRangeStart(range);
  const now = new Date();
  // Incluye clases pendientes dentro del periodo actual (no solo hasta hoy)
  let end: Date;
  switch (range) {
    case 'week': {
      end = new Date(now);
      end.setDate(now.getDate() + 6);
      end.setHours(23, 59, 59, 999);
      break;
    }
    case 'month': {
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
      break;
    }
    case 'quarter': {
      const q = Math.floor(now.getMonth() / 3);
      end = new Date(now.getFullYear(), q * 3 + 3, 0, 23, 59, 59, 999);
      break;
    }
    case 'year':
    default: {
      end = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
      break;
    }
  }
  return appts.filter((a) => {
    const d = new Date(a.start_datetime);
    return d >= start && d <= end;
  });
}

export default async function DashboardPage() {
  // Cargar datos reales
  const [appointments = [], clients = []] = await Promise.all([
    getAppointments(),
    getClients(),
  ]);

  const supabase = await createClient();
  const { data: services } = await supabase
    .from('services')
    .select('id, title');

  // Construir datasets
  const allAppointments = (appointments as Appointment[]) || [];
  // Métricas de citas/ingresos/alumnos: solo clases reservadas por alumnos
  const bookedAppointments = allAppointments.filter(isBookedClass);

  const metricsData: MetricData[] = groupByMonth(bookedAppointments);
  const monthlyRevenueData: RevenueData[] =
    computeRevenueSeriesMonthly(bookedAppointments);
  const weeklyRevenueData: RevenueData[] =
    computeRevenueSeriesWeekly(bookedAppointments);
  const hasRevenueData =
    monthlyRevenueData.length > 0 || weeklyRevenueData.length > 0;
  const serviceRevenueData: ServiceRevenueData[] = computeServiceRevenue(
    bookedAppointments,
    (services as any) || []
  );
  const classesOverviewData = computeClassesOverviewByPeriod(allAppointments, (services as Service[]) || []);
  const clientOverviewData: ClientSegmentData[] = computeClientsOverview(
    bookedAppointments,
    clients as Client[]
  );
  const totalClassesSummary = computeTotalClassesSummary(allAppointments, (services as Service[]) || []);
  const clientSummary = computeClientSummary(bookedAppointments, clients as Client[]);
  const appointmentSummary = computeAppointmentSummary(bookedAppointments);

  // Citas recientes con datos enriquecidos (solo clases reservadas por alumnos)
  const clientById = new Map<string, Client>();
  (clients as Client[]).forEach((c) => clientById.set(c.id, c));
  const serviceById = new Map<number, Service>();
  ((services as Service[]) || []).forEach((s) =>
    serviceById.set(Number(s.id), s as Service)
  );
  const recentAppointments = [...bookedAppointments]
    .sort(
      (a, b) =>
        new Date(b.start_datetime).getTime() -
        new Date(a.start_datetime).getTime()
    )
    .slice(0, 5)
    .map((a) => ({
      id: a.id,
      user_id: a.user_id,
      start_datetime: a.start_datetime,
      end_datetime: a.end_datetime,
      status: a.status,
      notes: a.notes,
      actual_duration_minutes: a.actual_duration_minutes,
      price_charged: a.price_charged,
      created_at: a.created_at,
      client: {
        id: a.client_id ?? '',
        name: (a.client_id ? clientById.get(a.client_id) : undefined)?.name ||
          'Cliente',
        avatar: (a.client_id ? clientById.get(a.client_id) : undefined)
          ?.avatar || '/app/avatar.webp',
      },
      service: {
        id: Number(a.service_id || 0),
        title:
          (a.service_id && serviceById.get(Number(a.service_id))?.title) ||
          'Servicio',
      },
    }));

  // Datasets para análisis detallado (solo clases reservadas por alumnos)
  const appointmentsByDayData = computeAppointmentsByDayData(bookedAppointments);
  const appointmentsByHourData = computeAppointmentsByHourData(bookedAppointments);
  const appointmentsByServiceData = computeAppointmentsByServiceData(
    bookedAppointments,
    (services as Service[]) || []
  );
  const appointmentStatusData = computeAppointmentStatusData(bookedAppointments);
  const heatmapData = computeHeatmapData(bookedAppointments);
  const popularServicesData = computePopularServicesData(
    bookedAppointments,
    (services as Service[]) || []
  );
  const cancellationTrendData = computeCancellationTrendData(bookedAppointments);

  // Datasets por rango temporal para análisis de citas
  const ranges: TimeRange[] = ['week', 'month', 'quarter', 'year'];
  const datasetsByRange = Object.fromEntries(
    ranges.map((r) => {
      const appts = filterAppointmentsByRange(bookedAppointments, r);
      const byDay: AppointmentByDayData[] = computeAppointmentsByDayData(appts);
      const byHour: AppointmentByHourData[] =
        computeAppointmentsByHourData(appts);
      const byService: AppointmentByServiceData[] =
        computeAppointmentsByServiceData(appts, (services as Service[]) || []);
      const statusData: AppointmentStatusData[] =
        computeAppointmentStatusData(appts);
      const heatmap: HeatmapData[] = computeHeatmapData(appts);
      const popular: PopularServiceData[] = computePopularServicesData(
        appts,
        (services as Service[]) || []
      );
      const summary = computeAppointmentSummary(appts);
      // Para la tendencia de cancelaciones, podemos mantener últimos 12 meses, independiente del rango
      const cancelTrend = computeCancellationTrendData(bookedAppointments);
      return [
        r,
        {
          appointmentsByDayData: byDay,
          appointmentsByHourData: byHour,
          appointmentsByServiceData: byService,
          appointmentStatusData: statusData,
          heatmapData: heatmap,
          popularServicesData: popular,
          appointmentSummary: summary,
          cancellationTrendData: cancelTrend,
        },
      ];
    })
  ) as Record<
    TimeRange,
    {
      appointmentsByDayData: AppointmentByDayData[];
      appointmentsByHourData: AppointmentByHourData[];
      appointmentsByServiceData: AppointmentByServiceData[];
      appointmentStatusData: AppointmentStatusData[];
      heatmapData: HeatmapData[];
      popularServicesData: PopularServiceData[];
      appointmentSummary: ReturnType<typeof computeAppointmentSummary>;
      cancellationTrendData: ReturnType<typeof computeCancellationTrendData>;
    }
  >;

  return (
    <div className="flex flex-col gap-6 h-full">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl md:text-3xl font-bold tracking-tight">
          Dashboard
        </h1>
        <p className="text-muted-foreground">
          Vista general de métricas y análisis del negocio.
        </p>
      </div>

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Resumen rápido</h2>
        <InfoDialog description="Aquí ves un resumen rápido: cuántos alumnos tienes, cuántos vuelven y cuánto valor genera cada uno en promedio.">
          Resumen rápido
        </InfoDialog>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          title="Total Clases Creadas"
          value={totalClassesSummary.total}
          changePercent={totalClassesSummary.growth}
          icon={<Calendar className="h-4 w-4 text-muted-foreground" />}
        />
        <SummaryCard
          title="Alumnos Totales"
          value={clientSummary.total}
          changePercent={clientSummary.growthPercent}
          icon={<Users className="h-4 w-4 text-muted-foreground" />}
        />
        <SummaryCard
          title="Tasa de Retención"
          value={`${clientSummary.retentionRate}%`}
          changePercent={clientSummary.retentionGrowth}
        />
        <SummaryCard
          title="Valor Promedio Alumno"
          value={`$${clientSummary.avgValue}`}
          changePercent={clientSummary.avgValueGrowth}
        />
        <SummaryCard
          title="Clases Activas"
          value={appointmentSummary.total}
          changePercent={appointmentSummary.growthPercent}
          icon={<Calendar className="h-4 w-4 text-muted-foreground" />}
        />
      </div>

      <Card className="border-primary/20 bg-primary/5">
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-xl">
                <Bot className="h-5 w-5 text-primary" />
                Asistente de WhatsApp
              </CardTitle>
              <CardDescription>
                Configura el flujo de bienvenida, el QR y las respuestas del asistente
                integrado al CRM.
              </CardDescription>
            </div>
            <Link
              href="/session/admin/chatbot"
              className="inline-flex items-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90"
            >
              Abrir asistente
            </Link>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-lg font-semibold">Métricas Generales</h3>
            <InfoDialog description="Aquí ves, mes a mes, cuántas clases, ingresos y alumnos has tenido, para comparar meses fuertes y meses más tranquilos.">
              Métricas generales
            </InfoDialog>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            Resumen de clases, alumnos e ingresos
          </p>
          <MetricsOverviewChart data={metricsData} />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-lg font-semibold">Clases Creadas</h3>
            <InfoDialog description="Visualiza el total de clases creadas y agendadas divididas por secciones y servicios según el periodo (semana, mes o año).">
              Clases creadas
            </InfoDialog>
          </div>
          <p className="text-sm text-muted-foreground mb-4">
            Desglose de clases por categoría y periodo
          </p>
          <TotalClassesChart data={classesOverviewData} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle>Ingresos por Servicio</CardTitle>
                <CardDescription>
                  Distribución de ingresos por tipo de servicio
                </CardDescription>
              </div>
              <InfoDialog description="Te muestra qué tratamientos dejan más dinero para que sepas qué servicios promocionar y si los que más trabajas son los más rentables.">
                Ingresos por servicio
              </InfoDialog>
            </div>
          </CardHeader>
          <CardContent>
            <ServiceRevenueChart data={serviceRevenueData} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle>Resumen de Alumnos</CardTitle>
                <CardDescription>
                  Distribución de alumnos por categoría
                </CardDescription>
              </div>
              <InfoDialog description="Divide a tus alumnos en nuevos, recurrentes e inactivos para que veas quién sigue viniendo y quién hace tiempo que no agenda.">
                Resumen de alumnos
              </InfoDialog>
            </div>
          </CardHeader>
          <CardContent>
            <ClientsOverviewChart data={clientOverviewData} isLoading={false} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-start justify-between gap-2">
            <div>
              <CardTitle>Clases Recientes</CardTitle>
              <CardDescription>Últimas clases registradas</CardDescription>
            </div>
            <InfoDialog description="Muestra las últimas clases registradas para que veas rápido qué viene en tu agenda y si hubo cambios como cancelaciones o confirmaciones.">
              Clases recientes
            </InfoDialog>
          </div>
        </CardHeader>
        <CardContent>
          <RecentAppointments appointments={recentAppointments as any} />
        </CardContent>
      </Card>

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Análisis detallado de clases</h2>
        <InfoDialog description="Aquí tienes gráficas más completas sobre tus clases: días y horarios con más demanda, servicios más reservados y filtros de tiempo para ver distintos periodos.">
          Análisis de clases
        </InfoDialog>
      </div>
      <AppointmentsAnalysis
        appointmentsByDayData={appointmentsByDayData}
        appointmentsByHourData={appointmentsByHourData}
        appointmentsByServiceData={appointmentsByServiceData}
        appointmentStatusData={appointmentStatusData}
        heatmapData={heatmapData}
        popularServicesData={popularServicesData}
        appointmentSummary={appointmentSummary}
        cancellationTrendData={cancellationTrendData}
        datasetsByRange={datasetsByRange}
      />
    </div>
  );
}
