/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { newShareToken } from '@/lib/ids';

export const dynamic = 'force-dynamic';

// The typed-code fallback. Entering a valid pairing code mints a share link of
// its own (labelled so on the patient's Manage links list), so every caregiver
// connection is visible and individually revocable.
export async function POST(req: NextRequest) {
  const ip = (req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim();

  const [{ n }] = await sql<{ n: number }[]>`
    select count(*)::int as n from pair_attempts
    where ip = ${ip} and created_at > now() - interval '15 minutes'`;
  if (n >= 20) {
    return NextResponse.json({ error: 'too many attempts, try later' }, { status: 429 });
  }
  await sql`insert into pair_attempts (ip) values (${ip})`;
  await sql`delete from pair_attempts where created_at < now() - interval '1 day'`;

  const body = await req.json().catch(() => ({}));
  const code = typeof body.code === 'string' ? body.code.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  if (code.length !== 6) return NextResponse.json({ error: 'invalid code' }, { status: 400 });

  const profiles = await sql<{ id: string }[]>`select id from profiles where pairing_code = ${code}`;
  if (profiles.length === 0) return NextResponse.json({ error: 'code not found' }, { status: 404 });

  const token = newShareToken();
  await sql`
    insert into share_links (profile_id, token, label, permission)
    values (${profiles[0].id}, ${token}, 'Paired by code', 'view')`;
  return NextResponse.json({ token });
}
