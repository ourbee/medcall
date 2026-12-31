/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { newDeviceToken, newPairingCode, newShareToken } from '@/lib/ids';
import { isValidTimezone } from '@/lib/validate';
import { START_LINK_DAYS } from '@/lib/config';

export const dynamic = 'force-dynamic';

// A family member sets MedCall up for someone else. Creates that person's
// anonymous profile, a setup link for the family member to keep, and a one-time
// start link for the person's own phone. The device token made here is handed to
// nobody; it is replaced when the phone connects.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const timezone = isValidTimezone(body.timezone) ? body.timezone : 'Asia/Kolkata';
  const locale = ['en', 'hi', 'bn'].includes(body.locale) ? body.locale : 'en';
  const shareToken = newShareToken();

  for (let attempt = 0; attempt < 5; attempt++) {
    const rows = await sql`
      with p as (
        insert into profiles (device_token, pairing_code, timezone, locale, managed, start_token, start_expires_at)
        values (${newDeviceToken()}, ${newPairingCode()}, ${timezone}, ${locale}, true,
                ${newShareToken()}, now() + make_interval(days => ${START_LINK_DAYS}))
        on conflict do nothing
        returning id
      )
      insert into share_links (profile_id, token, permission)
      select id, ${shareToken}, 'setup' from p
      returning id`;
    if (rows.length > 0) return NextResponse.json({ shareToken });
    // pairing code collision — extremely unlikely; try a fresh one
  }
  return NextResponse.json({ error: 'could not create' }, { status: 500 });
}
