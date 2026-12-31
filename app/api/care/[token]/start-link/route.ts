/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { shareFromToken } from '@/lib/auth';
import { newShareToken } from '@/lib/ids';
import { START_LINK_DAYS } from '@/lib/config';

export const dynamic = 'force-dynamic';

// A fresh start link, for one that expired or for a new phone. Only for people
// set up by family: nobody can take over a profile its owner created. The
// current phone keeps working until the new link is actually used.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await shareFromToken(token);
  if (!share || share.permission !== 'setup') {
    return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  }
  const startToken = newShareToken();
  const rows = await sql`
    update profiles
    set start_token = ${startToken}, start_used_at = null,
        start_expires_at = now() + make_interval(days => ${START_LINK_DAYS})
    where id = ${share.profile_id} and managed
    returning id`;
  if (rows.length === 0) return NextResponse.json({ error: 'not managed' }, { status: 403 });
  return NextResponse.json({ startToken });
}
