/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

// Runs the real public/sw.js against a stand-in browser.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

const ORIGIN = 'https://medcall.test';
type Note = { title: string; tag: string; silent?: boolean; data: unknown; close(): void };

function phone() {
  const stores = new Map<string, Map<string, string>>();
  const abs = (r: string | { url: string }) => new URL(typeof r === 'string' ? r : r.url, ORIGIN).href;
  const caches = {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new Map());
      const s = stores.get(name)!;
      return {
        put: async (k: string, res: Response) => void s.set(abs(k), await res.text()),
        match: async (k: string) => (s.has(abs(k)) ? new Response(s.get(abs(k))) : undefined),
        delete: async (k: string) => s.delete(abs(k)),
        keys: async () => [...s.keys()].map((url) => ({ url })),
      };
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const notes = new Map<string, Note>();
  const handlers: Record<string, (e: unknown) => void> = {};
  const p = {
    status: 200 as number | 'offline',
    sent: [] as Record<string, string>[],
    syncs: [] as string[],
    notes,
    caches,
    async fire(type: string, event: object) {
      const work: Promise<unknown>[] = [];
      handlers[type]({ ...event, waitUntil: (w: Promise<unknown>) => work.push(w) });
      await Promise.all(work);
    },
    push: (data: object) => p.fire('push', { data: { json: () => data } }),
    tap: (tag: string, action: string) => p.fire('notificationclick', { action, notification: notes.get(tag) }),
  };
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (t: string, h: (e: unknown) => void) => (handlers[t] = h),
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    registration: {
      showNotification: async (title: string, o: Omit<Note, 'title' | 'close'>) =>
        void notes.set(o.tag, { title, ...o, close: () => notes.delete(o.tag) }),
      getNotifications: async ({ tag }: { tag: string }) => (notes.has(tag) ? [notes.get(tag)] : []),
      sync: { register: async (t: string) => void p.syncs.push(t) },
    },
  };
  vm.runInNewContext(readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8'), {
    self, caches, Response, URL, AbortSignal,
    setTimeout: (f: () => void) => setTimeout(f, 0),
    fetch: async (_: string, init: { body: string }) => {
      if (p.status === 'offline') throw new Error('offline');
      p.sent.push(JSON.parse(init.body));
      return new Response('{}', { status: p.status });
    },
  });
  return p;
}

const reminder = { type: 'dose', doseId: 'd1', sig: 's', title: 'Ecosprin', savedTitle: 'Recorded', unsavedTitle: 'Not sent yet' };

test('showing a reminder reports delivery', async () => {
  const p = phone();
  await p.push(reminder);
  assert.equal(p.notes.get('dose-d1')?.title, 'Ecosprin');
  assert.deepEqual(p.sent.map((s) => s.action), ['delivered']);
});

test('Taken with no internet is kept, explained, and sent later with its real time', async () => {
  const p = phone();
  await p.push(reminder);
  p.status = 'offline';
  const before = new Date().toISOString();
  await p.tap('dose-d1', 'taken');
  const after = new Date().toISOString();
  assert.equal(p.notes.get('dose-d1')?.title, 'Not sent yet');
  assert.deepEqual(p.syncs, ['flush-taps']);
  await assert.rejects(p.fire('sync', { tag: 'flush-taps' }), /offline/);

  p.status = 200;
  await p.fire('sync', { tag: 'flush-taps' });
  const sent = p.sent.at(-1)!;
  assert.equal(sent.action, 'taken');
  assert.ok(sent.at >= before && sent.at <= after);
  assert.equal(p.notes.size, 0);
});

test('a repeat reminder for a dose already tapped does not ask again', async () => {
  const p = phone();
  await p.push(reminder);
  p.status = 503;
  await p.tap('dose-d1', 'taken');
  p.status = 200;
  await p.push(reminder);
  assert.equal(p.notes.get('dose-d1')?.title, 'Recorded');
  assert.equal(p.notes.get('dose-d1')?.silent, true);
});

test('a refused tap brings the reminder back instead of looking recorded', async () => {
  const p = phone();
  await p.push(reminder);
  p.status = 401;
  await p.tap('dose-d1', 'taken');
  assert.equal(p.notes.get('dose-d1')?.title, 'Ecosprin');
});

test('two missed doses give two alerts, each naming the right parent', async () => {
  const p = phone();
  const data = await p.caches.open('medcall-data');
  await data.put('/__labels', new Response(JSON.stringify({ t1: 'Maa', t2: 'Baba' })));
  await p.push({ type: 'caregiver', doseId: 'a', shareToken: 't1', title: 'Missed' });
  await p.push({ type: 'caregiver', doseId: 'b', shareToken: 't2', title: 'Missed' });
  assert.deepEqual([...p.notes.values()].map((n) => n.title), ['Maa: Missed', 'Baba: Missed']);
});

test('an app update keeps unsent taps', async () => {
  const p = phone();
  await p.caches.open('medcall-data');
  await p.caches.open('medcall-v0');
  await p.fire('activate', {});
  assert.deepEqual(await p.caches.keys(), ['medcall-data']);
});
