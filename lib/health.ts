/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { HEARTBEAT_STALE_MINUTES } from './config.ts';

export type HealthRow = {
  waiting: boolean; // set up by family, but their phone is not connected yet
  last_tick_at: Date | null;
  phones: number;
  last_delivered_at: Date | null;
  last_due_at: Date | null; // latest dose that should have rung by now
};

export type ReminderStatus = 'waiting' | 'stopped' | 'off' | 'unconfirmed' | 'not-reaching' | 'ok';

// Are this person's reminders really getting through? Worst news first.
export function reminderHealth(h: HealthRow, now: Date): ReminderStatus {
  if (h.waiting) return 'waiting';
  if (!h.last_tick_at || now.getTime() - h.last_tick_at.getTime() > HEARTBEAT_STALE_MINUTES * 60_000) {
    return 'stopped'; // the scheduler is down: nobody is being reminded
  }
  if (h.phones === 0) return 'off';
  if (!h.last_delivered_at) return 'unconfirmed';
  if (h.last_due_at && h.last_delivered_at < h.last_due_at) return 'not-reaching';
  return 'ok';
}
