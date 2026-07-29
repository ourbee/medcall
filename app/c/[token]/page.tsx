/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import type { Metadata } from 'next';
import CareView from '@/components/CareView';

type Props = { params: Promise<{ token: string }> };

// Server wrapper so this page carries its own web-app manifest: the caregiver
// installs "MedCall Family" opening straight onto their link.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const safe = token.replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  return {
    title: 'MedCall Family',
    manifest: `/api/care-manifest/${safe}`,
    appleWebApp: { capable: true, title: 'MedCall Family', statusBarStyle: 'default' },
  };
}

export default async function CarePage({ params }: Props) {
  const { token } = await params;
  return <CareView token={token} />;
}
