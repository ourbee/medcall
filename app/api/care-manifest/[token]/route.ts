/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// A per-link web app manifest, so the caregiver view installs to their Home
// Screen as its own app, opening straight onto their link.
export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const safe = token.replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  return NextResponse.json(
    {
      name: 'MedCall Family',
      short_name: 'MedCall Family',
      id: `/c/${safe}`,
      start_url: `/c/${safe}`,
      scope: `/c/${safe}`,
      display: 'standalone',
      background_color: '#ffffff',
      theme_color: '#0b5cad',
      icons: [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    },
    { headers: { 'content-type': 'application/manifest+json' } }
  );
}
