/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@/lib/client/i18n';

// The typed-code fallback: enter the six-character code, land on the same
// caregiver view a shared link opens. A scanned QR arrives as ?code=ABC123
// and pre-fills the box — one tap left.
export default function PairPage() {
  const t = useT();
  const router = useRouter();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const fromQr = new URLSearchParams(window.location.search).get('code');
    if (fromQr) setCode(fromQr.toUpperCase().slice(0, 6));
  }, []);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/share/pair', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code: code.trim() }),
      });
      if (res.ok) {
        const { token } = await res.json();
        router.push(`/c/${token}`);
        return;
      }
      setError(res.status === 429 ? t('pair.error.tooMany') : t('pair.error.notFound'));
    } catch {
      setError(t('pair.error.network'));
    }
    setBusy(false);
  };

  return (
    <div className="stack">
      <h1>{t('pair.title')}</h1>
      <p>{t('pair.lead')}</p>
      <label htmlFor="pair-code" className="visually-hidden">
        {t('pair.title')}
      </label>
      <input
        id="pair-code"
        type="text"
        autoCapitalize="characters"
        autoComplete="off"
        maxLength={6}
        placeholder={t('pair.placeholder')}
        style={{ textTransform: 'uppercase', letterSpacing: '0.3em', textAlign: 'center', fontSize: 'var(--fs-huge)' }}
        value={code}
        onChange={(e) => setCode(e.target.value.toUpperCase())}
      />
      {error && <p className="status-word status-missed">⚠️ {error}</p>}
      <button className="btn-primary btn-huge" onClick={submit} disabled={busy || code.trim().length !== 6}>
        {t('pair.submit')}
      </button>
    </div>
  );
}
