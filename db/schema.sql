-- Copyright © 2026 Ritwik Balo. All rights reserved.
-- https://github.com/ourbee

-- MedCall database schema
-- Run this once in the Supabase SQL Editor (Dashboard → SQL Editor → New query → paste → Run).

create extension if not exists pgcrypto;

create table if not exists profiles (
  id            uuid primary key default gen_random_uuid(),
  device_token  text unique not null,
  pairing_code  text unique not null,
  timezone      text not null default 'Asia/Kolkata',
  locale        text not null default 'en',
  created_at    timestamptz not null default now(),
  last_seen_at  timestamptz not null default now()
);

create table if not exists medicines (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references profiles(id) on delete cascade,
  name        text not null,
  note        text,
  times       text[] not null,          -- 'HH:MM' strings in the profile's local time
  start_date  date not null default current_date,
  end_date    date,                     -- null = ongoing
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);
create index if not exists medicines_profile_idx on medicines(profile_id);

create table if not exists doses (
  id                    uuid primary key default gen_random_uuid(),
  profile_id            uuid not null references profiles(id) on delete cascade,
  medicine_id           uuid not null references medicines(id) on delete cascade,
  scheduled_for         timestamptz not null,  -- exact UTC instant
  status                text not null default 'pending' check (status in ('pending','taken','skipped','missed')),
  taken_at              timestamptz,
  nag_count             int not null default 0,
  last_nag_at           timestamptz,
  caregiver_alerted_at  timestamptz,           -- set once; the one-hour alert is never sent twice
  unique (medicine_id, scheduled_for)          -- the dose generator can never double-create a dose
);
create index if not exists doses_pending_idx on doses(status, scheduled_for);
create index if not exists doses_profile_idx on doses(profile_id, scheduled_for);

create table if not exists share_links (
  id                uuid primary key default gen_random_uuid(),
  profile_id        uuid not null references profiles(id) on delete cascade,
  token             text unique not null,      -- long unguessable URL-safe string
  label             text,
  permission        text not null default 'view' check (permission in ('view','setup')),
  created_at        timestamptz not null default now(),
  revoked_at        timestamptz,               -- set = link is dead
  last_accessed_at  timestamptz
);
create index if not exists share_links_profile_idx on share_links(profile_id);

create table if not exists push_subscriptions (
  id             uuid primary key default gen_random_uuid(),
  profile_id     uuid not null references profiles(id) on delete cascade,
  role           text not null check (role in ('patient','caregiver')),
  share_link_id  uuid references share_links(id) on delete cascade,  -- caregiver subs die with their link
  endpoint       text unique not null,
  p256dh         text not null,
  auth           text not null,
  created_at     timestamptz not null default now(),
  failed_count   int not null default 0
);
create index if not exists push_subs_profile_idx on push_subscriptions(profile_id);

-- brute-force protection for the six-character pairing code
create table if not exists pair_attempts (
  id          bigint generated always as identity primary key,
  ip          text not null,
  created_at  timestamptz not null default now()
);
create index if not exists pair_attempts_idx on pair_attempts(ip, created_at);
