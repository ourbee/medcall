/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { profileFromRequest } from '@/lib/auth';
import { verifyDoseSig } from '@/lib/sign';

export const dynamic = 'force-dynamic';

const ACTIONS = ['taken', 'undo', 'skip', 'snooze', 'delivered'] as const;
type Action = (typeof ACTIONS)[number];

// Records what happened to one dose.
// Two ways in:
//  - the app, authenticated with the device token (can also reference a dose by
//    medicineId + scheduledFor, for taps queued while offline);
//  - the service worker, straight from a notification button, authenticated with
//    the per-dose signature carried inside the push payload.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const action = ACTIONS.includes(body.action) ? (body.action as Action) : null;
  if (!action) return NextResponse.json({ error: 'invalid action' }, { status: 400 });

  let doseId: string | null = typeof body.doseId === 'string' ? body.doseId : null;
  const profile = await profileFromRequest(req);

  if (!profile) {
    // Service-worker path: signature required, dose id required.
    if (!doseId || !verifyDoseSig(doseId, body.sig ?? '')) {
      return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
    }
  } else if (!doseId && typeof body.medicineId === 'string' && typeof body.scheduledFor === 'string') {
    // Offline-queued tap on a dose the server had not materialised yet.
    const when = new Date(body.scheduledFor);
    if (isNaN(when.getTime())) return NextResponse.json({ error: 'bad time' }, { status: 400 });
    const rows = await sql<{ id: string }[]>`
      insert into doses (profile_id, medicine_id, scheduled_for)
      select ${profile.id}, id, ${when.toISOString()} from medicines
      where id = ${body.medicineId} and profile_id = ${profile.id}
      on conflict (medicine_id, scheduled_for)
      do update set profile_id = doses.profile_id
      returning id`;
    if (rows.length === 0) return NextResponse.json({ error: 'not found' }, { status: 404 });
    doseId = rows[0].id;
  }
  if (!doseId) return NextResponse.json({ error: 'dose required' }, { status: 400 });

  // A tap queued offline carries the moment it actually happened.
  const at = typeof body.at === 'string' ? new Date(body.at) : new Date();
  const takenAt =
    !isNaN(at.getTime()) && Math.abs(Date.now() - at.getTime()) < 7 * 86400_000
      ? at.toISOString()
      : new Date().toISOString();

  const ownerGuard = profile ? sql`and profile_id = ${profile.id}` : sql``;

  let rows: { id: string }[] = [];
  if (action === 'taken') {
    rows = await sql`
      update doses set status = 'taken', taken_at = ${takenAt}
      where id = ${doseId} and status in ('pending', 'missed') ${ownerGuard} returning id`;
  } else if (action === 'skip') {
    rows = await sql`
      update doses set status = 'skipped', taken_at = null
      where id = ${doseId} and status in ('pending', 'missed') ${ownerGuard} returning id`;
  } else if (action === 'undo') {
    // Back to pending; the nag clock restarts from now.
    rows = await sql`
      update doses set status = 'pending', taken_at = null, last_nag_at = now()
      where id = ${doseId} and status in ('taken', 'skipped') ${ownerGuard} returning id`;
  } else if (action === 'delivered') {
    // The phone reporting that it has just displayed the reminder.
    rows = await sql`
      update doses set delivered_at = now()
      where id = ${doseId} ${ownerGuard} returning id`;
  } else {
    // snooze: quiet for one nag interval from this moment.
    rows = await sql`
      update doses set last_nag_at = now()
      where id = ${doseId} and status = 'pending' ${ownerGuard} returning id`;
  }

  if (rows.length === 0) return NextResponse.json({ error: 'not found' }, { status: 404 });
  return NextResponse.json({ ok: true, doseId });
}
