/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { profileFromRequest } from '@/lib/auth';
import { newShareToken } from '@/lib/ids';

export const dynamic = 'force-dynamic';

// Manage links: every link, live and revoked, newest first.
export async function GET(req: NextRequest) {
  const profile = await profileFromRequest(req);
  if (!profile) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const links = await sql`
    select id, token, label, permission, created_at, revoked_at, last_accessed_at
    from share_links where profile_id = ${profile.id}
    order by created_at desc`;
  return NextResponse.json({ links });
}

// Create a link. Setup rights are an explicit per-link choice, never a default.
export async function POST(req: NextRequest) {
  const profile = await profileFromRequest(req);
  if (!profile) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const label = typeof body.label === 'string' && body.label.trim() ? body.label.trim().slice(0, 60) : null;
  const permission = body.permission === 'setup' ? 'setup' : 'view';
  const token = newShareToken();
  const rows = await sql<{ id: string }[]>`
    insert into share_links (profile_id, token, label, permission)
    values (${profile.id}, ${token}, ${label}, ${permission})
    returning id`;
  return NextResponse.json({ id: rows[0].id, token, label, permission });
}
