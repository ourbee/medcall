/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppProvider } from '@/lib/client/store';
import AppShell from '@/components/AppShell';

export const metadata: Metadata = {
  title: 'MedCall',
  description: 'Reminds you about each medicine until you confirm it was taken.',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'MedCall', statusBarStyle: 'default' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#084c93',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
