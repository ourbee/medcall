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

const at = (base: Date, dayOffset: number, h: number, m: number) => {
  const d = new Date(base);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(h, m, 0, 0);
  return d;
};
const lateDose = (now: Date, over: Partial<Dose> = {}): Dose => ({
  id: 'd-late',
  medicine_id: 'm1',
  scheduled_for: at(now, -1, 23, 30).toISOString(),
  status: 'pending',
  taken_at: null,
  name: 'Ecosprin',
  note: null,
  ...over,
});

test('an unanswered 23:30 dose is still due after midnight', () => {
  const now = at(new Date(), 0, 0, 10);
  const items = buildToday([med({ times: ['23:30'] })], [lateDose(now)], now);
  const { due, upcoming } = splitToday(items);
  assert.deepEqual(due.map((i) => [i.doseId, i.isYesterday]), [['d-late', true]]);
  assert.deepEqual(upcoming.map((i) => [i.time, i.isYesterday]), [['23:30', false]]); // tonight's own dose
  assert.equal(new Set(items.map((i) => i.key)).size, 2);
});

test('last night\'s missed dose shows in the morning, then drops off', () => {
  const now = at(new Date(), 0, 8, 0);
  const doses = [lateDose(now, { status: 'missed' })];
  const { closed } = splitToday(buildToday([med({ times: ['23:30'] })], doses, now));
  assert.deepEqual(closed.map((i) => i.doseId), ['d-late']);
  const later = at(new Date(), 0, 12, 0);
  assert.equal(buildToday([med({ times: ['23:30'] })], doses, later).length, 1);
});

test('a dose answered before midnight does not come back; one answered after does', () => {
  const now = at(new Date(), 0, 0, 10);
  const m = [med({ times: ['23:30'] })];
  const before = lateDose(now, { status: 'taken', taken_at: at(now, -1, 23, 35).toISOString() });
  assert.equal(buildToday(m, [before], now).length, 1);
  const after = lateDose(now, { status: 'taken', taken_at: at(now, 0, 0, 5).toISOString() });
  assert.equal(buildToday(m, [after], now).length, 2);
});

test('a carried-over dose that was just skipped stays while Undo is showing', () => {
  const now = at(new Date(), 0, 0, 10);
  const m = [med({ times: ['23:30'] })];
  const doses = [lateDose(now, { status: 'skipped' })];
  assert.equal(buildToday(m, doses, now).length, 1);
  assert.equal(buildToday(m, doses, now, 'dose-d-late').length, 2);
});

test('a slot that passed before the medicine existed is not shown as due', () => {
  const now = new Date();
  now.setHours(15, 0, 0, 0);
  const list = (fetched: Date | null) =>
    buildToday([med({ times: ['08:00', '20:00'] })], [], now, null, fetched && fetched.toISOString()).map((i) => i.time);
  assert.deepEqual(list(now), ['20:00']);
  // Offline since before 8:00: the server never got to say, so keep showing it.
  const early = new Date(now);
  early.setHours(7, 0, 0, 0);
  assert.deepEqual(list(early), ['08:00', '20:00']);
  assert.deepEqual(list(null), ['08:00', '20:00']);
});
