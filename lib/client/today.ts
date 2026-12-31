/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

// Pure helpers for building the Today list. No browser APIs, so they are
// directly unit-testable.

export type Medicine = {
  id: string;
  name: string;
  note: string | null;
  times: string[];
  start_date: string;
  end_date: string | null;
  is_active: boolean;
};

export type Dose = {
  id: string;
  medicine_id: string;
  scheduled_for: string;
  status: 'pending' | 'taken' | 'skipped' | 'missed';
  taken_at: string | null;
  name: string;
  note: string | null;
};

export type TodayItem = {
  key: string;
  medicineId: string;
  doseId: string | null; // null = server has not materialised this dose yet
  name: string;
  note: string | null;
  time: string; // 'HH:MM' local
  scheduledForIso: string;
  status: Dose['status'];
  takenAt: string | null;
  isDue: boolean;
  isYesterday: boolean; // carried over midnight, see CARRY_OVER_HOURS
};

// Midnight does not answer a dose. One from late yesterday stays on Today for
// this long, so a 23:30 tablet can still be confirmed at 00:10 or the next morning.
export const CARRY_OVER_HOURS = 12;

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

export function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function localHHMM(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// The device's own local day is the display truth. The server materialises
// doses in the profile's timezone; on the same phone the two agree.
// keepKey: an item just acted on, kept in the list while its Undo is showing.
// fetchedAt: when the server last answered. A slot already past by then, for which
// it holds no dose, was never a real one: the medicine was added (or the phone
// connected) later in the day. Showing it as due would invite a second dose.
export function buildToday(
  medicines: Medicine[],
  doses: Dose[],
  now: Date,
  keepKey: string | null = null,
  fetchedAt: string | null = null
): TodayItem[] {
  const today = localDateStr(now);
  const carriedOver: TodayItem[] = [];

  // Server dose rows for today, matched by medicine + local wall-clock slot.
  const doseBySlot = new Map<string, Dose>();
  for (const dose of doses) {
    const when = new Date(dose.scheduled_for);
    if (localDateStr(when) !== today) {
      const age = now.getTime() - when.getTime();
      if (age <= 0 || age > CARRY_OVER_HOURS * 3600_000) continue;
      const key = `dose-${dose.id}`;
      const unanswered = dose.status === 'pending' || dose.status === 'missed';
      const answeredToday = dose.taken_at !== null && localDateStr(new Date(dose.taken_at)) === today;
      if (!unanswered && !answeredToday && key !== keepKey) continue;
      carriedOver.push({
        key, // never the slot key: tonight's dose at the same time uses that
        medicineId: dose.medicine_id,
        doseId: dose.id,
        name: dose.name,
        note: dose.note,
        time: localHHMM(when),
        scheduledForIso: dose.scheduled_for,
        status: dose.status,
        takenAt: dose.taken_at,
        isDue: true,
        isYesterday: true,
      });
      continue;
    }
    doseBySlot.set(`${dose.medicine_id}|${localHHMM(when)}`, dose);
  }

  const items: TodayItem[] = [];
  const seen = new Set<string>();

  for (const med of medicines) {
    if (!med.is_active) continue;
    // dates may arrive as 'YYYY-MM-DD' or a full ISO timestamp — compare days only
    if (med.start_date && today < med.start_date.slice(0, 10)) continue;
    if (med.end_date && today > med.end_date.slice(0, 10)) continue;
    for (const time of med.times) {
      const [h, m] = time.split(':').map(Number);
      const scheduled = new Date(now);
      scheduled.setHours(h, m, 0, 0);
      const slot = `${med.id}|${time}`;
      const dose = doseBySlot.get(slot);
      seen.add(slot);
      if (!dose && fetchedAt && scheduled.getTime() < new Date(fetchedAt).getTime()) continue;
      items.push({
        key: slot,
        medicineId: med.id,
        doseId: dose?.id ?? null,
        name: med.name,
        note: med.note,
        time,
        scheduledForIso: dose?.scheduled_for ?? scheduled.toISOString(),
        status: dose?.status ?? 'pending',
        takenAt: dose?.taken_at ?? null,
        isDue: scheduled.getTime() <= now.getTime(),
        isYesterday: false,
      });
    }
  }

  // Dose rows for medicines/times no longer on the schedule (edited today) still show.
  for (const [slot, dose] of doseBySlot) {
    if (seen.has(slot)) continue;
    const when = new Date(dose.scheduled_for);
    items.push({
      key: `dose-${dose.id}`,
      medicineId: dose.medicine_id,
      doseId: dose.id,
      name: dose.name,
      note: dose.note,
      time: localHHMM(when),
      scheduledForIso: dose.scheduled_for,
      status: dose.status,
      takenAt: dose.taken_at,
      isDue: when.getTime() <= now.getTime(),
      isYesterday: false,
    });
  }

  const byTime = (a: TodayItem, b: TodayItem) =>
    a.time === b.time ? a.name.localeCompare(b.name) : a.time < b.time ? -1 : 1;
  return [...carriedOver.sort(byTime), ...items.sort(byTime)];
}

// Open items first (due, then upcoming), confirmed/closed items at the bottom.
export function splitToday(items: TodayItem[]) {
  const open = items.filter((i) => i.status === 'pending');
  return {
    due: open.filter((i) => i.isDue),
    upcoming: open.filter((i) => !i.isDue),
    closed: items.filter((i) => i.status !== 'pending'),
  };
}
