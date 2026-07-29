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

type Params = { params: Promise<{ id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  const profile = await profileFromRequest(req);
  if (!profile) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const { id } = await params;
  const med = parseMedicine(await req.json().catch(() => ({})));
  if (!med) return NextResponse.json({ error: 'invalid medicine' }, { status: 400 });

  const rows = await sql`
    update medicines
    set name = ${med.name}, note = ${med.note}, times = ${med.times},
        start_date = ${med.startDate}, end_date = ${med.endDate}, is_active = ${med.isActive}
    where id = ${id} and profile_id = ${profile.id}
    returning id`;
  if (rows.length === 0) return NextResponse.json({ error: 'not found' }, { status: 404 });

  // Future pending doses no longer on the schedule are removed; new times materialise.
  await sql`
    delete from doses where medicine_id = ${id} and status = 'pending' and scheduled_for > now()`;
  await materialiseDoses(profile.id);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const profile = await profileFromRequest(req);
  if (!profile) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const { id } = await params;
  const rows = await sql`
    delete from medicines where id = ${id} and profile_id = ${profile.id} returning id`;
  if (rows.length === 0) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
