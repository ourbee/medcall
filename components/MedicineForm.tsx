/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useState } from 'react';
import type { Medicine } from '@/lib/client/today';
import { useT } from '@/lib/client/i18n';

export type MedicinePayload = {
  name: string;
  note: string | null;
  times: string[];
  startDate: string;
  endDate: string | null;
  isActive: boolean;
};

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function MedicineForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: Medicine;
  onSave: (payload: MedicinePayload) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useT();
  const [name, setName] = useState(initial?.name ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [times, setTimes] = useState<string[]>(initial?.times?.length ? [...initial.times] : ['08:00']);
  const [ongoing, setOngoing] = useState(initial ? !initial.end_date : true);
  const [startDate, setStartDate] = useState(initial?.start_date?.slice(0, 10) ?? today());
  const [endDate, setEndDate] = useState(initial?.end_date?.slice(0, 10) ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const save = async () => {
    const cleanTimes = [...new Set(times.filter((x) => /^\d{2}:\d{2}$/.test(x)))].sort();
    if (!name.trim() || cleanTimes.length === 0) {
      setError(true);
      return;
    }
    setBusy(true);
    setError(false);
    try {
      await onSave({
        name: name.trim(),
        note: note.trim() || null,
        times: cleanTimes,
        startDate: ongoing ? today() : startDate,
        endDate: ongoing ? null : endDate || null,
        isActive: initial?.is_active ?? true,
      });
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <div className="card stack">
      <label htmlFor="med-name">{t('meds.name')}</label>
      <input
        id="med-name"
        type="text"
        value={name}
        placeholder={t('meds.namePlaceholder')}
        onChange={(e) => setName(e.target.value)}
      />

      <fieldset>
        <legend>{t('meds.times')}</legend>
        <div className="stack" style={{ padding: 8 }}>
          {times.map((time, i) => (
            <div className="row" key={i}>
              <input
                type="time"
                aria-label={`${t('meds.times')} ${i + 1}`}
                value={time}
                onChange={(e) => setTimes(times.map((x, j) => (j === i ? e.target.value : x)))}
              />
              {times.length > 1 && (
                <button
                  className="btn-quiet"
                  style={{ flex: 'none' }}
                  onClick={() => setTimes(times.filter((_, j) => j !== i))}
                >
                  ✕ {t('meds.removeTime')}
                </button>
              )}
            </div>
          ))}
          <button className="btn-quiet" onClick={() => setTimes([...times, '20:00'])}>
            + {t('meds.addTime')}
          </button>
        </div>
      </fieldset>

      <label htmlFor="med-note">{t('meds.note')}</label>
      <input
        id="med-note"
        type="text"
        value={note}
        placeholder={t('meds.notePlaceholder')}
        onChange={(e) => setNote(e.target.value)}
      />

      <fieldset>
        <legend>{t('meds.duration')}</legend>
        <label className="radio-row">
          <input type="radio" name="duration" checked={ongoing} onChange={() => setOngoing(true)} />
          {t('meds.ongoing')}
        </label>
        <label className="radio-row">
          <input type="radio" name="duration" checked={!ongoing} onChange={() => setOngoing(false)} />
          {t('meds.period')}
        </label>
        {!ongoing && (
          <div className="stack" style={{ padding: 8 }}>
            <label htmlFor="med-start">{t('meds.startDate')}</label>
            <input id="med-start" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <label htmlFor="med-end">{t('meds.endDate')}</label>
            <input id="med-end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        )}
      </fieldset>

      {error && <p className="status-word status-missed">⚠️ {t('common.error')}</p>}

      <button className="btn-primary btn-block" onClick={save} disabled={busy}>
        {t('meds.save')}
      </button>
      <button className="btn-quiet btn-block" onClick={onCancel} disabled={busy}>
        {t('meds.cancel')}
      </button>
    </div>
  );
}
