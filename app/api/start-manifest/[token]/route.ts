/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// On an iPhone the Home Screen app cannot see what Safari stored, so it must
// open on the start link itself and connect from there. Same id as the normal
// app: this is MedCall, only with a different first page.
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const safe = (await params).token.replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  const lang = req.nextUrl.searchParams.get('l') ?? '';
  const query = ['en', 'hi', 'bn'].includes(lang) ? `?l=${lang}` : '';
  return NextResponse.json(
    {
      name: 'MedCall',
      short_name: 'MedCall',
      id: '/',
      start_url: `/start/${safe}${query}`,
      scope: '/',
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
