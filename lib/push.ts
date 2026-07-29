/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import webpush from 'web-push';
import { sql } from './db';

let configured = false;
function ensureConfigured() {
  if (configured) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT ?? 'mailto:example@example.com',
    process.env.VAPID_PUBLIC_KEY ?? '',
    process.env.VAPID_PRIVATE_KEY ?? ''
  );
  configured = true;
}

export type SubRow = { id: string; endpoint: string; p256dh: string; auth: string };

// Sends one push. On a permanent failure (404/410 = subscription dead) the row
// is removed; on other failures failed_count is bumped and rows failing five
// times in a row are pruned by the tick.
export async function sendPush(sub: SubRow, payload: object): Promise<boolean> {
  ensureConfigured();
  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { TTL: 600 }
    );
    await sql`update push_subscriptions set failed_count = 0 where id = ${sub.id} and failed_count > 0`;
    return true;
  } catch (err: unknown) {
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 404 || status === 410) {
      await sql`delete from push_subscriptions where id = ${sub.id}`;
    } else {
      await sql`update push_subscriptions set failed_count = failed_count + 1 where id = ${sub.id}`;
    }
    return false;
  }
}
