# MedCall

A free, open-source web app that reminds a person to take their medicines and keeps
nagging them every ten minutes until they physically confirm each dose was taken.
No app store, no account, no email, no password.

> **Important.** MedCall only reminds you about medicines you have entered yourself.
> It gives no medical advice. Always follow your doctor's instructions. Do not rely
> on MedCall alone for critical medication.

## How it works

1. A medicine is due at 10:00 — the phone shows a notification naming that medicine.
2. Nothing happens automatically. The person must tap **Taken**.
3. If they don't, the notification repeats every ten minutes for up to two hours.
4. Each medicine is tracked separately: confirming one never silences another.
5. Every confirmation lands in a date-and-time log.
6. Optionally, a family member holds a shared link (like a shared album link) and can
   read that log from their own phone. They get **one** alert if a dose is still not
   taken an hour after it was due. They can never mark a dose taken.

## Setting it up for a parent

1. On your phone: **Set up a parent's phone**, give a name and language, add their medicines.
2. Send them the link that appears. It works once, on one phone, within 7 days.
3. They open it, tap **Start**, install MedCall and turn on reminders.

Their phone then shows one screen with today's medicines and a **Taken** button. You manage
the medicines from yours. Only a person set up this way can be moved to a new phone by
family; a profile someone created for themselves can never be taken over by a link.

## Platform reality

| Platform | Support |
|---|---|
| **Android (Chrome)** | Full. Push to a locked phone, action buttons on the notification. Primary target. |
| **iOS / iPadOS (16.4+)** | Push works **only after Add to Home Screen**. No notification buttons — tapping opens a big confirmation screen. The app re-subscribes on every launch because Safari can silently drop subscriptions. |
| **Desktop** | Works, but is not the design target. |

## Architecture

- **Next.js (App Router)** on **Vercel** — frontend and API in one deployable.
- **Supabase Postgres** (free tier), plain SQL via `postgres`, no ORM.
- **web-push (VAPID)** for notifications.
- **cron-job.org** calls `/api/tick` every minute with a secret header; that endpoint
  materialises upcoming doses, sends the nags, fires the one-hour caregiver alerts,
  and marks stale doses missed. (Vercel's free cron only runs daily, hence the
  external scheduler — which doubles as the keep-alive that stops Supabase's
  free-tier 7-day pause.)
- Service worker + localStorage: the app opens instantly offline showing today's
  list; taps made offline are queued and synced.

All nag timings live in [lib/config.ts](lib/config.ts):
`NAG_INTERVAL_MINUTES` (10), `MAX_NAG_COUNT` (12), `CAREGIVER_ALERT_AFTER_MINUTES` (60).

## Privacy

- No name, email, phone number, or password is ever collected.
- A profile is an anonymous random ID; the device holds a secret bearer token.
- The server stores only medicine names, times, when a reminder was shown, and dose outcomes.
- Names given to family members ("Maa") stay on the phone that typed them.
- **Delete everything** wipes the server record (including every share link and push
  subscription, via cascade) and local storage, permanently.
- A caregiver link is a secret: anyone holding it can read the log. Send it only to
  people you trust; revoke any link at any time under **Share → Manage links**.

## Run your own copy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fourbee%2Fmedcall&env=DATABASE_URL,VAPID_PUBLIC_KEY,VAPID_PRIVATE_KEY,VAPID_SUBJECT,CRON_SECRET,NEXT_PUBLIC_APP_URL&envDescription=See%20.env.example%20for%20what%20each%20value%20is&envLink=https%3A%2F%2Fgithub.com%2Fourbee%2Fmedcall%2Fblob%2Fmain%2F.env.example)

1. **Fork/clone** this repository and push it to your GitHub.
2. **Supabase**: create a free project, open the SQL Editor, run
   [db/schema.sql](db/schema.sql), and copy the **Transaction pooler** connection
   string (Project Settings → Database).
3. **Vercel**: import the repo, then add the environment variables from
   [.env.example](.env.example) (Project → Settings → Environment Variables) and deploy.
   Generate VAPID keys with `npx web-push generate-vapid-keys`.
4. **cron-job.org**: create a free account and a job that requests
   `https://YOUR-APP.vercel.app/api/tick` **every minute**, with a custom header
   `x-cron-secret: YOUR_CRON_SECRET`.
5. Open the deployed URL on a phone, add it to the Home Screen, and add a medicine.

A click-by-click version of these steps is in [SETUP-GUIDE.md](SETUP-GUIDE.md).

### Updating an existing copy

Run any new file in [db/migrations](db/migrations) in the Supabase SQL Editor **before**
deploying the new code. `002-reliable-alerts.sql` is needed for any database created
before it was added, and `003-family-setup.sql` likewise.

### Local development

```bash
npm install
cp .env.example .env.local   # fill in the values
npm run dev
npm test                     # unit tests (schedule maths, tokens, signatures)
```

## Licence

[MIT](LICENSE). Created by Ritwik Balo.
