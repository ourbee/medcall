/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { NextRequest, NextResponse } from 'next/server';
import { runTick } from '@/lib/engine';

export const dynamic = 'force-dynamic';

// Called once a minute by cron-job.org. Rejects anyone without the shared secret.
export async function POST(req: NextRequest) {
  if (req.headers.get('x-cron-secret') !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  }
  const result = await runTick();
  return NextResponse.json(result);
}

// cron-job.org defaults to GET; accept both so misconfiguration is harmless.
export const GET = POST;
