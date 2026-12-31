/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { profileFromRequest, shareFromToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

// Saves (or refreshes) a browser push subscription.
// Patients authenticate with the device token; caregivers with their share
// token — a caregiver subscription is tied to that link and dies with it.
// The same phone holds one row per person: its owner, and each parent it follows.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const sub = body.subscription;
  if (
    !sub ||
    typeof sub.endpoint !== 'string' ||
    typeof sub.keys?.p256dh !== 'string' ||
    typeof sub.keys?.auth !== 'string'
  ) {
    return NextResponse.json({ error: 'invalid subscription' }, { status: 400 });
  }

  let profileId: string | null = null;
  let role: 'patient' | 'caregiver' = 'patient';
  let shareLinkId: string | null = null;

  const profile = typeof body.shareToken === 'string' ? null : await profileFromRequest(req);
  if (profile) {
    profileId = profile.id;
  } else if (typeof body.shareToken === 'string') {
    const share = await shareFromToken(body.shareToken);
    if (!share) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
    profileId = share.profile_id;
    role = 'caregiver';
    shareLinkId = share.id;
  } else {
    return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  }

  await sql`
    insert into push_subscriptions (profile_id, role, share_link_id, endpoint, p256dh, auth)
    values (${profileId}, ${role}, ${shareLinkId}, ${sub.endpoint}, ${sub.keys.p256dh}, ${sub.keys.auth})
    on conflict (endpoint, profile_id, role) do update
    set share_link_id = ${shareLinkId},
        p256dh = ${sub.keys.p256dh}, auth = ${sub.keys.auth}, failed_count = 0`;
  return NextResponse.json({ ok: true });
}

// A caregiver phone stops following one person. Its other subscriptions stay.
export async function DELETE(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  if (typeof body.shareToken !== 'string' || typeof body.endpoint !== 'string') {
    return NextResponse.json({ error: 'invalid' }, { status: 400 });
  }
  await sql`
    delete from push_subscriptions ps using share_links sl
    where sl.id = ps.share_link_id and sl.token = ${body.shareToken}
      and ps.role = 'caregiver' and ps.endpoint = ${body.endpoint}`;
  return NextResponse.json({ ok: true });
}
