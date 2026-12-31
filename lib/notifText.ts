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
  caregiverBody: string; // {name} {time} — may arrive late, so it must stay true later
  neverReached: string;
  unsavedTitle: string; // {name}
  unsavedBody: string;
  savedTitle: string; // {name}
};

const STRINGS: Record<string, NotifStrings> = {
  en: {
    doseBody: 'Tap Taken once you have had it.',
    taken: 'Taken',
    snooze: 'Snooze 10 min',
    caregiverTitle: 'A dose has not been taken',
    caregiverBody: '{name} (due {time}) was not marked as taken within an hour.',
    neverReached: 'The reminder did not reach their phone. Please call them.',
    unsavedTitle: 'You tapped Taken: {name}',
    unsavedBody: 'Do not take it again. No internet right now, so MedCall will save this later.',
    savedTitle: 'Recorded as taken: {name}',
  },
  hi: {
    doseBody: 'दवा लेने के बाद "ले ली" दबाएँ।',
    taken: 'ले ली',
    snooze: '10 मिनट बाद',
    caregiverTitle: 'एक खुराक अभी तक नहीं ली गई',
    caregiverBody: '{name} ({time} पर देय) एक घंटे के अंदर ली हुई नहीं बताई गई।',
    neverReached: 'याद दिलाने का संदेश उनके फ़ोन तक नहीं पहुँचा। कृपया उन्हें फ़ोन करें।',
    unsavedTitle: 'आपने "ले ली" दबाया: {name}',
    unsavedBody: 'दवा दोबारा न लें। अभी इंटरनेट नहीं है, MedCall इसे बाद में दर्ज करेगा।',
    savedTitle: 'दर्ज हो गया, दवा ले ली: {name}',
  },
  bn: {
    doseBody: 'ওষুধ খাওয়ার পর "খেয়েছি" চাপুন।',
    taken: 'খেয়েছি',
    snooze: '১০ মিনিট পরে',
    caregiverTitle: 'একটি ডোজ এখনও খাওয়া হয়নি',
    caregiverBody: '{name} ({time}-এ নির্ধারিত) এক ঘণ্টার মধ্যে খাওয়া হয়েছে বলে জানানো হয়নি।',
    neverReached: 'মনে করানোর বার্তা ওঁর ফোনে পৌঁছায়নি। অনুগ্রহ করে ফোন করুন।',
    unsavedTitle: 'আপনি "খেয়েছি" চেপেছেন: {name}',
    unsavedBody: 'ওষুধ আবার খাবেন না। এখন ইন্টারনেট নেই, MedCall পরে এটি লিখে রাখবে।',
    savedTitle: 'খাওয়া হয়েছে বলে লেখা হল: {name}',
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
