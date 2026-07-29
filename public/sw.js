/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

/* MedCall service worker: push notifications + offline shell. */

const CACHE = 'medcall-v1';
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
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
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

  if (data.type === 'dose') {
    event.waitUntil(
      self.registration.showNotification(data.title, {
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
      })
    );
  } else {
    event.waitUntil(
      self.registration.showNotification(data.title || 'MedCall', {
        body: data.body || '',
        tag: data.type === 'caregiver' ? 'caregiver-alert' : 'medcall',
        data,
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
      })
    );
  }
});

/* The single most important interaction: confirming from the lock screen.
   The Taken button records the dose without opening the app, using the
   per-dose signature carried in the push payload. */
self.addEventListener('notificationclick', (event) => {
  const data = event.notification.data || {};
  event.notification.close();

  if ((event.action === 'taken' || event.action === 'snooze') && data.doseId) {
    event.waitUntil(
      fetch('/api/doses/action', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          doseId: data.doseId,
          sig: data.sig,
          action: event.action === 'taken' ? 'taken' : 'snooze',
        }),
      }).catch(() => {})
    );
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
