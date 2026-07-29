/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { createHmac, timingSafeEqual } from 'crypto';

// A dose-action signature lets the service worker confirm a dose straight from
// the notification, without holding the device token. It is an HMAC of the dose
// id, so it is valid for that one dose only.
export function doseSig(doseId: string): string {
  return createHmac('sha256', process.env.CRON_SECRET ?? 'dev-secret')
    .update(`dose:${doseId}`)
    .digest('hex')
    .slice(0, 32);
}

export function verifyDoseSig(doseId: string, sig: string): boolean {
  const expected = doseSig(doseId);
  if (typeof sig !== 'string' || sig.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}
