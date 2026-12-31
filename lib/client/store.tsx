/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Dose, Medicine } from './today';
import { applyQueue, lastActions, mergeTaps, removeItem, shouldRetry, type QueueItem } from './queue';
import { clearSwData, closeReminder, parkTap, readTaps, saveLabels, unparkTap } from './swdata';
import { dropSubscription, unfollow } from './push';
import { LocaleProvider, type Locale, LOCALES } from './i18n';

export type Device = {
  deviceToken: string;
  pairingCode: string;
  profileId: string;
  timezone: string;
  managed?: boolean; // set up by family: shows the one-screen view
  startToken?: string; // the start link that connected this phone
};

export type Settings = { locale: Locale; textScale: 'normal' | 'large' | 'xlarge' };

// A family member this device follows (the token opens their care view).
// Lives only in this phone's storage — the server never links the two profiles.
export type FamilyLink = { token: string; label: string | null; addedAt: string };

export type ServerState = {
  timezone: string;
  locale: string;
  pairingCode: string;
  medicines: Medicine[];
  doses: Dose[];
  fetchedAt: string;
};

const KEYS = {
  device: 'mc.device',
  settings: 'mc.settings',
  state: 'mc.state',
  queue: 'mc.queue',
  family: 'mc.family',
  start: 'mc.start',
};

function readLS<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function writeLS(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage full or unavailable — the app still works from memory
  }
}

// 32 letters and digits, evenly random, as the server expects of a device token.
function randomToken(): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  while (out.length < 32) {
    for (const b of crypto.getRandomValues(new Uint8Array(64))) {
      if (b < 248 && out.length < 32) out += alphabet[b % 62];
    }
  }
  return out;
}

type AppContextType = {
  ready: boolean;
  device: Device | null;
  settings: Settings;
  serverState: ServerState | null;
  online: boolean;
  family: FamilyLink[];
  saveFamilyLink: (token: string, label?: string | null) => void;
  renameFamilyLink: (token: string, label: string | null) => void;
  removeFamilyLink: (token: string) => void;
  api: (path: string, init?: RequestInit) => Promise<Response>;
  createProfile: (locale: Locale) => Promise<boolean>;
  claimStart: (startToken: string) => Promise<'ok' | 'used' | 'offline'>;
  disconnected: boolean; // another phone has taken this one's place
  sync: (days?: number) => Promise<ServerState | null>;
  doseAction: (
    action: QueueItem['action'],
    target: { doseId: string | null; medicineId: string; scheduledForIso: string }
  ) => Promise<void>;
  updateSettings: (patch: Partial<Settings>) => void;
  deleteEverything: () => Promise<boolean>;
};

const AppContext = createContext<AppContextType | null>(null);

export function useApp(): AppContextType {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp outside provider');
  return ctx;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [device, setDevice] = useState<Device | null>(null);
  const [settings, setSettings] = useState<Settings>({ locale: 'en', textScale: 'normal' });
  const [serverState, setServerState] = useState<ServerState | null>(null);
  const [online, setOnline] = useState(true);
  const [disconnected, setDisconnected] = useState(false);
  const [family, setFamily] = useState<FamilyLink[]>([]);
  const deviceRef = useRef<Device | null>(null);
  deviceRef.current = device;

  useEffect(() => {
    setDevice(readLS<Device>(KEYS.device));
    const savedSettings = readLS<Settings>(KEYS.settings);
    if (savedSettings && LOCALES.includes(savedSettings.locale)) setSettings(savedSettings);
    setServerState(readLS<ServerState>(KEYS.state));
    setFamily(readLS<FamilyLink[]>(KEYS.family) ?? []);
    setOnline(navigator.onLine);
    setReady(true);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.ts = settings.textScale;
    document.documentElement.lang = settings.locale;
  }, [settings]);

  const api = useCallback((path: string, init?: RequestInit) => {
    const token = deviceRef.current?.deviceToken;
    return fetch(path, {
      ...init,
      headers: {
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
  }, []);

  // Sends every waiting tap, oldest first. Only one flush runs at a time, and it
  // re-reads the queue each round, so a tap made meanwhile is never overwritten.
  const flushing = useRef<Promise<boolean> | null>(null);
  const recent = useRef<QueueItem[]>([]); // the last few taps, sent or not
  const flushQueue = useCallback((): Promise<boolean> => {
    if (flushing.current) return flushing.current;
    const readQueue = () => readLS<QueueItem[]>(KEYS.queue) ?? [];

    // Leave unsent Taken taps with the service worker too: it can send them,
    // and hold back a repeat reminder, while the app is closed.
    const park = async () => {
      const token = deviceRef.current?.deviceToken;
      for (const [doseId, item] of lastActions(readQueue())) {
        if (item.action === 'taken' && token) await parkTap({ doseId, at: item.at, token });
        else await unparkTap(doseId);
      }
      return false;
    };

    const run = async (): Promise<boolean> => {
      const taps = await readTaps(); // taps made on notifications
      if (taps.length > 0) {
        writeLS(KEYS.queue, mergeTaps(readQueue(), taps));
        setServerState((prev) => (prev ? applyQueue(prev, readQueue()) : prev));
      }
      for (;;) {
        const item = readQueue()[0];
        if (!item) {
          flushing.current = null;
          return true;
        }
        try {
          const res = await api('/api/doses/action', {
            method: 'POST',
            body: JSON.stringify(item),
            signal: AbortSignal.timeout(15_000), // a hung request must not block later taps
          });
          if (shouldRetry(res.status)) return await park();
        } catch {
          return await park(); // offline — keep the queue
        }
        writeLS(KEYS.queue, removeItem(readQueue(), item));
        if (item.doseId) await unparkTap(item.doseId);
      }
    };
    const mine: Promise<boolean> = run().finally(() => {
      if (flushing.current === mine) flushing.current = null;
    });
    flushing.current = mine;
    return mine;
  }, [api]);

  const sync = useCallback(
    async (days = 7): Promise<ServerState | null> => {
      if (!deviceRef.current) return null;
      await flushQueue();
      const askedAt = new Date().toISOString();
      try {
        const res = await api(`/api/state?days=${days}`);
        setDisconnected(res.status === 401);
        if (!res.ok) return null;
        const data = await res.json();
        // Taps still waiting, or made while this answer was on its way, outrank it.
        const queue = readLS<QueueItem[]>(KEYS.queue) ?? [];
        const since = recent.current.filter((i) => i.at >= askedAt && !queue.some((q) => q.at === i.at));
        const waiting = [...queue, ...since].sort((a, b) => (a.at < b.at ? -1 : 1));
        const next: ServerState = applyQueue(
          { ...data, fetchedAt: new Date().toISOString() },
          waiting
        );
        setServerState(next);
        writeLS(KEYS.state, next);
        setOnline(true);
        return next;
      } catch {
        setOnline(false);
        return null;
      }
    },
    [api, flushQueue]
  );

  const createProfile = useCallback(
    async (locale: Locale): Promise<boolean> => {
      try {
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
        const res = await fetch('/api/profile', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ timezone, locale }),
        });
        if (!res.ok) return false;
        const data = await res.json();
        const dev: Device = {
          deviceToken: data.deviceToken,
          pairingCode: data.pairingCode,
          profileId: data.profileId,
          timezone: data.timezone,
        };
        writeLS(KEYS.device, dev);
        setDevice(dev);
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  // Connects this phone with a one-time start link. The secret token is saved
  // before it is sent, so a lost reply is cured by simply tapping Start again.
  const claimStart = useCallback(async (startToken: string): Promise<'ok' | 'used' | 'offline'> => {
    const saved = readLS<{ startToken: string; deviceToken: string }>(KEYS.start);
    const deviceToken = saved?.startToken === startToken ? saved.deviceToken : randomToken();
    writeLS(KEYS.start, { startToken, deviceToken });
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const res = await fetch('/api/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ startToken, deviceToken, timezone }),
      });
      if (res.status === 404 || res.status === 410) return 'used';
      if (!res.ok) return 'offline';
      const data = await res.json();
      writeLS(KEYS.device, {
        deviceToken,
        pairingCode: data.pairingCode,
        profileId: data.profileId,
        timezone: data.timezone,
        managed: true,
        startToken,
      } satisfies Device);
      return 'ok';
    } catch {
      return 'offline';
    }
  }, []);

  // Optimistic: the UI changes instantly; the tap is queued and synced.
  const doseAction = useCallback(
    async (
      action: QueueItem['action'],
      target: { doseId: string | null; medicineId: string; scheduledForIso: string }
    ) => {
      const at = new Date().toISOString();
      const queue = readLS<QueueItem[]>(KEYS.queue) ?? [];
      const item: QueueItem = { action, at };
      if (target.doseId && !target.doseId.startsWith('local-')) item.doseId = target.doseId;
      else {
        item.medicineId = target.medicineId;
        item.scheduledFor = target.scheduledForIso;
      }
      queue.push(item);
      writeLS(KEYS.queue, queue);
      setServerState((prev) => {
        if (!prev) return prev;
        const next = applyQueue(prev, [item]);
        writeLS(KEYS.state, next);
        return next;
      });
      if (item.doseId && action !== 'undo') void closeReminder(item.doseId);
      recent.current = [...recent.current.slice(-20), item];
      // If a failing flush was already winding down, this tap may have missed being
      // parked with the service worker; one more round makes sure of it.
      if (!(await flushQueue())) await flushQueue();
    },
    [flushQueue]
  );

  const saveFamilyLink = useCallback((token: string, label?: string | null) => {
    setFamily((prev) => {
      if (prev.some((f) => f.token === token)) return prev;
      const next = [...prev, { token, label: label ?? null, addedAt: new Date().toISOString() }];
      writeLS(KEYS.family, next);
      return next;
    });
  }, []);

  const renameFamilyLink = useCallback((token: string, label: string | null) => {
    setFamily((prev) => {
      const next = prev.map((f) => (f.token === token ? { ...f, label } : f));
      writeLS(KEYS.family, next);
      return next;
    });
  }, []);

  const removeFamilyLink = useCallback((token: string) => {
    void unfollow(token); // no list entry, no alerts
    setFamily((prev) => {
      const next = prev.filter((f) => f.token !== token);
      writeLS(KEYS.family, next);
      return next;
    });
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      writeLS(KEYS.settings, next);
      return next;
    });
    if (patch.locale && deviceRef.current) {
      api('/api/profile', { method: 'PATCH', body: JSON.stringify({ locale: patch.locale }) }).catch(
        () => {}
      );
    }
  }, [api]);

  const deleteEverything = useCallback(async (): Promise<boolean> => {
    try {
      const res = await api('/api/profile', { method: 'DELETE' });
      if (!res.ok && res.status !== 401) return false;
    } catch {
      return false;
    }
    await dropSubscription();
    await clearSwData();
    for (const key of Object.values(KEYS)) localStorage.removeItem(key);
    setFamily([]);
    setDevice(null);
    setServerState(null);
    return true;
  }, [api]);

  // Alerts are named on this phone: the server never learns who "Maa" is.
  useEffect(() => {
    if (!ready) return;
    void saveLabels(Object.fromEntries(family.flatMap((f) => (f.label ? [[f.token, f.label]] : []))));
  }, [ready, family]);

  // Flush the offline queue the moment the connection returns.
  useEffect(() => {
    if (online && device) void sync();
  }, [online, device, sync]);

  return (
    <AppContext.Provider
      value={{
        ready,
        device,
        settings,
        serverState,
        online,
        family,
        saveFamilyLink,
        renameFamilyLink,
        removeFamilyLink,
        api,
        createProfile,
        claimStart,
        disconnected,
        sync,
        doseAction,
        updateSettings,
        deleteEverything,
      }}
    >
      <LocaleProvider value={settings.locale}>{children}</LocaleProvider>
    </AppContext.Provider>
  );
}
