/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import type { Locale } from './i18n';

const INTL_LOCALE: Record<Locale, string> = { en: 'en-IN', hi: 'hi-IN', bn: 'bn-IN' };

// '14:30' or an ISO instant -> '2:30 pm' in the device's own timezone.
export function fmtTime(value: string, locale: Locale): string {
  let date: Date;
  if (/^\d{2}:\d{2}$/.test(value)) {
    date = new Date();
    const [h, m] = value.split(':').map(Number);
    date.setHours(h, m, 0, 0);
  } else {
    date = new Date(value);
  }
  if (isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], { hour: 'numeric', minute: '2-digit' }).format(date);
}

export function fmtDate(value: string | Date, locale: Locale): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
}

export function fmtDateTime(value: string, locale: Locale): string {
  const date = new Date(value);
  if (isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(INTL_LOCALE[locale], {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
