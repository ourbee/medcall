/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useMemo } from 'react';
import type { Dose } from '@/lib/client/today';
import { localDateStr } from '@/lib/client/today';
import { useT, useLocale } from '@/lib/client/i18n';
import { fmtDate, fmtTime } from '@/lib/client/fmt';

const STATUS_ICON = { taken: '✓', missed: '✗', skipped: '—', pending: '⏳' } as const;

// Date-wise, time-wise log. Also used read-only by the caregiver view.
export default function HistoryLog({ doses }: { doses: Dose[] }) {
  const t = useT();
  const locale = useLocale();

  const byDate = useMemo(() => {
    const now = new Date();
    const groups = new Map<string, Dose[]>();
    for (const dose of doses) {
      const when = new Date(dose.scheduled_for);
      if (when > now) continue; // future doses belong to Today, not History
      const key = localDateStr(when);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(dose);
    }
    return [...groups.entries()]
      .sort((a, b) => (a[0] < b[0] ? 1 : -1))
      .map(([date, list]) => ({
        date,
        list: list.sort((a, b) => (a.scheduled_for < b.scheduled_for ? -1 : 1)),
      }));
  }, [doses]);

  if (byDate.length === 0) return <p className="muted">{t('history.empty')}</p>;

  return (
    <div>
      {byDate.map((group) => (
        <section key={group.date} aria-label={fmtDate(group.date + 'T12:00:00', locale)}>
          <h2>{fmtDate(group.date + 'T12:00:00', locale)}</h2>
          {group.list.map((dose) => (
            <div className="card dose-card dose-done" key={dose.id}>
              <div>
                <p className="dose-name">{dose.name}</p>
                <span className="dose-time">🕐 {fmtTime(dose.scheduled_for, locale)}</span>
              </div>
              <p className={`status-word status-${dose.status}`}>
                <span aria-hidden="true">{STATUS_ICON[dose.status]} </span>
                {dose.status === 'taken' && dose.taken_at
                  ? `${t('history.taken')} — ${fmtTime(dose.taken_at, locale)}`
                  : t(`history.${dose.status}`)}
              </p>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
