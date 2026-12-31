/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { profileFromRequest } from '@/lib/auth';
import { materialiseDoses } from '@/lib/engine';

export const dynamic = 'force-dynamic';

// The patient's full state: medicines, doses (recent history + next 24h),
// pairing code. The phone caches this for offline display.
export async function GET(req: NextRequest) {
  const profile = await profileFromRequest(req);
  if (!profile) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });

  const days = Math.min(Math.max(parseInt(req.nextUrl.searchParams.get('days') ?? '7', 10) || 7, 1), 90);

  // Usually a no-op; keeps the list complete even if the scheduler has been down.
  await materialiseDoses(profile.id);

  const medicines = await sql`
    select id, name, note, times, start_date::text, end_date::text, is_active, created_at
    from medicines where profile_id = ${profile.id} and removed_at is null order by created_at`;

  const doses = await sql`
    select d.id, d.medicine_id, d.scheduled_for, d.status, d.taken_at, m.name, m.note
    from doses d join medicines m on m.id = d.medicine_id
    where d.profile_id = ${profile.id}
      and d.scheduled_for between now() - make_interval(days => ${days}) and now() + interval '24 hours'
    order by d.scheduled_for`;

  return NextResponse.json({
    timezone: profile.timezone,
    locale: profile.locale,
    pairingCode: profile.pairing_code,
    medicines,
    doses,
  });
}
