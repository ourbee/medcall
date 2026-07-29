/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { profileFromRequest } from '@/lib/auth';
import { parseMedicine } from '@/lib/validate';
import { materialiseDoses } from '@/lib/engine';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const profile = await profileFromRequest(req);
  if (!profile) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const med = parseMedicine(await req.json().catch(() => ({})));
  if (!med) return NextResponse.json({ error: 'invalid medicine' }, { status: 400 });

  const rows = await sql<{ id: string }[]>`
    insert into medicines (profile_id, name, note, times, start_date, end_date, is_active)
    values (${profile.id}, ${med.name}, ${med.note}, ${med.times}, ${med.startDate}, ${med.endDate}, ${med.isActive})
    returning id`;
  // Generate today's dose rows straight away so the Today list updates instantly.
  await materialiseDoses(profile.id);
  return NextResponse.json({ id: rows[0].id });
}
