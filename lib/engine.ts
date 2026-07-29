/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { sql } from './db';
import { sendPush, SubRow } from './push';
import { doseSig } from './sign';
import { notifStrings, localTimeLabel } from './notifText';
import {
  NAG_INTERVAL_MINUTES,
  MAX_NAG_COUNT,
  CAREGIVER_ALERT_AFTER_MINUTES,
  STALE_MISSED_HOURS,
  GENERATE_AHEAD_HOURS,
} from './config';

// Create dose rows for the coming GENERATE_AHEAD_HOURS for every active medicine.
// The local calendar date is computed inside Postgres with the profile's own IANA
// timezone, so DST and odd offsets are handled per date, per profile.
// The unique (medicine_id, scheduled_for) constraint makes this idempotent.
export async function materialiseDoses(profileId?: string): Promise<number> {
  const rows = await sql`
    insert into doses (profile_id, medicine_id, scheduled_for)
    select m.profile_id, m.id,
           ((d.day::text || ' ' || t.hhmm || ':00')::timestamp at time zone p.timezone)
    from medicines m
    join profiles p on p.id = m.profile_id
    cross join lateral unnest(m.times) as t(hhmm)
    cross join lateral (values
      ((now() at time zone p.timezone)::date),
      ((now() at time zone p.timezone)::date + 1)
    ) as d(day)
    where m.is_active
      and (${profileId ?? null}::uuid is null or m.profile_id = ${profileId ?? null}::uuid)
      and d.day >= m.start_date
      and (m.end_date is null or d.day <= m.end_date)
      and ((d.day::text || ' ' || t.hhmm || ':00')::timestamp at time zone p.timezone)
          between now() and now() + make_interval(hours => ${GENERATE_AHEAD_HOURS})
    on conflict (medicine_id, scheduled_for) do nothing
    returning id`;
  return rows.length;
}

type ClaimedDose = {
  id: string;
  profile_id: string;
  scheduled_for: Date;
  name: string;
  note: string | null;
  timezone: string;
  locale: string;
};

export async function runTick() {
  const result = { generated: 0, naggedDoses: 0, missed: 0, caregiverAlerts: 0, pushesSent: 0 };

  result.generated = await materialiseDoses();

  // Doses that have been nagged the full two hours, or are ancient, become 'missed'.
  const missedRows = await sql`
    update doses set status = 'missed'
    where status = 'pending'
      and (nag_count >= ${MAX_NAG_COUNT}
           or scheduled_for < now() - make_interval(hours => ${STALE_MISSED_HOURS}))
    returning id`;
  result.missed = missedRows.length;

  // Atomically claim every dose that is due for a nag right now. Because this is a
  // single UPDATE, two overlapping ticks can never both claim the same dose.
  const claimed = await sql<ClaimedDose[]>`
    update doses d
    set nag_count = d.nag_count + 1, last_nag_at = now()
    from medicines m, profiles p
    where m.id = d.medicine_id and p.id = d.profile_id
      and d.status = 'pending'
      and d.scheduled_for <= now()
      and (d.last_nag_at is null
           or d.last_nag_at <= now() - make_interval(mins => ${NAG_INTERVAL_MINUTES}))
    returning d.id, d.profile_id, d.scheduled_for, m.name, m.note, p.timezone, p.locale`;
  result.naggedDoses = claimed.length;

  // One push per dose, per patient device. Two medicines due together = two notifications.
  for (const dose of claimed) {
    const subs = await sql<SubRow[]>`
      select id, endpoint, p256dh, auth from push_subscriptions
      where profile_id = ${dose.profile_id} and role = 'patient'`;
    const t = notifStrings(dose.locale);
    const payload = {
      type: 'dose',
      doseId: dose.id,
      sig: doseSig(dose.id),
      title: `${dose.name} — ${localTimeLabel(dose.scheduled_for, dose.timezone, dose.locale)}`,
      body: dose.note || t.doseBody,
      takenLabel: t.taken,
      snoozeLabel: t.snooze,
      url: `/confirm/${dose.id}`,
    };
    for (const sub of subs) {
      if (await sendPush(sub, payload)) result.pushesSent++;
    }
  }

  // Caregiver alert: exactly one, an hour after the dose was due, if still pending.
  const alerts = await sql<ClaimedDose[]>`
    update doses d
    set caregiver_alerted_at = now()
    from medicines m, profiles p
    where m.id = d.medicine_id and p.id = d.profile_id
      and d.status = 'pending'
      and d.caregiver_alerted_at is null
      and d.scheduled_for <= now() - make_interval(mins => ${CAREGIVER_ALERT_AFTER_MINUTES})
    returning d.id, d.profile_id, d.scheduled_for, m.name, m.note, p.timezone, p.locale`;
  result.caregiverAlerts = alerts.length;

  for (const dose of alerts) {
    // Only subscriptions that came through a link that is still live get the alert.
    const subs = await sql<(SubRow & { share_token: string })[]>`
      select ps.id, ps.endpoint, ps.p256dh, ps.auth, sl.token as share_token
      from push_subscriptions ps
      join share_links sl on sl.id = ps.share_link_id and sl.revoked_at is null
      where ps.profile_id = ${dose.profile_id} and ps.role = 'caregiver'`;
    const t = notifStrings(dose.locale);
    for (const sub of subs) {
      const payload = {
        type: 'caregiver',
        title: t.caregiverTitle,
        body: t.caregiverBody
          .replace('{name}', dose.name)
          .replace('{time}', localTimeLabel(dose.scheduled_for, dose.timezone, dose.locale)),
        url: `/c/${sub.share_token}`,
      };
      if (await sendPush(sub, payload)) result.pushesSent++;
    }
  }

  await sql`delete from push_subscriptions where failed_count >= 5`;
  return result;
}
