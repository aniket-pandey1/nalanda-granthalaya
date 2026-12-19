import type { StudySlot } from '../schemas/index.ts';

export const BROWSER_ALERTS_OPTIN_KEY = 'nalanda_browser_alerts_v1';

export interface CalendarEventInput {
  uid: string;
  title: string;
  description: string;
  location: string;
  startDate: Date;
  endDate: Date;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function formatIcsUtcDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    date.getUTCFullYear().toString() +
    pad(date.getUTCMonth() + 1) +
    pad(date.getUTCDate()) +
    'T' +
    pad(date.getUTCHours()) +
    pad(date.getUTCMinutes()) +
    pad(date.getUTCSeconds()) +
    'Z'
  );
}

export function parseStudySlotDates(
  bookingDate: string,
  slot: StudySlot
): { startDate: Date; endDate: Date } {
  const slotHours: Record<StudySlot, [number, number]> = {
    Morning: [8, 12],
    Afternoon: [12, 17],
    Evening: [17, 21],
  };
  const [sh, eh] = slotHours[slot] ?? [9, 12];
  const [yr, mo, dy] = bookingDate.split('-').map(Number);

  const startDate = new Date(yr || 2026, (mo || 1) - 1, dy || 1, sh, 0, 0);
  const endDate = new Date(yr || 2026, (mo || 1) - 1, dy || 1, eh, 0, 0);
  return { startDate, endDate };
}

export function buildIcsContent(input: CalendarEventInput): string {
  const nowStamp = formatIcsUtcDate(new Date());
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nalanda Granthalaya//Library Commons//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(input.uid)}@nalanda-granthalaya`,
    `DTSTAMP:${nowStamp}`,
    `DTSTART:${formatIcsUtcDate(input.startDate)}`,
    `DTEND:${formatIcsUtcDate(input.endDate)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `DESCRIPTION:${escapeIcsText(input.description)}`,
    `LOCATION:${escapeIcsText(input.location)}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.join('\r\n');
}

export function downloadIcsEvent(
  input: CalendarEventInput & { filename?: string }
): void {
  const content = buildIcsContent(input);
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return;

  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = input.filename ?? 'nalanda-event.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getBrowserAlertsOptIn(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return (
      window.localStorage.getItem(BROWSER_ALERTS_OPTIN_KEY) === 'enabled' &&
      'Notification' in window &&
      window.Notification.permission === 'granted'
    );
  } catch {
    return false;
  }
}

export async function enableBrowserAlerts(): Promise<'granted' | 'denied' | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  const permission = await window.Notification.requestPermission();
  if (permission === 'granted') {
    try {
      window.localStorage.setItem(BROWSER_ALERTS_OPTIN_KEY, 'enabled');
    } catch {
      // Ignore storage failures
    }
    return 'granted';
  }
  return 'denied';
}

export function disableBrowserAlerts(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(BROWSER_ALERTS_OPTIN_KEY);
  } catch {
    // Ignore storage failures
  }
}

export function notifyBrowserIfOptedIn(title: string, body: string): void {
  if (!getBrowserAlertsOptIn()) return;
  try {
    new window.Notification(title, {
      body,
      icon: './icon.svg',
      tag: title.slice(0, 32),
    });
  } catch {
    // Ignore notification restrictions in preview contexts
  }
}
