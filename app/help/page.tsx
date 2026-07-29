/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useT } from '@/lib/client/i18n';

export default function HelpPage() {
  const t = useT();
  return (
    <div className="stack">
      <h1>{t('help.title')}</h1>
      <p>{t('help.what')}</p>

      <h2>🤖 {t('help.androidTitle')}</h2>
      <p>{t('help.android')}</p>

      <h2>🍎 {t('help.iosTitle')}</h2>
      <ul className="stack" style={{ paddingLeft: 24 }}>
        <li>{t('help.ios1')}</li>
        <li>{t('help.ios2')}</li>
        <li>{t('help.ios3')}</li>
      </ul>

      <h2>👪 {t('help.linksTitle')}</h2>
      <ul className="stack" style={{ paddingLeft: 24 }}>
        <li>{t('help.links1')}</li>
        <li>{t('help.links2')}</li>
        <li>{t('help.links3')}</li>
      </ul>

      <h2>⚠️ {t('help.disclaimerTitle')}</h2>
      <p>{t('welcome.disclaimer')}</p>
      <p className="muted">{t('help.openSource')}</p>
    </div>
  );
}
