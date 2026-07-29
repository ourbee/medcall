/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export type MedicineInput = {
  name: string;
  note: string | null;
  times: string[];
  startDate: string;
  endDate: string | null;
  isActive: boolean;
};

export function parseMedicine(body: unknown): MedicineInput | null {
  const b = body as Record<string, unknown>;
  const name = typeof b.name === 'string' ? b.name.trim().slice(0, 80) : '';
  if (!name) return null;
  const times = Array.isArray(b.times)
    ? [...new Set(b.times.filter((t): t is string => typeof t === 'string' && HHMM.test(t)))].sort()
    : [];
  if (times.length === 0 || times.length > 12) return null;
  const note =
    typeof b.note === 'string' && b.note.trim() ? b.note.trim().slice(0, 200) : null;
  const startDate =
    typeof b.startDate === 'string' && DATE.test(b.startDate)
      ? b.startDate
      : new Date().toISOString().slice(0, 10);
  const endDate =
    typeof b.endDate === 'string' && DATE.test(b.endDate) ? b.endDate : null;
  const isActive = b.isActive === undefined ? true : Boolean(b.isActive);
  return { name, note, times, startDate, endDate, isActive };
}

export function isValidTimezone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
