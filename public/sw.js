/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

/* MedCall service worker: push notifications + offline shell. */

const CACHE = 'medcall-v1';
const DATA = 'medcall-data'; // unsent taps and family names: must survive updates
const SHELL = ['/'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== DATA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Offline strategy:
   - navigations: network first, fall back to the cached shell;
   - hashed static assets: cache first (they never change under the same URL);
   - API calls: network only (the app itself queues offline actions). */
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((cache) => cache.put('/', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('/', { ignoreSearch: true }))
    );
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(event.request).then(
        (hit) =>
          hit ||
          fetch(event.request).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy)).catch(() => {});
            return res;
          })
      )
    );
  }
});

/* Data shared with the app (see lib/client/swdata.ts). Never leaves this phone. */
const TAP = '/__taps/';
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function parkTap(tap) {
  const cache = await caches.open(DATA);
  await cache.put(TAP + tap.doseId, new Response(JSON.stringify(tap)));
}
async function readTap(doseId) {
  const cache = await caches.open(DATA);
  const res = await cache.match(TAP + doseId);
  return res ? res.json() : null;
}
async function unparkTap(doseId) {
  const cache = await caches.open(DATA);
  await cache.delete(TAP + doseId);
}

function postAction(body, token) {
  return fetch('/api/doses/action', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
}

/* 'saved' | 'retry' | 'rejected'. A 404 means already recorded, or the dose is gone. */
async function sendTap(tap) {
  try {
    const { doseId, sig, at, token } = tap;
    const res = await postAction({ action: 'taken', doseId, sig, at }, token);
    if (res.ok || res.status === 404) return 'saved';
    return res.status >= 500 || res.status === 408 || res.status === 429 ? 'retry' : 'rejected';
  } catch {
    return 'retry';
  }
}

function showReminder(data) {
  return self.registration.showNotification(data.title, {
    body: data.body,
    tag: 'dose-' + data.doseId,
    renotify: true,
    requireInteraction: true,
    data,
    actions: [
      { action: 'taken', title: data.takenLabel || 'Taken' },
      { action: 'snooze', title: data.snoozeLabel || 'Snooze 10 min' },
    ],
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
  });
}

/* A silent note in place of the reminder, so nobody takes a dose twice. */
function showNote(data, title, body) {
  return self.registration.showNotification(title, {
    body,
    tag: 'dose-' + data.doseId,
    silent: true,
    data: { url: '/' },
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
  });
}
const showUnsaved = (data) =>
  showNote(
    data,
    data.unsavedTitle || 'You tapped Taken',
    data.unsavedBody || 'Do not take it again. MedCall will save this when you are online.'
  );

/* The Taken button: write the tap down first, then send it, and say so if it
   could not be sent. */
async function recordTaken(data) {
  const tap = { doseId: data.doseId, sig: data.sig, at: new Date().toISOString(), data };
  let parked = true;
  await parkTap(tap).catch(() => {
    parked = false;
  });
  let result = await sendTap(tap);
  if (result === 'retry') {
    await pause(2000);
    result = await sendTap(tap);
  }
  if (result === 'saved') return unparkTap(tap.doseId).catch(() => {});
  if (result === 'rejected' || !parked) {
    await unparkTap(tap.doseId).catch(() => {});
    return showReminder(data); // truly not recorded: leave the question standing
  }
  await showUnsaved(data);
  if (self.registration.sync) await self.registration.sync.register('flush-taps').catch(() => {});
}

/* Sends every parked tap. Returns true when none are left. */
async function flushTaps() {
  const cache = await caches.open(DATA);
  let clear = true;
  for (const req of await cache.keys()) {
    if (!new URL(req.url).pathname.startsWith(TAP)) continue;
    const res = await cache.match(req);
    if (!res) continue;
    const tap = await res.json();
    const result = await sendTap(tap);
    if (result === 'retry') {
      clear = false;
      continue;
    }
    await unparkTap(tap.doseId);
    if (result === 'rejected' && tap.data) {
      await showReminder(tap.data);
      continue;
    }
    for (const n of await self.registration.getNotifications({ tag: 'dose-' + tap.doseId })) n.close();
  }
  return clear;
}

self.addEventListener('sync', (event) => {
  if (event.tag !== 'flush-taps') return;
  event.waitUntil(
    flushTaps().then((clear) => {
      if (!clear) throw new Error('still offline'); // asks the browser to try again later
    })
  );
});

async function onDosePush(data) {
  const tap = await readTap(data.doseId).catch(() => null);
  if (tap) {
    // Already taken, only the server had not heard. Do not remind again.
    const result = await sendTap(tap);
    if (result === 'saved') {
      await unparkTap(data.doseId);
      await showNote(data, data.savedTitle || 'Recorded as taken', '');
    } else if (result === 'retry') {
      await showUnsaved(data);
    } else {
      await unparkTap(data.doseId);
      await showReminder(data);
    }
  } else {
    await showReminder(data);
  }
  // Tell the server this phone really displayed it, so family can see that
  // reminders are getting through.
  await postAction({ action: 'delivered', doseId: data.doseId, sig: data.sig }).catch(() => {});
  await flushTaps().catch(() => {});
}

/* The name this phone's owner gave the person, e.g. "Maa". */
async function labelFor(shareToken) {
  try {
    const res = await (await caches.open(DATA)).match('/__labels');
    return res ? (await res.json())[shareToken] : undefined;
  } catch {
    return undefined;
  }
}

async function onOtherPush(data) {
  const label = data.shareToken ? await labelFor(data.shareToken) : undefined;
  const title = data.title || 'MedCall';
  await self.registration.showNotification(label ? label + ': ' + title : title, {
    body: data.body || '',
    // one alert per dose: a second medicine must not replace the first
    tag: data.type === 'caregiver' ? 'caregiver-' + (data.doseId || Date.now()) : 'medcall',
    requireInteraction: data.type === 'caregiver',
    data,
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
  });
}

/* One push = one notification about one specific dose (or one caregiver alert).
   The tag keeps repeat nags for the same dose stacked, while different
   medicines stay separate. */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: 'MedCall', body: '' };
  }
  event.waitUntil(data.type === 'dose' ? onDosePush(data) : onOtherPush(data));
});

/* The single most important interaction: confirming from the lock screen.
   The Taken button records the dose without opening the app, using the
   per-dose signature carried in the push payload. */
self.addEventListener('notificationclick', (event) => {
  const data = event.notification.data || {};
  event.notification.close();

  if (event.action === 'taken' && data.doseId) {
    event.waitUntil(recordTaken(data));
    return;
  }
  if (event.action === 'snooze' && data.doseId) {
    // If this is lost the next reminder simply comes on its usual schedule.
    event.waitUntil(postAction({ action: 'snooze', doseId: data.doseId, sig: data.sig }).catch(() => {}));
    return;
  }

  // No button (or iOS, which has no buttons): open the app on the right page.
  const target = data.url || '/';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      for (const win of wins) {
        if ('focus' in win) {
          win.navigate(target);
          return win.focus();
        }
      }
      return self.clients.openWindow(target);
    })
  );
});
