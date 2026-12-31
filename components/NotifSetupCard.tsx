/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useEffect, useState } from 'react';
import { useT } from '@/lib/client/i18n';
import { isIOS, isStandalone, pushSupported, requestAndSubscribe } from '@/lib/client/push';

type Phase = 'hidden' | 'ios-install' | 'ask' | 'blocked' | 'on';

// Guides the user to working notifications. On iOS Safari the permission
// prompt fails unless the app is on the Home Screen, so that step comes first.
export default function NotifSetupCard({
  deviceToken,
  shareToken,
  title,
  body,
  buttonLabel,
}: {
  deviceToken?: string;
  shareToken?: string;
  title?: string;
  body?: string;
  buttonLabel?: string;
}) {
  const t = useT();
  const [phase, setPhase] = useState<Phase>('hidden');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!pushSupported()) {
      setPhase(isIOS() && !isStandalone() ? 'ios-install' : 'hidden');
      return;
    }
    if (Notification.permission === 'granted') setPhase('on');
    else if (Notification.permission === 'denied') setPhase('blocked');
    else if (isIOS() && !isStandalone()) setPhase('ios-install');
    else setPhase('ask');
  }, []);

  const enable = async () => {
    setFailed(false);
    const result = await requestAndSubscribe({ deviceToken, shareToken });
    if (result === 'granted') setPhase('on');
    else if (result === 'denied') setPhase('blocked');
    else setFailed(true);
  };

  if (phase === 'hidden' || phase === 'on') return null;

  if (phase === 'ios-install') {
    return (
      <div className="card card-notice">
        <h2 style={{ marginTop: 0 }}>{t('notif.iosInstall.title')}</h2>
        <p>{t('notif.iosInstall.body')}</p>
        <ol className="stack" style={{ paddingLeft: 24 }}>
          <li>{t('notif.iosInstall.step1')}</li>
          <li>{t('notif.iosInstall.step2')}</li>
          <li>{t('notif.iosInstall.step3')}</li>
        </ol>
      </div>
    );
  }

  if (phase === 'blocked') {
    return (
      <div className="card card-notice">
        <p>⚠️ {t('notif.blocked')}</p>
      </div>
    );
  }

  return (
    <div className="card card-notice">
      <h2 style={{ marginTop: 0 }}>{title ?? t('notif.enableTitle')}</h2>
      <p>{body ?? t('notif.enableBody')}</p>
      {failed && <p className="status-word status-missed">⚠️ {t('common.error')}</p>}
      <button className="btn-primary btn-block" onClick={enable}>
        🔔 {buttonLabel ?? t('notif.enableButton')}
      </button>
    </div>
  );
}
