/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

// Push subscription plumbing, shared by the patient app and the caregiver view.

export function isIOS(): boolean {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) // iPadOS pretends to be a Mac
  );
}

export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function pushSupported(): boolean {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export async function registerSW(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    return await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    return null;
  }
}

// Subscribes (or silently re-subscribes — Safari can drop subscriptions after
// weeks of disuse) and tells the server where to push.
export async function ensureSubscribed(auth: { deviceToken?: string; shareToken?: string }): Promise<boolean> {
  if (!pushSupported() || Notification.permission !== 'granted') return false;
  const reg = await registerSW();
  if (!reg) return false;
  try {
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const res = await fetch('/api/vapid');
      const { key } = await res.json();
      if (!key) return false;
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key) as BufferSource,
      });
    }
    const save = await fetch('/api/subscribe', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(auth.deviceToken ? { authorization: `Bearer ${auth.deviceToken}` } : {}),
      },
      body: JSON.stringify({ subscription: sub.toJSON(), shareToken: auth.shareToken }),
    });
    return save.ok;
  } catch {
    return false;
  }
}

// Every person this phone is about: its owner, and each parent it follows.
export async function subscribeAll(deviceToken: string | undefined, shareTokens: string[]): Promise<void> {
  if (deviceToken) await ensureSubscribed({ deviceToken });
  for (const shareToken of shareTokens) await ensureSubscribed({ shareToken });
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) ?? null;
}

// Stop alerts about one person; reminders and other people are untouched.
export async function unfollow(shareToken: string): Promise<void> {
  try {
    const sub = await currentSubscription();
    if (!sub) return;
    await fetch('/api/subscribe', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ shareToken, endpoint: sub.endpoint }),
    });
  } catch {
    // offline
  }
}

// Stop everything on this phone.
export async function dropSubscription(): Promise<void> {
  try {
    await (await currentSubscription())?.unsubscribe();
  } catch {
    // nothing to undo
  }
}

// Fired when permission is granted, so AppShell signs up for everyone at once.
export const NOTIF_GRANTED = 'medcall:notif-granted';

export async function requestAndSubscribe(auth: {
  deviceToken?: string;
  shareToken?: string;
}): Promise<'granted' | 'denied' | 'unsupported' | 'failed'> {
  if (!pushSupported()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  const ok = await ensureSubscribed(auth);
  window.dispatchEvent(new Event(NOTIF_GRANTED));
  return ok ? 'granted' : 'failed';
}
