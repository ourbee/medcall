/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyQueue, lastActions, mergeTaps, removeItem, shouldRetry, type QueueItem } from '../lib/client/queue.ts';
import { reminderHealth } from '../lib/health.ts';

const at = (m: number) => `2026-07-18T04:${String(m).padStart(2, '0')}:00.000Z`;
const dose = { id: 'd1', medicine_id: 'm1', scheduled_for: at(0), status: 'pending' as const, taken_at: null, name: 'Ecosprin', note: null };

test('an unsent Taken tap still shows as taken over a stale server answer', () => {
  const next = applyQueue({ doses: [dose], medicines: [] }, [{ action: 'taken', doseId: 'd1', at: at(5) }]);
  assert.equal(next.doses[0].status, 'taken');
  assert.equal(next.doses[0].taken_at, at(5));
});

test('a lock-screen tap is slotted in before a later Undo, and only once', () => {
  const undo: QueueItem = { action: 'undo', doseId: 'd1', at: at(6) };
  const merged = mergeTaps([undo], [{ doseId: 'd1', at: at(5) }]);
  assert.deepEqual(merged.map((i) => i.action), ['taken', 'undo']);
  assert.equal(mergeTaps(merged, [{ doseId: 'd1', at: at(5) }]).length, 2);
  assert.equal(lastActions(merged).get('d1')?.action, 'undo');
  assert.equal(applyQueue({ doses: [dose], medicines: [] }, merged).doses[0].status, 'pending');
});

test('removing a sent tap leaves a newer one alone', () => {
  const a: QueueItem = { action: 'taken', doseId: 'd1', at: at(1) };
  const b: QueueItem = { action: 'taken', doseId: 'd2', at: at(2) };
  assert.deepEqual(removeItem([a, b], a), [b]);
});

test('only a definite refusal drops a tap', () => {
  assert.deepEqual([500, 503, 429, 408, 404, 401].map(shouldRetry), [true, true, true, true, false, false]);
});

test('reminder health reports the worst problem first', () => {
  const now = new Date(at(30));
  const good = { waiting: false, last_tick_at: new Date(at(29)), phones: 1, last_delivered_at: new Date(at(10)), last_due_at: new Date(at(10)) };
  assert.equal(reminderHealth(good, now), 'ok');
  assert.equal(reminderHealth({ ...good, last_due_at: new Date(at(15)) }, now), 'not-reaching');
  assert.equal(reminderHealth({ ...good, last_delivered_at: null }, now), 'unconfirmed');
  assert.equal(reminderHealth({ ...good, phones: 0 }, now), 'off');
  assert.equal(reminderHealth({ ...good, phones: 0, last_tick_at: new Date(at(5)) }, now), 'stopped');
  assert.equal(reminderHealth({ ...good, last_tick_at: null }, now), 'stopped');
  assert.equal(reminderHealth({ ...good, waiting: true, phones: 0 }, now), 'waiting');
});
