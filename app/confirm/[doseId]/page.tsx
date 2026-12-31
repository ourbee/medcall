/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { use, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/client/store';
import { useT, useLocale } from '@/lib/client/i18n';
import { fmtTime } from '@/lib/client/fmt';

// iOS has no notification action buttons, so tapping a notification lands
// here: one dose, one giant question, one tap.
export default function ConfirmPage({ params }: { params: Promise<{ doseId: string }> }) {
  const { doseId } = use(params);
  const { ready, device, serverState, sync, doseAction } = useApp();
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (device) void sync();
  }, [device, sync]);

  const dose = useMemo(
    () => serverState?.doses.find((d) => d.id === doseId) ?? null,
    [serverState, doseId]
  );

  if (!ready) return <p className="muted">{t('common.loading')}</p>;

  // Already answered, perhaps from the lock screen: never ask again.
  if (done || dose?.status === 'taken') {
    return (
      <div className="stack">
        <p className="status-word status-taken" style={{ fontSize: 'var(--fs-title)' }}>
          ✓ {t('confirm.done')}
        </p>
        <button className="btn-primary btn-block" onClick={() => router.push('/')}>
          {t('common.back')}
        </button>
      </div>
    );
  }

  if (!dose) {
    return (
      <div className="stack">
        <p className="muted">{serverState ? t('confirm.notFound') : t('common.loading')}</p>
        <button className="btn-block" onClick={() => router.push('/')}>
          {t('common.back')}
        </button>
      </div>
    );
  }

  const act = async (action: 'taken' | 'skip' | 'snooze') => {
    await doseAction(action, {
      doseId: dose.id,
      medicineId: dose.medicine_id,
      scheduledForIso: dose.scheduled_for,
    });
    if (action === 'snooze') router.push('/');
    else setDone(true);
  };

  return (
    <div className="stack">
      <h1>{t('confirm.title')}</h1>
      <div className="card dose-card">
        <p className="dose-name" style={{ fontSize: 'var(--fs-huge)' }}>
          {dose.name}
        </p>
        <span className="dose-time">🕐 {fmtTime(dose.scheduled_for, locale)}</span>
        {dose.note && <p className="dose-note">{dose.note}</p>}
      </div>
      <button className="btn-primary btn-huge" onClick={() => act('taken')}>
        ✓ {t('confirm.taken')}
      </button>
      <button className="btn-block" onClick={() => act('snooze')}>
        ⏰ {t('confirm.snooze')}
      </button>
      {!device?.managed && (
        <button className="btn-quiet btn-block" onClick={() => act('skip')}>
          {t('confirm.skip')}
        </button>
      )}
    </div>
  );
}
