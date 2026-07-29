/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { profileFromRequest } from '@/lib/auth';
import { newPairingCode } from '@/lib/ids';

export const dynamic = 'force-dynamic';

// Invalidates the typed-code route only. Links already created keep working.
export async function POST(req: NextRequest) {
  const profile = await profileFromRequest(req);
  if (!profile) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = newPairingCode();
    try {
      await sql`update profiles set pairing_code = ${code} where id = ${profile.id}`;
      return NextResponse.json({ pairingCode: code });
    } catch {
      // collision; retry
    }
  }
  return NextResponse.json({ error: 'could not regenerate' }, { status: 500 });
}
