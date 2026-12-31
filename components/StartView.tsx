/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useEffect, useState } from 'react';
import { useApp } from '@/lib/client/store';
import { useT, type Locale } from '@/lib/client/i18n';
import { wasSentFromHere } from '@/lib/client/sent';
import { isIOS, isStandalone } from '@/lib/client/push';

// What a parent sees on opening the link their family sent: one button.
export default function StartView({ token, locale }: { token: string; locale: Locale | null }) {
  const { ready, device, claimStart, updateSettings } = useApp();
  const t = useT();
  const [state, setState] = useState<'idle' | 'busy' | 'used' | 'offline'>('idle');
  const [needsInstall, setNeedsInstall] = useState(false);
  const mine = device?.startToken === token;

  useEffect(() => {
    if (!ready) return;
    // A full load, so the page picks up the normal app manifest.
    if (mine) window.location.replace('/');
    else if (!device && locale && !wasSentFromHere(token)) updateSettings({ locale });
    setNeedsInstall(isIOS() && !isStandalone());
  }, [ready, mine, device, locale, updateSettings]);

  if (!ready || mine) return <p className="muted">{t('common.loading')}</p>;

  // Not their phone, most likely the sender trying out their own link.
  if (device || wasSentFromHere(token)) {
    return (
      <div className="stack">
        <h1>{t('start.title')}</h1>
        <div className="card card-notice">
          <p style={{ margin: 0 }}>⚠️ {t('start.inUse')}</p>
        </div>
      </div>
    );
  }

  const start = async () => {
    setState('busy');
    const result = await claimStart(token);
    if (result === 'ok') window.location.replace('/');
    else setState(result);
  };

  return (
    <div className="stack">
      <h1>{t('start.title')}</h1>
      <p>{t('start.lead')}</p>

      {needsInstall ? (
        <div className="card card-notice">
          <p>{t('notif.iosInstall.body')}</p>
          <ol className="stack" style={{ paddingLeft: 24 }}>
            <li>{t('notif.iosInstall.step1')}</li>
            <li>{t('notif.iosInstall.step2')}</li>
            <li>{t('start.iosOpen')}</li>
          </ol>
        </div>
      ) : (
        <>
          {state === 'used' && <p className="status-word status-missed">⚠️ {t('start.used')}</p>}
          {state === 'offline' && <p className="status-word status-missed">⚠️ {t('start.offline')}</p>}
          <button className="btn-primary btn-huge" onClick={start} disabled={state === 'busy' || state === 'used'}>
            {state === 'busy' ? t('welcome.starting') : t('start.button')}
          </button>
        </>
      )}

      <p className="muted">{t('start.disclaimer')}</p>
    </div>
  );
}
