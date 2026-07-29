/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { shareFromToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Read-only state for a caregiver. Contains no name and no identifying detail —
// only medicine names, times, and dose outcomes.
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await shareFromToken(token);
  if (!share) return NextResponse.json({ error: 'revoked' }, { status: 404 });

  const days = Math.min(Math.max(parseInt(req.nextUrl.searchParams.get('days') ?? '7', 10) || 7, 1), 90);

  const [profile] = await sql<{ timezone: string; locale: string }[]>`
    select timezone, locale from profiles where id = ${share.profile_id}`;

  const doses = await sql`
    select d.id, d.medicine_id, d.scheduled_for, d.status, d.taken_at, m.name, m.note
    from doses d join medicines m on m.id = d.medicine_id
    where d.profile_id = ${share.profile_id}
      and d.scheduled_for between now() - make_interval(days => ${days}) and now() + interval '24 hours'
    order by d.scheduled_for`;

  // Every caregiver sees the schedule; only 'setup' links may edit it.
  const medicines = await sql`
    select id, name, note, times, start_date::text, end_date::text, is_active, created_at
    from medicines where profile_id = ${share.profile_id} order by created_at`;

  return NextResponse.json({
    permission: share.permission,
    timezone: profile?.timezone ?? 'Asia/Kolkata',
    doses,
    medicines,
  });
}
