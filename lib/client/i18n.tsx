/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

import { createContext, useContext } from 'react';
import en from '@/messages/en.json';
import hi from '@/messages/hi.json';
import bn from '@/messages/bn.json';
import type { Locale } from './locales';

export { LOCALES, LOCALE_NAMES, type Locale } from './locales';

const MESSAGES: Record<Locale, Record<string, string>> = { en, hi, bn };

const LocaleContext = createContext<Locale>('en');
export const LocaleProvider = LocaleContext.Provider;

export function useLocale(): Locale {
  return useContext(LocaleContext);
}

// t('today.takenAt', { time: '10:22' }) — falls back to English, then the key.
export function useT() {
  const locale = useContext(LocaleContext);
  return (key: string, vars?: Record<string, string | number>) => {
    let msg = MESSAGES[locale][key] ?? MESSAGES.en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) msg = msg.replaceAll(`{${k}}`, String(v));
    }
    return msg;
  };
}
