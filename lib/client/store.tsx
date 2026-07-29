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
import { LocaleProvider, type Locale, LOCALES } from './i18n';

export type Device = {
  deviceToken: string;
  pairingCode: string;
  profileId: string;
  timezone: string;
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

type QueueItem = {
  action: 'taken' | 'undo' | 'skip' | 'snooze';
  doseId?: string;
  medicineId?: string;
  scheduledFor?: string;
  at: string;
};

const KEYS = {
  device: 'mc.device',
  settings: 'mc.settings',
  state: 'mc.state',
  queue: 'mc.queue',
  family: 'mc.family',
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

  const flushQueue = useCallback(async (): Promise<boolean> => {
    let queue = readLS<QueueItem[]>(KEYS.queue) ?? [];
    while (queue.length > 0) {
      const item = queue[0];
      try {
        const res = await api('/api/doses/action', { method: 'POST', body: JSON.stringify(item) });
        if (res.status >= 500) return false; // server trouble — try again later
        queue = queue.slice(1); // success or permanent 4xx: drop it
        writeLS(KEYS.queue, queue);
      } catch {
        return false; // offline — keep the queue
      }
    }
    return true;
  }, [api]);

  const sync = useCallback(
    async (days = 7): Promise<ServerState | null> => {
      if (!deviceRef.current) return null;
      await flushQueue();
      try {
        const res = await api(`/api/state?days=${days}`);
        if (!res.ok) return null;
        const data = await res.json();
        const next: ServerState = { ...data, fetchedAt: new Date().toISOString() };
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

  // Optimistic: the UI changes instantly; the tap is queued and synced.
  const doseAction = useCallback(
    async (
      action: QueueItem['action'],
      target: { doseId: string | null; medicineId: string; scheduledForIso: string }
    ) => {
      const at = new Date().toISOString();
      setServerState((prev) => {
        if (!prev) return prev;
        const statusFor = { taken: 'taken', skip: 'skipped', undo: 'pending', snooze: 'pending' } as const;
        let found = false;
        const doses = prev.doses.map((d) => {
          const match = target.doseId
            ? d.id === target.doseId
            : d.medicine_id === target.medicineId && d.scheduled_for === target.scheduledForIso;
          if (!match) return d;
          found = true;
          return { ...d, status: statusFor[action], taken_at: action === 'taken' ? at : null };
        });
        if (!found && action !== 'snooze') {
          const med = prev.medicines.find((m) => m.id === target.medicineId);
          doses.push({
            id: `local-${target.medicineId}-${target.scheduledForIso}`,
            medicine_id: target.medicineId,
            scheduled_for: target.scheduledForIso,
            status: statusFor[action],
            taken_at: action === 'taken' ? at : null,
            name: med?.name ?? '',
            note: med?.note ?? null,
          });
        }
        const next = { ...prev, doses };
        writeLS(KEYS.state, next);
        return next;
      });

      const queue = readLS<QueueItem[]>(KEYS.queue) ?? [];
      const item: QueueItem = { action, at };
      if (target.doseId && !target.doseId.startsWith('local-')) item.doseId = target.doseId;
      else {
        item.medicineId = target.medicineId;
        item.scheduledFor = target.scheduledForIso;
      }
      queue.push(item);
      writeLS(KEYS.queue, queue);
      await flushQueue();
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
    for (const key of Object.values(KEYS)) localStorage.removeItem(key);
    setDevice(null);
    setServerState(null);
    return true;
  }, [api]);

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
