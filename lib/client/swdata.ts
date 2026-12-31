/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import type { ParkedTap } from './queue';

// A small cache the app and the service worker (public/sw.js) both read, because
// a service worker cannot see localStorage. It never leaves this phone. It holds:
//  - Taken taps that have not reached the server, one entry per dose;
//  - the names given to family members, so an alert can say "Maa".
const DATA = 'medcall-data';
const TAP = '/__taps/';
const LABELS = '/__labels';

async function quietly<T>(work: () => Promise<T>, fallback: T): Promise<T> {
  if (!('caches' in window)) return fallback;
  try {
    return await work();
  } catch {
    return fallback;
  }
}

export function readTaps(): Promise<ParkedTap[]> {
  return quietly(async () => {
    const cache = await caches.open(DATA);
    const taps: ParkedTap[] = [];
    for (const req of await cache.keys()) {
      if (!new URL(req.url).pathname.startsWith(TAP)) continue;
      const res = await cache.match(req);
      if (res) taps.push(await res.json());
    }
    return taps;
  }, []);
}

// Parks a tap so the service worker can send it even if the app is closed.
export function parkTap(tap: ParkedTap & { token: string }): Promise<void> {
  return quietly(async () => {
    const cache = await caches.open(DATA);
    await cache.put(TAP + tap.doseId, new Response(JSON.stringify(tap)));
    const reg = (await navigator.serviceWorker?.getRegistration()) as
      | (ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } })
      | undefined;
    await reg?.sync?.register('flush-taps');
  }, undefined);
}

export function unparkTap(doseId: string): Promise<void> {
  return quietly(async () => {
    await (await caches.open(DATA)).delete(TAP + doseId);
  }, undefined);
}

export function saveLabels(labels: Record<string, string>): Promise<void> {
  return quietly(async () => {
    await (await caches.open(DATA)).put(LABELS, new Response(JSON.stringify(labels)));
  }, undefined);
}

// An answered dose should not leave its reminder sitting on the lock screen.
export function closeReminder(doseId: string): Promise<void> {
  return quietly(async () => {
    const reg = await navigator.serviceWorker?.getRegistration();
    for (const n of (await reg?.getNotifications({ tag: 'dose-' + doseId })) ?? []) n.close();
  }, undefined);
}

export function clearSwData(): Promise<void> {
  return quietly(async () => {
    await caches.delete(DATA);
  }, undefined);
}
