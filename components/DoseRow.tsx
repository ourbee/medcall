/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import type { TodayItem } from '@/lib/client/today';
import { useT, useLocale } from '@/lib/client/i18n';
import { fmtTime } from '@/lib/client/fmt';

const STATUS_ICON = { taken: '✓', missed: '✗', skipped: '—', pending: '⏳' } as const;

// One dose. Taken records immediately with a five-second Undo — never a
// confirmation dialogue. The undo state lives in the page, because the card
// moves between sections when its status changes.
export default function DoseRow({
  item,
  onAction,
  showUndo = false,
  readOnly = false,
  canSkip = true,
}: {
  item: TodayItem;
  onAction?: (action: 'taken' | 'undo' | 'skip') => void;
  showUndo?: boolean;
  readOnly?: boolean;
  canSkip?: boolean;
}) {
  const t = useT();
  const locale = useLocale();
  const open = item.status === 'pending';

  return (
    <div className={`card dose-card ${open ? '' : 'dose-done'}`}>
      <div>
        <p className="dose-name">{item.name}</p>
        <span className="dose-time">
          🕐 {item.isYesterday ? `${t('today.yesterday')}, ` : ''}
          {fmtTime(item.time, locale)}
        </span>
        {item.note ? <p className="dose-note">{item.note}</p> : null}
      </div>

      {!open && (
        <p className={`status-word status-${item.status}`}>
          <span aria-hidden="true">{STATUS_ICON[item.status]} </span>
          {item.status === 'taken' && item.takenAt
            ? t('today.takenAt', { time: fmtTime(item.takenAt, locale) })
            : t(`today.${item.status}`)}
        </p>
      )}

      {readOnly && open && (
        <p className="status-word status-pending">
          <span aria-hidden="true">{STATUS_ICON.pending} </span>
          {t('today.pending')}
        </p>
      )}

      {!readOnly && open && item.isDue && (
        <>
          <button className="btn-primary btn-huge" onClick={() => onAction?.('taken')}>
            ✓ {t('today.markTaken')}
          </button>
          {canSkip && (
            <button className="btn-quiet" onClick={() => onAction?.('skip')}>
              {t('today.skip')}
            </button>
          )}
        </>
      )}

      {/* Asks about the past on purpose: it must not read as "take it now". */}
      {!readOnly && item.status === 'missed' && !showUndo && (
        <button className="btn-block" onClick={() => onAction?.('taken')}>
          ✓ {t('today.didTake')}
        </button>
      )}

      {!readOnly && !open && showUndo && (
        <button className="btn-block" onClick={() => onAction?.('undo')}>
          ↩ {t('today.undo')}
        </button>
      )}
    </div>
  );
}
