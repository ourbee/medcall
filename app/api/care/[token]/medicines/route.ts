/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { shareFromToken } from '@/lib/auth';
import { parseMedicine } from '@/lib/validate';
import { materialiseDoses } from '@/lib/engine';

export const dynamic = 'force-dynamic';

// A link with setup rights may manage the medicine list. It may never mark a
// dose taken — that action is the patient's alone.
export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await shareFromToken(token);
  if (!share || share.permission !== 'setup') {
    return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  }
  const med = parseMedicine(await req.json().catch(() => ({})));
  if (!med) return NextResponse.json({ error: 'invalid medicine' }, { status: 400 });

  const rows = await sql<{ id: string }[]>`
    insert into medicines (profile_id, name, note, times, start_date, end_date, is_active)
    values (${share.profile_id}, ${med.name}, ${med.note}, ${med.times}, ${med.startDate}, ${med.endDate}, ${med.isActive})
    returning id`;
  await materialiseDoses(share.profile_id);
  return NextResponse.json({ id: rows[0].id });
}
