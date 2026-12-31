/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/lib/client/store';
import { useT, LOCALES, LOCALE_NAMES, type Locale } from '@/lib/client/i18n';

// Folded away at the bottom of the one-screen view: only what a parent may want,
// and nothing here can change a medicine.
export default function SimpleSettings() {
  const { settings, updateSettings } = useApp();
  const t = useT();
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button className="btn-quiet btn-block" style={{ marginTop: 40 }} onClick={() => setOpen(true)}>
        {t('simple.settings')}
      </button>
    );
  }
  return (
    <div className="card" style={{ marginTop: 40 }}>
      <label htmlFor="simple-size">{t('more.textSize')}</label>
      <select
        id="simple-size"
        value={settings.textScale}
        onChange={(e) => updateSettings({ textScale: e.target.value as typeof settings.textScale })}
      >
        <option value="normal">{t('more.textSize.normal')}</option>
        <option value="large">{t('more.textSize.large')}</option>
        <option value="xlarge">{t('more.textSize.xlarge')}</option>
      </select>
      <label htmlFor="simple-lang">{t('more.language')}</label>
      <select
        id="simple-lang"
        value={settings.locale}
        onChange={(e) => updateSettings({ locale: e.target.value as Locale })}
      >
        {LOCALES.map((loc) => (
          <option key={loc} value={loc}>
            {LOCALE_NAMES[loc]}
          </option>
        ))}
      </select>
      <p>
        <Link href="/more">{t('simple.all')}</Link>
      </p>
      <button className="btn-block" onClick={() => setOpen(false)}>
        {t('common.close')}
      </button>
    </div>
  );
}
