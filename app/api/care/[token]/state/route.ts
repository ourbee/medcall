/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';
import { shareFromToken } from '@/lib/auth';
import { reminderHealth, type HealthRow } from '@/lib/health';

export const dynamic = 'force-dynamic';

// Read-only state for a caregiver. Contains no name and no identifying detail —
// only medicine names, times, and dose outcomes.
export async function GET(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await shareFromToken(token);
  if (!share) return NextResponse.json({ error: 'revoked' }, { status: 404 });

  const days = Math.min(Math.max(parseInt(req.nextUrl.searchParams.get('days') ?? '7', 10) || 7, 1), 90);

  const [profile] = await sql<
    { timezone: string; locale: string; managed: boolean; connected: boolean; start_token: string | null }[]
  >`
    select timezone, locale, managed, connected_at is not null as connected,
           case when start_used_at is null and start_expires_at > now() then start_token end as start_token
    from profiles where id = ${share.profile_id}`;

  const doses = await sql`
    select d.id, d.medicine_id, d.scheduled_for, d.status, d.taken_at, m.name, m.note
    from doses d join medicines m on m.id = d.medicine_id
    where d.profile_id = ${share.profile_id}
      and d.scheduled_for between now() - make_interval(days => ${days}) and now() + interval '24 hours'
    order by d.scheduled_for`;

  // Every caregiver sees the schedule; only 'setup' links may edit it.
  const medicines = await sql`
    select id, name, note, times, start_date::text, end_date::text, is_active, created_at
    from medicines where profile_id = ${share.profile_id} and removed_at is null order by created_at`;

  const [health] = await sql<Omit<HealthRow, 'waiting'>[]>`
    select
      (select last_tick_at from engine_heartbeat where id = 1) as last_tick_at,
      (select count(*)::int from push_subscriptions
        where profile_id = ${share.profile_id} and role = 'patient') as phones,
      (select max(delivered_at) from doses where profile_id = ${share.profile_id}) as last_delivered_at,
      (select max(scheduled_for) from doses
        where profile_id = ${share.profile_id} and nag_count > 0
          and scheduled_for <= now() - interval '10 minutes') as last_due_at`;

  return NextResponse.json({
    reminders: { status: reminderHealth({ ...health, waiting: profile.managed && !profile.connected }, new Date()), lastDeliveredAt: health.last_delivered_at },
    permission: share.permission,
    // Only someone trusted to set up medicines may connect a phone.
    setup:
      share.permission === 'setup' && profile.managed
        ? { connected: profile.connected, startToken: profile.start_token, locale: profile.locale }
        : null,
    timezone: profile?.timezone ?? 'Asia/Kolkata',
    doses,
    medicines,
  });
}
