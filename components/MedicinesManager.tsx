/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useState } from 'react';
import type { Medicine } from '@/lib/client/today';
import { useT, useLocale } from '@/lib/client/i18n';
import { fmtTime } from '@/lib/client/fmt';
import MedicineForm, { type MedicinePayload } from './MedicineForm';

// Add / edit / pause / remove medicines. Used by the patient's Medicines tab
// and, unchanged, by a caregiver link that has setup rights.
export default function MedicinesManager({
  medicines,
  onCreate,
  onUpdate,
  onDelete,
}: {
  medicines: Medicine[];
  onCreate: (payload: MedicinePayload) => Promise<void>;
  onUpdate: (id: string, payload: MedicinePayload) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const t = useT();
  const locale = useLocale();
  const [mode, setMode] = useState<'list' | 'add' | string>('list'); // string = editing that id
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  if (mode === 'add') {
    return (
      <MedicineForm
        onSave={async (payload) => {
          await onCreate(payload);
          setMode('list');
        }}
        onCancel={() => setMode('list')}
      />
    );
  }

  const editing = medicines.find((m) => m.id === mode);
  if (editing) {
    return (
      <MedicineForm
        initial={editing}
        onSave={async (payload) => {
          await onUpdate(editing.id, payload);
          setMode('list');
        }}
        onCancel={() => setMode('list')}
      />
    );
  }

  const togglePause = (med: Medicine) =>
    onUpdate(med.id, {
      name: med.name,
      note: med.note,
      times: med.times,
      startDate: med.start_date.slice(0, 10),
      endDate: med.end_date ? med.end_date.slice(0, 10) : null,
      isActive: !med.is_active,
    });

  return (
    <div>
      <button className="btn-primary btn-block" onClick={() => setMode('add')}>
        + {t('meds.add')}
      </button>

      {medicines.length === 0 && <p className="muted">{t('meds.empty')}</p>}

      {medicines.map((med) => (
        <div className="card stack" key={med.id}>
          <div>
            <p className="dose-name">
              {med.name}
              {!med.is_active && (
                <span className="status-word status-skipped"> — ⏸ {t('meds.paused')}</span>
              )}
            </p>
            <p className="dose-note">
              {t('meds.timesSummary', { times: med.times.map((x) => fmtTime(x, locale)).join(', ') })}
            </p>
            {med.note && <p className="dose-note">{med.note}</p>}
          </div>
          <div className="row">
            <button onClick={() => setMode(med.id)}>✏️ {t('meds.edit')}</button>
            <button onClick={() => togglePause(med)}>
              {med.is_active ? <>⏸ {t('meds.pause')}</> : <>▶️ {t('meds.resume')}</>}
            </button>
          </div>
          {confirmDelete === med.id ? (
            <button
              className="btn-danger-solid btn-block"
              onClick={() => {
                setConfirmDelete(null);
                void onDelete(med.id);
              }}
            >
              🗑 {t('meds.deleteConfirm')}
            </button>
          ) : (
            <button className="btn-danger btn-block" onClick={() => setConfirmDelete(med.id)}>
              🗑 {t('meds.delete')}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
