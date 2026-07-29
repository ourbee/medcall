/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildToday, splitToday, localDateStr, type Medicine, type Dose } from '../lib/client/today.ts';

const med = (over: Partial<Medicine> = {}): Medicine => ({
  id: 'm1',
  name: 'Ecosprin',
  note: 'after food',
  times: ['10:00'],
  start_date: '2020-01-01',
  end_date: null,
  is_active: true,
  ...over,
});

test('a dose scheduled at 00:15 local lands on the right local day', () => {
  const now = new Date();
  now.setHours(1, 0, 0, 0); // 01:00 local
  const items = buildToday([med({ times: ['00:15'] })], [], now);
  assert.equal(items.length, 1);
  assert.equal(items[0].time, '00:15');
  assert.equal(items[0].isDue, true);
  assert.equal(localDateStr(new Date(items[0].scheduledForIso)), localDateStr(now));
});

test('two medicines due at the same time stay independent', () => {
  const now = new Date();
  now.setHours(10, 5, 0, 0);
  const m1 = med();
  const m2 = med({ id: 'm2', name: 'Metformin' });
  const doses: Dose[] = [
    {
      id: 'd1',
      medicine_id: 'm1',
      scheduled_for: new Date(new Date(now).setHours(10, 0, 0, 0)).toISOString(),
      status: 'taken',
      taken_at: now.toISOString(),
      name: 'Ecosprin',
      note: null,
    },
  ];
  const items = buildToday([m1, m2], doses, now);
  assert.equal(items.length, 2);
  const first = items.find((i) => i.medicineId === 'm1')!;
  const second = items.find((i) => i.medicineId === 'm2')!;
  assert.equal(first.status, 'taken'); // confirming one...
  assert.equal(second.status, 'pending'); // ...never touches the other
  const { due, closed } = splitToday(items);
  assert.equal(due.length, 1);
  assert.equal(closed.length, 1);
});

test('server doses from a different day are ignored for today', () => {
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  const yesterday = new Date(now.getTime() - 86400_000);
  yesterday.setHours(10, 0, 0, 0);
  const doses: Dose[] = [
    {
      id: 'd-old',
      medicine_id: 'm1',
      scheduled_for: yesterday.toISOString(),
      status: 'missed',
      taken_at: null,
      name: 'Ecosprin',
      note: null,
    },
  ];
  const items = buildToday([med()], doses, now);
  assert.equal(items.length, 1);
  assert.equal(items[0].doseId, null); // today's slot has no server row yet
  assert.equal(items[0].status, 'pending');
});

test('start and end dates fence the schedule', () => {
  const now = new Date();
  const today = localDateStr(now);
  const active = buildToday([med({ start_date: today, end_date: today })], [], now);
  assert.equal(active.length, 1);
  const ended = buildToday([med({ end_date: '2020-01-02' })], [], now);
  assert.equal(ended.length, 0);
  const notStarted = buildToday([med({ start_date: '2099-01-01' })], [], now);
  assert.equal(notStarted.length, 0);
  const paused = buildToday([med({ is_active: false })], [], now);
  assert.equal(paused.length, 0);
});

test('dates arriving as full ISO timestamps still match today', () => {
  // Postgres date columns can serialise as '2026-07-18T00:00:00.000Z'
  const now = new Date();
  const today = localDateStr(now);
  const items = buildToday([med({ start_date: `${today}T00:00:00.000Z` })], [], now);
  assert.equal(items.length, 1);
});

test('a dose row for a time no longer on the schedule still shows', () => {
  const now = new Date();
  now.setHours(12, 0, 0, 0);
  const morning = new Date(now);
  morning.setHours(8, 0, 0, 0);
  const doses: Dose[] = [
    {
      id: 'd-edited',
      medicine_id: 'm1',
      scheduled_for: morning.toISOString(),
      status: 'taken',
      taken_at: morning.toISOString(),
      name: 'Ecosprin',
      note: null,
    },
  ];
  // medicine was edited today: 08:00 removed, 20:00 added
  const items = buildToday([med({ times: ['20:00'] })], doses, now);
  assert.equal(items.length, 2);
  assert.ok(items.some((i) => i.doseId === 'd-edited' && i.status === 'taken'));
  assert.ok(items.some((i) => i.time === '20:00' && i.status === 'pending'));
});
