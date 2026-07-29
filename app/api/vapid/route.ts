/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextResponse } from 'next/server';

// The browser needs the VAPID *public* key to subscribe to push. Serving it
// from the API means it lives in one env var only. The private key never leaves
// the server.
export async function GET() {
  return NextResponse.json({ key: process.env.VAPID_PUBLIC_KEY ?? '' });
}
