/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

// Server-side notification wording, localised by the profile's saved locale.
// Kept separate from the client i18n JSON because pushes are composed on the server.

type NotifStrings = {
  doseBody: string;
  taken: string;
  snooze: string;
  caregiverTitle: string;
  caregiverBody: string; // {name} {time}
};

const STRINGS: Record<string, NotifStrings> = {
  en: {
    doseBody: 'Tap Taken once you have had it.',
    taken: 'Taken',
    snooze: 'Snooze 10 min',
    caregiverTitle: 'A dose has not been taken',
    caregiverBody: '{name} (due {time}) has not been marked as taken yet.',
  },
  hi: {
    doseBody: 'दवा लेने के बाद "ले ली" दबाएँ।',
    taken: 'ले ली',
    snooze: '10 मिनट बाद',
    caregiverTitle: 'एक खुराक अभी तक नहीं ली गई',
    caregiverBody: '{name} ({time} पर देय) अभी तक ली हुई नहीं बताई गई है।',
  },
  bn: {
    doseBody: 'ওষুধ খাওয়ার পর "খেয়েছি" চাপুন।',
    taken: 'খেয়েছি',
    snooze: '১০ মিনিট পরে',
    caregiverTitle: 'একটি ডোজ এখনও খাওয়া হয়নি',
    caregiverBody: '{name} ({time}-এ নির্ধারিত) এখনও খাওয়া হয়েছে বলে জানানো হয়নি।',
  },
};

export function notifStrings(locale: string): NotifStrings {
  return STRINGS[locale] ?? STRINGS.en;
}

// "10:00 am" in the profile's own timezone and language.
export function localTimeLabel(instant: Date, timezone: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale === 'en' ? 'en-IN' : locale, {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: timezone,
    }).format(instant);
  } catch {
    return instant.toISOString().slice(11, 16);
  }
}
