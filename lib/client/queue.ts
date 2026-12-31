/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

// Pure helpers for taps that have not reached the server yet. No browser APIs,
// so they are directly unit-testable.

import type { Dose, Medicine } from './today';

export type QueueItem = {
  action: 'taken' | 'undo' | 'skip' | 'snooze';
  doseId?: string;
  medicineId?: string;
  scheduledFor?: string;
  at: string;
};

// A Taken tap made on a notification, parked by the service worker.
export type ParkedTap = { doseId: string; at: string };

const same = (a: QueueItem, b: QueueItem) =>
  a.action === b.action &&
  a.at === b.at &&
  a.doseId === b.doseId &&
  a.medicineId === b.medicineId &&
  a.scheduledFor === b.scheduledFor;

// Oldest first, so a tap followed by an Undo is replayed in that order.
export function mergeTaps(queue: QueueItem[], taps: ParkedTap[]): QueueItem[] {
  const added = taps
    .map((t): QueueItem => ({ action: 'taken', doseId: t.doseId, at: t.at }))
    .filter((t) => !queue.some((q) => same(q, t)));
  if (added.length === 0) return queue;
  return [...queue, ...added].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}

export function removeItem(queue: QueueItem[], item: QueueItem): QueueItem[] {
  const i = queue.findIndex((q) => same(q, item));
  return i < 0 ? queue : [...queue.slice(0, i), ...queue.slice(i + 1)];
}

// Only a definite "no" from the server lets a tap be dropped.
export function shouldRetry(status: number): boolean {
  return status >= 500 || status === 408 || status === 429;
}

// The final word on each dose while offline: Taken, or something that cancels it.
export function lastActions(queue: QueueItem[]): Map<string, QueueItem> {
  const last = new Map<string, QueueItem>();
  for (const item of queue) if (item.doseId && item.action !== 'snooze') last.set(item.doseId, item);
  return last;
}

// Lays unsent taps over a server snapshot, so a dose the person has already
// taken never reappears as due just because the internet is down.
export function applyQueue<S extends { doses: Dose[]; medicines: Medicine[] }>(
  state: S,
  queue: QueueItem[]
): S {
  const statusFor = { taken: 'taken', skip: 'skipped', undo: 'pending' } as const;
  let doses = state.doses;
  for (const item of queue) {
    if (item.action === 'snooze') continue;
    const status = statusFor[item.action];
    const taken_at = item.action === 'taken' ? item.at : null;
    let found = false;
    doses = doses.map((d) => {
      const match = item.doseId
        ? d.id === item.doseId
        : d.medicine_id === item.medicineId &&
          new Date(d.scheduled_for).getTime() === new Date(item.scheduledFor ?? '').getTime();
      if (!match) return d;
      found = true;
      return { ...d, status, taken_at };
    });
    if (!found && item.medicineId && item.scheduledFor) {
      const med = state.medicines.find((m) => m.id === item.medicineId);
      doses = [
        ...doses,
        {
          id: `local-${item.medicineId}-${item.scheduledFor}`,
          medicine_id: item.medicineId,
          scheduled_for: item.scheduledFor,
          status,
          taken_at,
          name: med?.name ?? '',
          note: med?.note ?? null,
        },
      ];
    }
  }
  return doses === state.doses ? state : { ...state, doses };
}
