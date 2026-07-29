/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { newDeviceToken, newPairingCode } from '@/lib/ids';
import { profileFromRequest } from '@/lib/auth';
import { isValidTimezone } from '@/lib/validate';

export const dynamic = 'force-dynamic';

// First run: create an anonymous profile. No name, email, or password — ever.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const timezone = isValidTimezone(body.timezone) ? body.timezone : 'Asia/Kolkata';
  const locale = ['en', 'hi', 'bn'].includes(body.locale) ? body.locale : 'en';
  const deviceToken = newDeviceToken();

  for (let attempt = 0; attempt < 5; attempt++) {
    const pairingCode = newPairingCode();
    try {
      const rows = await sql<{ id: string }[]>`
        insert into profiles (device_token, pairing_code, timezone, locale)
        values (${deviceToken}, ${pairingCode}, ${timezone}, ${locale})
        returning id`;
      return NextResponse.json({ deviceToken, pairingCode, timezone, locale, profileId: rows[0].id });
    } catch {
      // pairing code collision — extremely unlikely; try a fresh one
    }
  }
  return NextResponse.json({ error: 'could not create profile' }, { status: 500 });
}

// Update timezone / language.
export async function PATCH(req: NextRequest) {
  const profile = await profileFromRequest(req);
  if (!profile) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const timezone = isValidTimezone(body.timezone) ? body.timezone : profile.timezone;
  const locale = ['en', 'hi', 'bn'].includes(body.locale) ? body.locale : profile.locale;
  await sql`update profiles set timezone = ${timezone}, locale = ${locale} where id = ${profile.id}`;
  return NextResponse.json({ ok: true, timezone, locale });
}

// Delete everything. Cascades wipe medicines, doses, share links, and push
// subscriptions in one stroke — nothing is retained.
export async function DELETE(req: NextRequest) {
  const profile = await profileFromRequest(req);
  if (!profile) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  await sql`delete from profiles where id = ${profile.id}`;
  return NextResponse.json({ ok: true });
}
