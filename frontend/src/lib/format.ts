/** Format helpers for trip times, distances, and the departure picker. */

export function formatDuration(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.round((totalSeconds % 3600) / 60);
  if (hours === 0) {
    return `${minutes} min`;
  }
  return `${hours} h ${minutes} min`;
}

export function formatDateTime(value: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
    timeZoneName: timeZone ? "short" : undefined,
  }).format(new Date(value));
}

export function formatMiles(value: number): string {
  return `${value.toFixed(1)} mi`;
}

function formatLocalDateTime(value: Date): string {
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(value.getHours())}:${pad(value.getMinutes())}`;
}

export function departureMinLocal(now = new Date()): string {
  return formatLocalDateTime(new Date(now.getTime() + 60 * 1000));
}

export function departureMaxLocal(now = new Date()): string {
  const limit = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
  return formatLocalDateTime(limit);
}

/** Tomorrow at 08:00 local, which stays inside the future-departure rule. */
export function sampleDepartureLocal(now = new Date()): string {
  const sample = new Date(now);
  sample.setDate(sample.getDate() + 1);
  sample.setHours(8, 0, 0, 0);
  return formatLocalDateTime(sample);
}
