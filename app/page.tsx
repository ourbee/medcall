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
import Welcome from '@/components/Welcome';

export default function TodayPage() {
  const { ready, device, serverState, sync, doseAction, online } = useApp();
  const t = useT();
  const [now, setNow] = useState(() => new Date());
  const [undoFor, setUndoFor] = useState<string | null>(null);

  useEffect(() => {
    if (device) void sync();
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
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
    () => buildToday(serverState?.medicines ?? [], serverState?.doses ?? [], now, undoFor),
    [serverState, now, undoFor]
  );
  const { due, upcoming, closed } = useMemo(() => splitToday(items), [items]);

  if (!ready) return <p className="muted">{t('common.loading')}</p>;
  if (!device) return <Welcome />;

  return (
    <div>
      <h1>{t('today.title')}</h1>

      {!online && <p className="muted">📴 {t('today.offlineNote')}</p>}

      <NotifSetupCard deviceToken={device.deviceToken} />

      {items.length === 0 && <p className="muted">{t('today.empty')}</p>}

      {due.length === 0 && items.length > 0 && (
        <p className="status-word status-taken">✓ {t('today.allDone')}</p>
      )}

      {due.length > 0 && (
        <section aria-label={t('today.due')}>
          <h2>{t('today.due')}</h2>
          {due.map((item) => (
            <DoseRow key={item.key} item={item} onAction={(a) => handle(item, a)} />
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
    </div>
  );
}
