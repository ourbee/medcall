/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest } from 'next/server';
import { sql } from './db';

export type ProfileRow = {
  id: string;
  device_token: string;
  pairing_code: string;
  timezone: string;
  locale: string;
};

// The patient's device authenticates with a long random bearer token created at
// first run. Knowing a profile's UUID alone gets you nothing.
export async function profileFromRequest(req: NextRequest): Promise<ProfileRow | null> {
  const header = req.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || token.length < 20) return null;
  const rows = await sql<ProfileRow[]>`
    update profiles set last_seen_at = now()
    where device_token = ${token}
    returning id, device_token, pairing_code, timezone, locale`;
  return rows[0] ?? null;
}

export type ShareRow = {
  id: string;
  profile_id: string;
  token: string;
  label: string | null;
  permission: 'view' | 'setup';
};

// A share link is valid if, and only if, revoked_at IS NULL.
export async function shareFromToken(token: string): Promise<ShareRow | null> {
  if (!token || token.length < 20) return null;
  const rows = await sql<ShareRow[]>`
    update share_links set last_accessed_at = now()
    where token = ${token} and revoked_at is null
    returning id, profile_id, token, label, permission`;
  return rows[0] ?? null;
}
