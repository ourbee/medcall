/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { isValidTimezone } from '@/lib/validate';
import { materialiseDoses } from '@/lib/engine';

export const dynamic = 'force-dynamic';

type Row = { id: string; pairing_code: string; timezone: string; locale: string };

// Connects a phone using its one-time start link. The phone makes up its own
// secret token and keeps it before asking, so if the reply is lost it can simply
// ask again: the same phone always succeeds, any other phone is refused.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { startToken, deviceToken } = body;
  if (typeof startToken !== 'string' || !/^[A-Za-z0-9]{24}$/.test(startToken)) {
    return NextResponse.json({ error: 'invalid link' }, { status: 404 });
  }
  if (typeof deviceToken !== 'string' || !/^[A-Za-z0-9]{32}$/.test(deviceToken)) {
    return NextResponse.json({ error: 'invalid token' }, { status: 400 });
  }
  const timezone = isValidTimezone(body.timezone) ? body.timezone : null;

  const profile = await sql.begin(async (tx) => {
    const [claimed] = await tx<Row[]>`
      update profiles
      set device_token = ${deviceToken}, start_used_at = now(),
          connected_at = coalesce(connected_at, now()),
          timezone = coalesce(${timezone}::text, timezone)
      where start_token = ${startToken} and managed
        and start_used_at is null and start_expires_at > now()
      returning id, pairing_code, timezone, locale`;
    if (!claimed) {
      const [again] = await tx<Row[]>`
        select id, pairing_code, timezone, locale from profiles
        where start_token = ${startToken} and device_token = ${deviceToken}`;
      return again ?? null;
    }
    // A phone this one replaces must stop ringing, and times follow the new phone's clock.
    await tx`delete from push_subscriptions where profile_id = ${claimed.id} and role = 'patient'`;
    await tx`
      delete from doses where profile_id = ${claimed.id} and status = 'pending' and scheduled_for > now()`;
    return claimed;
  });
  if (!profile) return NextResponse.json({ error: 'used or expired' }, { status: 410 });

  await materialiseDoses(profile.id);
  return NextResponse.json({
    profileId: profile.id,
    pairingCode: profile.pairing_code,
    timezone: profile.timezone,
    locale: profile.locale,
  });
}
