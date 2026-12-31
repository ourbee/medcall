-- Copyright © 2026 Ritwik Balo. All rights reserved.
-- https://github.com/ourbee

-- Lets a family member set MedCall up first and connect the parent's phone with one link.
-- Run once in the Supabase SQL Editor BEFORE deploying the matching code.
-- Safe to run again; nothing is deleted.

begin;

alter table profiles add column if not exists managed boolean not null default false;
alter table profiles add column if not exists connected_at timestamptz;
alter table profiles add column if not exists start_token text;
alter table profiles add column if not exists start_expires_at timestamptz;
alter table profiles add column if not exists start_used_at timestamptz;
create unique index if not exists profiles_start_token_idx on profiles(start_token);

commit;
