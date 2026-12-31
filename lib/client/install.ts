/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

// Chrome on Android offers installation through an event that fires once, early,
// so it is caught here and kept until someone taps Install.
type InstallEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

let waiting: InstallEvent | null = null;
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    waiting = e as InstallEvent;
    tell();
  });
}

export const canInstall = () => waiting !== null;

export function onInstallChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function install(): Promise<boolean> {
  const event = waiting;
  if (!event) return false;
  waiting = null; // the browser allows each offer to be used once
  await event.prompt();
  const { outcome } = await event.userChoice;
  tell();
  return outcome === 'accepted';
}
