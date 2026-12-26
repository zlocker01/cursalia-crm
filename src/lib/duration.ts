export function minutesToHours(minutes?: number | null): number | null {
  if (minutes === null || minutes === undefined) return null;
  const value = Number(minutes);
  if (!Number.isFinite(value)) return null;
  return Number((value / 60).toFixed(2));
}

export function hoursToMinutes(hours?: number | null): number | null {
  if (hours === null || hours === undefined) return null;
  const value = Number(hours);
  if (!Number.isFinite(value)) return null;
  return Math.round(value * 60);
}

export function formatDurationHours(minutes?: number | null): string {
  const hours = minutesToHours(minutes);
  if (hours === null || hours <= 0) return '';
  return `${hours} ${hours === 1 ? 'hora' : 'horas'}`;
}
