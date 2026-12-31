/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useApp } from '@/lib/client/store';
import { useT, LOCALES, LOCALE_NAMES, type Locale } from '@/lib/client/i18n';

// For the family member: a name, a language, and on to the medicines.
export default function SetupPage() {
  const { ready, settings, saveFamilyLink } = useApp();
  const t = useT();
  const router = useRouter();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<Locale | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!ready) return <p className="muted">{t('common.loading')}</p>;
  const locale = picked ?? settings.locale;

  const create = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch('/api/managed', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ locale, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone }),
      });
      if (!res.ok) throw new Error('failed');
      const { shareToken } = await res.json();
      saveFamilyLink(shareToken, name.trim()); // the name stays on this phone
      router.replace(`/c/${shareToken}`);
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  return (
    <div className="stack">
      <h1>{t('setup.title')}</h1>
      <p>{t('setup.lead')}</p>
      <label htmlFor="setup-name">{t('setup.name')}</label>
      <input
        id="setup-name"
        type="text"
        value={name}
        placeholder={t('family.namePlaceholder')}
        onChange={(e) => setName(e.target.value)}
      />
      <p className="muted">{t('care.nameWhy')}</p>
      <label htmlFor="setup-lang">{t('setup.language')}</label>
      <select id="setup-lang" value={locale} onChange={(e) => setPicked(e.target.value as Locale)}>
        {LOCALES.map((loc) => (
          <option key={loc} value={loc}>
            {LOCALE_NAMES[loc]}
          </option>
        ))}
      </select>
      {failed && <p className="status-word status-missed">⚠️ {t('common.error')}</p>}
      <button className="btn-primary btn-huge" onClick={create} disabled={busy || !name.trim()}>
        {t('setup.next')}
      </button>
    </div>
  );
}
