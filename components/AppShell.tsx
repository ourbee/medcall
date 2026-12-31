/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { useEffect, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useApp } from '@/lib/client/store';
import { useT } from '@/lib/client/i18n';
import '@/lib/client/install'; // must listen before the browser offers to install
import { NOTIF_GRANTED, registerSW, subscribeAll } from '@/lib/client/push';

// Wraps every page: registers the service worker, silently repairs the push
// subscription on each launch, and shows the bottom navigation on patient pages.
export default function AppShell({ children }: { children: ReactNode }) {
  const { device, ready, family } = useApp();
  const t = useT();
  const pathname = usePathname();

  useEffect(() => {
    void registerSW();
  }, []);

  // An installed app can stay open for weeks, so repair on every return to it,
  // not only on a cold start. Covers the owner and every parent followed here.
  useEffect(() => {
    if (!ready) return;
    const repair = () => {
      if (document.visibilityState !== 'visible') return;
      void subscribeAll(device?.deviceToken, family.map((f) => f.token));
    };
    repair();
    document.addEventListener('visibilitychange', repair);
    window.addEventListener(NOTIF_GRANTED, repair);
    return () => {
      document.removeEventListener('visibilitychange', repair);
      window.removeEventListener(NOTIF_GRANTED, repair);
    };
  }, [ready, device, family]);

  // If this phone has its own profile, the nav stays visible everywhere — even
  // on a family member's care page — so one person can take their own medicines
  // AND keep an eye on a parent's. Link-only caregivers (no profile) get the
  // bare care page, installable via its own manifest, exactly as before.
  // Someone set up by family gets one screen and no tabs. The tabs return only on
  // the pages reached through the settings at the bottom of that screen.
  const oneScreen =
    device?.managed && (pathname === '/' || pathname.startsWith('/confirm') || pathname.startsWith('/start'));
  const showNav = ready && device !== null && !oneScreen;

  const tabs = [
    { href: '/', icon: '☀️', label: t('nav.today') },
    { href: '/medicines', icon: '💊', label: t('nav.medicines') },
    { href: '/history', icon: '📖', label: t('nav.history') },
    { href: '/more', icon: '⚙️', label: t('nav.more') },
  ];

  return (
    <>
      <main className="app-main">
        {children}
        <p className="footer-credit">
          {t('credit')}{' '}
          <a href="https://github.com/ourbee" target="_blank" rel="noopener noreferrer">
            Ritwik Balo
          </a>
        </p>
        <p className="footer-copyright">© 2026 Ritwik Balo. All rights reserved.</p>
      </main>
      {showNav && (
        <nav className="bottom-nav" aria-label={t('appName')}>
          {tabs.map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={pathname === tab.href ? 'page' : undefined}
            >
              <span className="nav-icon" aria-hidden="true">
                {tab.icon}
              </span>
              <span>{tab.label}</span>
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}
