/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useApp } from '@/lib/client/store';
import { useT, LOCALES, LOCALE_NAMES, type Locale } from '@/lib/client/i18n';
import FamilyList from '@/components/FamilyList';

// First run: plain-language disclaimer, the privacy position, language choice,
// one button. No carousel, no account, no questions.
export default function Welcome() {
  const { createProfile, updateSettings, settings, family } = useApp();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const start = async () => {
    setBusy(true);
    setFailed(false);
    const ok = await createProfile(settings.locale);
    if (!ok) {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <h1>{t('welcome.title')}</h1>
      <p>{t('welcome.lead')}</p>

      <div className="card card-notice">
        <p style={{ margin: 0 }}>⚠️ {t('welcome.disclaimer')}</p>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>{t('welcome.privacyTitle')}</h2>
        <ul className="stack" style={{ paddingLeft: 24, margin: 0 }}>
          <li>{t('welcome.privacy1')}</li>
          <li>{t('welcome.privacy2')}</li>
          <li>{t('welcome.privacy3')}</li>
          <li>{t('welcome.privacy4')}</li>
        </ul>
      </div>

      <label htmlFor="welcome-lang">{t('welcome.language')}</label>
      <select
        id="welcome-lang"
        value={settings.locale}
        onChange={(e) => updateSettings({ locale: e.target.value as Locale })}
      >
        {LOCALES.map((loc) => (
          <option key={loc} value={loc}>
            {LOCALE_NAMES[loc]}
          </option>
        ))}
      </select>

      {failed && <p className="status-word status-missed">⚠️ {t('welcome.offline')}</p>}

      <button className="btn-primary btn-huge" onClick={start} disabled={busy}>
        {busy ? t('welcome.starting') : t('welcome.start')}
      </button>

      <Link href="/setup" className="btn btn-block" style={{ textAlign: 'center', textDecoration: 'none', paddingTop: 18 }}>
        📱 {t('setup.open')}
      </Link>

      <Link href="/pair" className="btn btn-block" style={{ textAlign: 'center', textDecoration: 'none', paddingTop: 18 }}>
        {t('welcome.haveCode')}
      </Link>

      {family.length > 0 && (
        <>
          <h2>{t('family.title')}</h2>
          <FamilyList />
        </>
      )}
    </div>
  );
}
