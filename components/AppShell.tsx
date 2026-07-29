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
import { ensureSubscribed, registerSW } from '@/lib/client/push';

// Wraps every page: registers the service worker, silently repairs the push
// subscription on each launch, and shows the bottom navigation on patient pages.
export default function AppShell({ children }: { children: ReactNode }) {
  const { device, ready } = useApp();
  const t = useT();
  const pathname = usePathname();

  useEffect(() => {
    void registerSW();
  }, []);

  useEffect(() => {
    if (device) void ensureSubscribed({ deviceToken: device.deviceToken });
  }, [device]);

  // If this phone has its own profile, the nav stays visible everywhere — even
  // on a family member's care page — so one person can take their own medicines
  // AND keep an eye on a parent's. Link-only caregivers (no profile) get the
  // bare care page, installable via its own manifest, exactly as before.
  const showNav = ready && device !== null;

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
