/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Dose, Medicine } from '@/lib/client/today';
import { localDateStr } from '@/lib/client/today';
import { useApp } from '@/lib/client/store';
import { useT, useLocale } from '@/lib/client/i18n';
import { fmtTime, fmtDate, fmtDateTime } from '@/lib/client/fmt';
import HistoryLog from '@/components/HistoryLog';
import NotifSetupCard from '@/components/NotifSetupCard';
import ConnectPhone, { type SetupState } from '@/components/ConnectPhone';
import MedicinesManager from '@/components/MedicinesManager';
import type { MedicinePayload } from '@/components/MedicineForm';

type CareState = {
  setup?: SetupState | null;
  reminders?: {
    status: 'waiting' | 'stopped' | 'off' | 'unconfirmed' | 'not-reaching' | 'ok';
    lastDeliveredAt: string | null;
  };
  permission: 'view' | 'setup';
  timezone: string;
  doses: Dose[];
  medicines: Medicine[] | null;
};

const STATUS_ICON = { taken: '✓', missed: '✗', skipped: '—', pending: '⏳' } as const;

// The read-only family view. No account, no code — the link is the key.
// A caregiver can never mark a dose taken.
export default function CareView({ token }: { token: string }) {
  const t = useT();
  const locale = useLocale();
  const { ready, device, family, saveFamilyLink, renameFamilyLink, removeFamilyLink } = useApp();
  const member = family.find((f) => f.token === token);
  const [nameDraft, setNameDraft] = useState('');
  const [state, setState] = useState<CareState | null>(null);
  const [gone, setGone] = useState(false);
  const [days, setDays] = useState(7);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/care/${token}/state?days=${days}`);
      if (res.status === 404) {
        setGone(true);
        removeFamilyLink(token); // dead link — drop it from this phone's family list
        return;
      }
      if (res.ok) {
        setState(await res.json());
        saveFamilyLink(token); // remember this family member on this phone
      }
    } catch {
      // offline: keep whatever is on screen
    }
  }, [token, days, saveFamilyLink, removeFamilyLink]);

  useEffect(() => {
    void load();
    const timer = setInterval(load, 60_000);
    return () => clearInterval(timer);
  }, [load]);

  const todayDoses = useMemo(() => {
    if (!state) return [];
    const today = localDateStr(new Date());
    return state.doses
      .filter((d) => localDateStr(new Date(d.scheduled_for)) === today)
      .sort((a, b) => (a.scheduled_for < b.scheduled_for ? -1 : 1));
  }, [state]);

  if (gone) {
    return (
      <div className="stack">
        <h1>⛔ {t('care.revoked.title')}</h1>
        <p>{t('care.revoked.body')}</p>
      </div>
    );
  }

  if (!state) return <p className="muted">{t('common.loading')}</p>;

  const careApi = async (path: string, method: string, body?: unknown) => {
    const res = await fetch(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) throw new Error('care api failed');
    await load();
  };

  return (
    <div className="stack">
      <h1>👪 {member?.label || t('care.title')}</h1>
      <p className="muted">
        {state.permission === 'view' && `${t('care.lead')} `}
        {t('care.cannotConfirm')}
      </p>

      {ready && device && (
        <p className="muted">
          ✓ {t('care.savedNote')} <Link href="/more">{t('nav.more')}</Link>
        </p>
      )}

      <NotifSetupCard
        shareToken={token}
        title={t('care.alertsTitle')}
        body={t('care.alertsBody')}
        buttonLabel={t('care.alertsButton')}
      />

      {state.setup && (!state.setup.connected || state.setup.startToken) && (
        <ConnectPhone
          shareToken={token}
          setup={state.setup}
          hasMedicines={(state.medicines?.length ?? 0) > 0}
          onChange={load}
        />
      )}

      {member && !member.label && (
        <div className="card card-notice stack">
          <label htmlFor="care-name" style={{ marginTop: 0 }}>
            {t('care.nameAsk')}
          </label>
          <input
            id="care-name"
            type="text"
            value={nameDraft}
            placeholder={t('family.namePlaceholder')}
            onChange={(e) => setNameDraft(e.target.value)}
          />
          <p className="muted">{t('care.nameWhy')}</p>
          <button
            className="btn-primary btn-block"
            disabled={!nameDraft.trim()}
            onClick={() => renameFamilyLink(token, nameDraft.trim())}
          >
            {t('family.saveName')}
          </button>
        </div>
      )}

      {state.reminders && state.reminders.status !== 'waiting' && (
        <div className={`card ${state.reminders.status === 'ok' ? '' : 'card-notice'}`}>
          <p
            className={`status-word ${
              state.reminders.status === 'ok'
                ? 'status-taken'
                : state.reminders.status === 'unconfirmed'
                  ? 'status-pending'
                  : 'status-missed'
            }`}
            style={{ margin: 0 }}
          >
            {state.reminders.status === 'ok' ? '✓' : state.reminders.status === 'unconfirmed' ? '⏳' : '⚠️'}{' '}
            {t(`care.reminders.${state.reminders.status}`)}
          </p>
          {state.reminders.lastDeliveredAt && (
            <p className="muted" style={{ margin: '8px 0 0' }}>
              {t('care.reminders.last', { time: fmtDateTime(state.reminders.lastDeliveredAt, locale) })}
            </p>
          )}
        </div>
      )}

      <div className="card card-notice">
        <p style={{ margin: 0 }}>📱 {t('care.installHint')}</p>
      </div>

      {state.setup && !state.setup.connected ? null : (
        <>
          <h2>{t('care.todayTitle')}</h2>
          {todayDoses.length === 0 && <p className="muted">{t('history.empty')}</p>}
        </>
      )}
      {todayDoses.map((dose) => (
        <div className={`card dose-card ${dose.status === 'pending' ? '' : 'dose-done'}`} key={dose.id}>
          <div>
            <p className="dose-name">{dose.name}</p>
            <span className="dose-time">🕐 {fmtTime(dose.scheduled_for, locale)}</span>
            {dose.note && <p className="dose-note">{dose.note}</p>}
          </div>
          <p className={`status-word status-${dose.status}`}>
            <span aria-hidden="true">{STATUS_ICON[dose.status]} </span>
            {dose.status === 'taken' && dose.taken_at
              ? t('today.takenAt', { time: fmtTime(dose.taken_at, locale) })
              : t(`today.${dose.status}`)}
          </p>
        </div>
      ))}

      {state.permission === 'view' && state.medicines && state.medicines.length > 0 && (
        <>
          <h2>{t('care.scheduleTitle')}</h2>
          {state.medicines.map((med) => (
            <div className={`card dose-card ${med.is_active ? '' : 'dose-done'}`} key={med.id}>
              <div>
                <p className="dose-name">{med.name}</p>
                <span className="dose-time">
                  🕐 {med.times.map((time) => fmtTime(time, locale)).join(' · ')}
                </span>
                {med.note && <p className="dose-note">{med.note}</p>}
                {med.end_date && (
                  <p className="dose-note">
                    {t('care.until', { date: fmtDate(med.end_date, locale) })}
                  </p>
                )}
              </div>
              {!med.is_active && <p className="status-word status-skipped">{t('meds.paused')}</p>}
            </div>
          ))}
        </>
      )}

      {state.permission === 'setup' && state.medicines && (
        <>
          <h2>{t('care.setupTitle')}</h2>
          <MedicinesManager
            medicines={state.medicines}
            onCreate={(p: MedicinePayload) => careApi(`/api/care/${token}/medicines`, 'POST', p)}
            onUpdate={(id, p) => careApi(`/api/care/${token}/medicines/${id}`, 'PUT', p)}
            onDelete={(id) => careApi(`/api/care/${token}/medicines/${id}`, 'DELETE')}
          />
        </>
      )}

      <h2>{t('care.historyTitle')}</h2>
      <button className="btn-quiet" onClick={() => setDays(days === 7 ? 30 : 7)}>
        {days === 7 ? t('history.show30') : t('history.show7')}
      </button>
      <HistoryLog doses={state.doses} />

      {state.setup?.connected && !state.setup.startToken && (
        <ConnectPhone shareToken={token} setup={state.setup} hasMedicines onChange={load} />
      )}
    </div>
  );
}
