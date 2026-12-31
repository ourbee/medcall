/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import type { Metadata } from 'next';
import StartView from '@/components/StartView';
import { LOCALES, type Locale } from '@/lib/client/locales';

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ l?: string }>;
};

const readLocale = (l?: string): Locale | null => LOCALES.find((x) => x === l) ?? null;

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const safe = (await params).token.replace(/[^A-Za-z0-9]/g, '').slice(0, 40);
  const locale = readLocale((await searchParams).l);
  return {
    title: 'MedCall',
    manifest: `/api/start-manifest/${safe}${locale ? `?l=${locale}` : ''}`,
    robots: { index: false },
    referrer: 'no-referrer',
  };
}

// Opening the page changes nothing: message apps fetch links to preview them,
// and must not use this one up. Only the Start button connects the phone.
export default async function StartPage({ params, searchParams }: Props) {
  return <StartView token={(await params).token} locale={readLocale((await searchParams).l)} />;
}
