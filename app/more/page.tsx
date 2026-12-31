/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/client/store';
import { useT, LOCALES, LOCALE_NAMES, type Locale } from '@/lib/client/i18n';
import type { MedicinePayload } from '@/components/MedicineForm';
import FamilyList from '@/components/FamilyList';

export default function MorePage() {
  const { ready, device, settings, updateSettings, serverState, sync, api, deleteEverything } = useApp();
  const t = useT();
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [importCount, setImportCount] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  if (!ready || !device) return <p className="muted">{t('common.loading')}</p>;

  const exportData = async () => {
    const fresh = (await sync(90)) ?? serverState;
    const blob = new Blob(
      [JSON.stringify({ app: 'MedCall', exportedAt: new Date().toISOString(), ...fresh }, null, 2)],
      { type: 'application/json' }
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `medcall-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const importData = async (file: File) => {
    try {
      const data = JSON.parse(await file.text());
      const meds = Array.isArray(data.medicines) ? data.medicines : [];
      let count = 0;
      for (const med of meds) {
        const payload: MedicinePayload = {
          name: String(med.name ?? ''),
          note: med.note ? String(med.note) : null,
          times: Array.isArray(med.times) ? med.times : [],
          startDate: String(med.start_date ?? med.startDate ?? '').slice(0, 10),
          endDate: med.end_date ?? med.endDate ?? null,
          isActive: med.is_active ?? med.isActive ?? true,
        };
        const res = await api('/api/medicines', { method: 'POST', body: JSON.stringify(payload) });
        if (res.ok) count++;
      }
      setImportCount(count);
      await sync();
    } catch {
      setImportCount(0);
    }
  };

  const nuke = async () => {
    if (await deleteEverything()) router.push('/');
  };

  return (
    <div className="stack">
      <h1>{t('more.title')}</h1>

      <Link href="/share" className="btn btn-primary btn-block" style={{ textAlign: 'center', textDecoration: 'none', paddingTop: 18 }}>
        👪 {t('more.share')}
      </Link>

      <h2>{t('family.title')}</h2>
      <p className="muted">{t('family.lead')}</p>
      <FamilyList showEmpty />
      <Link href="/setup" className="btn btn-block" style={{ textAlign: 'center', textDecoration: 'none', paddingTop: 18 }}>
        📱 {t('setup.open')}
      </Link>
      <Link href="/pair" className="btn btn-block" style={{ textAlign: 'center', textDecoration: 'none', paddingTop: 18 }}>
        🔢 {t('family.addByCode')}
      </Link>

      <label htmlFor="text-size">{t('more.textSize')}</label>
      <select
        id="text-size"
        value={settings.textScale}
        onChange={(e) => updateSettings({ textScale: e.target.value as typeof settings.textScale })}
      >
        <option value="normal">{t('more.textSize.normal')}</option>
        <option value="large">{t('more.textSize.large')}</option>
        <option value="xlarge">{t('more.textSize.xlarge')}</option>
      </select>

      <label htmlFor="lang">{t('more.language')}</label>
      <select
        id="lang"
        value={settings.locale}
        onChange={(e) => updateSettings({ locale: e.target.value as Locale })}
      >
        {LOCALES.map((loc) => (
          <option key={loc} value={loc}>
            {LOCALE_NAMES[loc]}
          </option>
        ))}
      </select>

      <Link href="/help" className="btn btn-block" style={{ textAlign: 'center', textDecoration: 'none', paddingTop: 18 }}>
        ❓ {t('more.help')}
      </Link>

      <button className="btn-block" onClick={exportData}>
        ⬇️ {t('more.export')}
      </button>

      <button className="btn-block" onClick={() => fileInput.current?.click()}>
        ⬆️ {t('more.import')}
      </button>
      <input
        ref={fileInput}
        type="file"
        accept="application/json"
        className="visually-hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => e.target.files?.[0] && importData(e.target.files[0])}
      />
      {importCount !== null && (
        <p className="status-word status-taken">✓ {t('more.importDone', { count: importCount })}</p>
      )}

      {confirmDelete ? (
        <button className="btn-danger-solid btn-block" onClick={nuke}>
          🗑 {t('more.deleteConfirm')}
        </button>
      ) : (
        <button className="btn-danger btn-block" onClick={() => setConfirmDelete(true)}>
          🗑 {t('more.deleteEverything')}
        </button>
      )}
    </div>
  );
}
