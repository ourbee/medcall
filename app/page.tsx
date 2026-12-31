/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/lib/client/store';
import { useT } from '@/lib/client/i18n';
import { buildToday, splitToday, type TodayItem } from '@/lib/client/today';
import DoseRow from '@/components/DoseRow';
import NotifSetupCard from '@/components/NotifSetupCard';
import PhoneSetup from '@/components/PhoneSetup';
import SimpleSettings from '@/components/SimpleSettings';
import Welcome from '@/components/Welcome';

export default function TodayPage() {
  const { ready, device, serverState, sync, doseAction, online, disconnected } = useApp();
  const t = useT();
  const [now, setNow] = useState(() => new Date());
  const [undoFor, setUndoFor] = useState<string | null>(null);

  useEffect(() => {
    // Left open or reopened, the list keeps up with changes family make from afar.
    const refresh = () => {
      setNow(new Date());
      if (device && document.visibilityState === 'visible') void sync();
    };
    refresh();
    const clock = setInterval(() => setNow(new Date()), 30_000);
    const poll = setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(clock);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [device, sync]);

  useEffect(() => {
    if (!undoFor) return;
    const timer = setTimeout(() => setUndoFor(null), 6000);
    return () => clearTimeout(timer);
  }, [undoFor]);

  const handle = (item: TodayItem, action: 'taken' | 'undo' | 'skip') => {
    void doseAction(action === 'skip' ? 'skip' : action, item);
    setUndoFor(action === 'undo' ? null : item.key);
  };

  const items = useMemo(
    () => buildToday(serverState?.medicines ?? [], serverState?.doses ?? [], now, undoFor, serverState?.fetchedAt),
    [serverState, now, undoFor]
  );
  const { due, upcoming, closed } = useMemo(() => splitToday(items), [items]);

  if (!ready) return <p className="muted">{t('common.loading')}</p>;
  if (!device) return <Welcome />;
  if (device.managed && disconnected) {
    return (
      <div className="stack">
        <h1>⚠️ {t('simple.disconnectedTitle')}</h1>
        <p>{t('simple.disconnected')}</p>
      </div>
    );
  }

  return (
    <div>
      <h1>{t('today.title')}</h1>

      {!online && <p className="muted">📴 {t('today.offlineNote')}</p>}

      {device.managed ? (
        <PhoneSetup deviceToken={device.deviceToken} />
      ) : (
        <NotifSetupCard deviceToken={device.deviceToken} />
      )}

      {items.length === 0 && <p className="muted">{t(device.managed ? 'simple.empty' : 'today.empty')}</p>}

      {due.length === 0 && items.length > 0 && (
        <p className="status-word status-taken">✓ {t('today.allDone')}</p>
      )}

      {due.length > 0 && (
        <section aria-label={t('today.due')}>
          <h2>{t('today.due')}</h2>
          {due.map((item) => (
            <DoseRow key={item.key} item={item} canSkip={!device.managed} onAction={(a) => handle(item, a)} />
          ))}
        </section>
      )}

      {upcoming.length > 0 && (
        <section aria-label={t('today.upcoming')}>
          <h2>{t('today.upcoming')}</h2>
          {upcoming.map((item) => (
            <DoseRow key={item.key} item={item} readOnly />
          ))}
        </section>
      )}

      {closed.length > 0 && (
        <section aria-label={t('today.done')}>
          <h2>{t('today.done')}</h2>
          {closed.map((item) => (
            <DoseRow key={item.key} item={item} showUndo={undoFor === item.key} onAction={(a) => handle(item, a)} />
          ))}
        </section>
      )}

      {device.managed && <SimpleSettings />}
    </div>
  );
}
