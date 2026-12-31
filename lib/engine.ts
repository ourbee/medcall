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
  CAREGIVER_ALERT_WINDOW_HOURS,
  ALERT_RETRY_MINUTES,
  MAX_PUSH_FAILURES,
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
    where m.is_active and m.removed_at is null
      -- no doses, so no false missed-dose alerts, until a managed person's phone is connected
      and (not p.managed or p.connected_at is not null)
      and (${profileId ?? null}::uuid is null or m.profile_id = ${profileId ?? null}::uuid)
      and d.day >= m.start_date
      and (m.end_date is null or d.day <= m.end_date)
      and ((d.day::text || ' ' || t.hhmm || ':00')::timestamp at time zone p.timezone)
          between now() and now() + make_interval(hours => ${GENERATE_AHEAD_HOURS})
    on conflict (medicine_id, scheduled_for) do nothing
    returning id`;
  return rows.length;
}

// Takes a medicine off the list but keeps every past dose in the history.
// A dose still waiting for an answer is closed as skipped, so its reminders stop.
export async function removeMedicine(id: string, profileId: string): Promise<boolean> {
  return sql.begin(async (tx) => {
    const rows = await tx`
      update medicines set removed_at = now(), is_active = false
      where id = ${id} and profile_id = ${profileId} and removed_at is null
      returning id`;
    if (rows.length === 0) return false;
    await tx`delete from doses where medicine_id = ${id} and status = 'pending' and scheduled_for > now()`;
    await tx`update doses set status = 'skipped' where medicine_id = ${id} and status = 'pending'`;
    return true;
  });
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
      unsavedTitle: t.unsavedTitle.replace('{name}', dose.name),
      unsavedBody: t.unsavedBody,
      savedTitle: t.savedTitle.replace('{name}', dose.name),
      url: `/confirm/${dose.id}`,
    };
    for (const sub of subs) {
      if (await sendPush(sub, payload)) result.pushesSent++;
    }
  }

  // Caregiver alert: one per dose per caregiver phone, an hour after the dose was due.
  // A row is claimed before sending and stamped sent_at only once the push service
  // accepts it, so overlapping ticks do not double-send and a failed send is retried.
  // 'missed' counts too, or a dose that lapses mid-retry would never be reported.
  // A phone that joined after the alert was due is not told about old doses.
  const claims = await sql<{ dose_id: string; subscription_id: string }[]>`
    insert into caregiver_alerts as ca (dose_id, subscription_id)
    select d.id, ps.id
    from doses d
    join medicines m on m.id = d.medicine_id and m.removed_at is null
    join push_subscriptions ps on ps.profile_id = d.profile_id and ps.role = 'caregiver'
    join share_links sl on sl.id = ps.share_link_id and sl.revoked_at is null
    where d.status in ('pending', 'missed')
      and d.caregiver_alerted_at is null
      and d.scheduled_for <= now() - make_interval(mins => ${CAREGIVER_ALERT_AFTER_MINUTES})
      and d.scheduled_for > now() - make_interval(hours => ${CAREGIVER_ALERT_WINDOW_HOURS})
      and ps.created_at <= d.scheduled_for + make_interval(mins => ${CAREGIVER_ALERT_AFTER_MINUTES})
    on conflict (dose_id, subscription_id) do update set claimed_at = now()
      where ca.sent_at is null
        and ca.claimed_at < now() - make_interval(mins => ${ALERT_RETRY_MINUTES})
    returning ca.dose_id, ca.subscription_id`;

  for (const claim of claims) {
    // never_reached is only claimed once this person's phone has proved it can report back.
    const [alert] = await sql<
      (SubRow & ClaimedDose & { share_token: string; never_reached: boolean })[]
    >`
      select ps.id, ps.endpoint, ps.p256dh, ps.auth, sl.token as share_token,
             d.profile_id, d.scheduled_for, m.name, m.note, p.timezone, p.locale,
             (d.delivered_at is null and exists (
               select 1 from doses x where x.profile_id = d.profile_id and x.delivered_at is not null
             )) as never_reached
      from doses d
      join medicines m on m.id = d.medicine_id
      join profiles p on p.id = d.profile_id
      join push_subscriptions ps on ps.id = ${claim.subscription_id}
      join share_links sl on sl.id = ps.share_link_id
      where d.id = ${claim.dose_id} and d.status in ('pending', 'missed')`;
    if (!alert) continue; // answered or unsubscribed a moment ago
    const t = notifStrings(alert.locale);
    const body = t.caregiverBody
      .replace('{name}', alert.name)
      .replace('{time}', localTimeLabel(alert.scheduled_for, alert.timezone, alert.locale));
    const payload = {
      type: 'caregiver',
      doseId: claim.dose_id,
      shareToken: alert.share_token, // the phone looks up its own name for this person
      title: t.caregiverTitle,
      body: alert.never_reached ? `${body} ${t.neverReached}` : body,
      url: `/c/${alert.share_token}`,
    };
    if (await sendPush(alert, payload, CAREGIVER_ALERT_WINDOW_HOURS * 3600)) {
      await sql`
        update caregiver_alerts set sent_at = now()
        where dose_id = ${claim.dose_id} and subscription_id = ${claim.subscription_id}`;
      result.caregiverAlerts++;
      result.pushesSent++;
    }
  }

  await sql`delete from push_subscriptions where failed_count >= ${MAX_PUSH_FAILURES}`;
  await sql`
    insert into engine_heartbeat (id, last_tick_at) values (1, now())
    on conflict (id) do update set last_tick_at = now()`;
  return result;
}
