-- Copyright © 2026 Ritwik Balo. All rights reserved.
-- https://github.com/ourbee

-- Upgrade for databases created before reliable family alerts.
-- Run once in the Supabase SQL Editor BEFORE deploying the matching code.
-- Safe to run again; nothing is deleted.

begin;

-- One phone may receive its owner's reminders AND alerts for several parents,
-- so an endpoint is unique per person followed, not globally.
alter table push_subscriptions drop constraint if exists push_subscriptions_endpoint_key;
create unique index if not exists push_subs_endpoint_person_idx
  on push_subscriptions(endpoint, profile_id, role);

-- When their phone last actually displayed a reminder for this dose.
alter table doses add column if not exists delivered_at timestamptz;

-- Removing a medicine hides it but keeps its history.
alter table medicines add column if not exists removed_at timestamptz;

-- One row per dose per caregiver phone. sent_at stays null until the push
-- service accepts the alert, so a failed send is retried.
create table if not exists caregiver_alerts (
  dose_id          uuid not null references doses(id) on delete cascade,
  subscription_id  uuid not null references push_subscriptions(id) on delete cascade,
  claimed_at       timestamptz not null default now(),
  sent_at          timestamptz,
  primary key (dose_id, subscription_id)
);

-- Lets the family page notice when the reminder scheduler itself has stopped.
create table if not exists engine_heartbeat (
  id            int primary key default 1 check (id = 1),
  last_tick_at  timestamptz not null
);

commit;
