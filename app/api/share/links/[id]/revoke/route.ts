/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { profileFromRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Kills one link immediately. Its push subscriptions go with it, so a revoked
// caregiver stops receiving alerts as well as losing the page.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const profile = await profileFromRequest(req);
  if (!profile) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const { id } = await params;
  const rows = await sql`
    update share_links set revoked_at = now()
    where id = ${id} and profile_id = ${profile.id} and revoked_at is null
    returning id`;
  if (rows.length === 0) return NextResponse.json({ error: 'not found' }, { status: 404 });
  await sql`delete from push_subscriptions where share_link_id = ${id}`;
  return NextResponse.json({ ok: true });
}
