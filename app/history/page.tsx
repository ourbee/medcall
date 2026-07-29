/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useEffect, useState } from 'react';
import { useApp } from '@/lib/client/store';
import { useT } from '@/lib/client/i18n';
import HistoryLog from '@/components/HistoryLog';

export default function HistoryPage() {
  const { ready, device, serverState, sync } = useApp();
  const t = useT();
  const [days, setDays] = useState(7);

  useEffect(() => {
    if (device) void sync(days);
  }, [device, sync, days]);

  if (!ready || !device) return <p className="muted">{t('common.loading')}</p>;

  return (
    <div>
      <h1>{t('history.title')}</h1>
      <button className="btn-quiet" onClick={() => setDays(days === 7 ? 30 : 7)}>
        {days === 7 ? t('history.show30') : t('history.show7')}
      </button>
      <HistoryLog doses={serverState?.doses ?? []} />
    </div>
  );
}
