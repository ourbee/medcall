/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useEffect } from 'react';
import { useApp } from '@/lib/client/store';
import { useT } from '@/lib/client/i18n';
import MedicinesManager from '@/components/MedicinesManager';
import type { MedicinePayload } from '@/components/MedicineForm';

export default function MedicinesPage() {
  const { ready, device, serverState, sync, api, online } = useApp();
  const t = useT();

  useEffect(() => {
    if (device) void sync();
  }, [device, sync]);

  if (!ready || !device) return <p className="muted">{t('common.loading')}</p>;

  const create = async (payload: MedicinePayload) => {
    const res = await api('/api/medicines', { method: 'POST', body: JSON.stringify(payload) });
    if (!res.ok) throw new Error('create failed');
    await sync();
  };
  const update = async (id: string, payload: MedicinePayload) => {
    const res = await api(`/api/medicines/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
    if (!res.ok) throw new Error('update failed');
    await sync();
  };
  const remove = async (id: string) => {
    await api(`/api/medicines/${id}`, { method: 'DELETE' });
    await sync();
  };

  return (
    <div>
      <h1>{t('meds.title')}</h1>
      {!online && <p className="status-word status-missed">📴 {t('meds.needOnline')}</p>}
      <MedicinesManager
        medicines={serverState?.medicines ?? []}
        onCreate={create}
        onUpdate={update}
        onDelete={remove}
      />
    </div>
  );
}
