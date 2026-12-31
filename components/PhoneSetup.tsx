/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { useT } from '@/lib/client/i18n';
import { canInstall, install, onInstallChange } from '@/lib/client/install';
import { isStandalone } from '@/lib/client/push';
import NotifSetupCard from './NotifSetupCard';

// The parent's phone, one step at a time: put MedCall on the Home Screen, then
// turn on reminders from there. Shows nothing once both are done.
export default function PhoneSetup({ deviceToken }: { deviceToken: string }) {
  const t = useT();
  const offered = useSyncExternalStore(onInstallChange, canInstall, () => false);
  const [step, setStep] = useState<'checking' | 'install' | 'installed' | 'reminders'>('checking');

  useEffect(() => {
    const done = isStandalone() || ('Notification' in window && Notification.permission === 'granted');
    setStep(done ? 'reminders' : 'install');
  }, []);

  if (step === 'checking') return null;
  if (step === 'reminders') return <NotifSetupCard deviceToken={deviceToken} />;
  if (step === 'installed') {
    return (
      <div className="card card-notice">
        <h2 style={{ marginTop: 0 }}>✓ {t('install.doneTitle')}</h2>
        <p>{t('install.doneBody')}</p>
      </div>
    );
  }
  return (
    <div className="card card-notice stack">
      <h2 style={{ marginTop: 0 }}>{t('install.title')}</h2>
      {offered ? (
        <button
          className="btn-primary btn-huge"
          onClick={async () => {
            if (await install()) setStep('installed');
          }}
        >
          📲 {t('install.button')}
        </button>
      ) : (
        <p>{t('install.manual')}</p>
      )}
      <button className="btn-quiet btn-block" onClick={() => setStep('reminders')}>
        {t('install.skip')}
      </button>
    </div>
  );
}
