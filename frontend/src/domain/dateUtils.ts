export function toISODate(input: Date | string): string {
  if (typeof input === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
      return input;
    }
    const parsed = new Date(input);
    if (Number.isNaN(parsed.getTime())) {
      throw new Error(`Invalid date string: ${input}`);
    }
    return parsed.toISOString().slice(0, 10);
  }
  return input.toISOString().slice(0, 10);
}

export function todayISODate(): string {
  return toISODate(new Date());
}

export function addDays(isoDateOrDatetime: string, days: number): string {
  const isoDate = toISODate(isoDateOrDatetime);
  const [year, month, day] = isoDate.split('-').map(Number);
  const d = new Date(Date.UTC(year!, month! - 1, day! + days));
  return d.toISOString().slice(0, 10);
}

export function addHoursISO(isoDatetime: string, hours: number): string {
  const parsed = new Date(isoDatetime);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid datetime string: ${isoDatetime}`);
  }
  return new Date(parsed.getTime() + hours * 3_600_000).toISOString();
}

export function diffDays(laterDateStr: string, earlierDateStr: string): number {
  const later = toISODate(laterDateStr);
  const earlier = toISODate(earlierDateStr);
  const [ly, lm, ld] = later.split('-').map(Number);
  const [ey, em, ed] = earlier.split('-').map(Number);
  const laterMs = Date.UTC(ly!, lm! - 1, ld!);
  const earlierMs = Date.UTC(ey!, em! - 1, ed!);
  return Math.floor((laterMs - earlierMs) / 86_400_000);
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function generateUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
