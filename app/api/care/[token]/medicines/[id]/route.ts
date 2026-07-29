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

type Params = { params: Promise<{ token: string; id: string }> };

export async function PUT(req: NextRequest, { params }: Params) {
  const { token, id } = await params;
  const share = await shareFromToken(token);
  if (!share || share.permission !== 'setup') {
    return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  }
  const med = parseMedicine(await req.json().catch(() => ({})));
  if (!med) return NextResponse.json({ error: 'invalid medicine' }, { status: 400 });

  const rows = await sql`
    update medicines
    set name = ${med.name}, note = ${med.note}, times = ${med.times},
        start_date = ${med.startDate}, end_date = ${med.endDate}, is_active = ${med.isActive}
    where id = ${id} and profile_id = ${share.profile_id}
    returning id`;
  if (rows.length === 0) return NextResponse.json({ error: 'not found' }, { status: 404 });

  await sql`
    delete from doses where medicine_id = ${id} and status = 'pending' and scheduled_for > now()`;
  await materialiseDoses(share.profile_id);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const { token, id } = await params;
  const share = await shareFromToken(token);
  if (!share || share.permission !== 'setup') {
    return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  }
  const rows = await sql`
    delete from medicines where id = ${id} and profile_id = ${share.profile_id} returning id`;
  if (rows.length === 0) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json({ ok: true });
}
