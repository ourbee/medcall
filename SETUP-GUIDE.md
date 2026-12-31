# MedCall — Setup Guide (plain English)

The app is live at **https://medcall-tau.vercel.app** and the code is at
**https://github.com/ourbee/medcall**.

Almost everything is already done: the code is deployed on Vercel and four of the
six environment variables (the push-notification keys, the cron secret, and the app
URL) are already saved there. **Two things remain, and only you can do them**,
because they need your accounts:

- **Part 1** — create the free Supabase database and give Vercel its address.
- **Part 2** — create the free cron-job.org "heartbeat" that makes reminders fire.

Do them in order. Each step names the exact button to look for.

---

## Part 1 — The database (Supabase, ~10 minutes)

1. Go to **https://supabase.com** and sign in (Continue with GitHub is easiest —
   use the same GitHub account, `ourbee`).
2. Click **New project**.
   - If it says you have reached the free-project limit: the old Timetable-app
     project is unused and safe to delete (Project → Project Settings → General →
     scroll down → **Delete project**), then try again.
3. Fill in:
   - **Name:** `medcall`
   - **Database password:** click **Generate a password**, then **copy it
     somewhere safe** (a note on your phone is fine — you need it in step 6).
   - **Region:** choose **Mumbai (ap-south-1)** if offered, otherwise the nearest.
   - Click **Create new project** and wait a minute or two for it to finish.
4. In the left sidebar click **SQL Editor**, then **New query**.
5. Open this page in another tab:
   **https://github.com/ourbee/medcall/blob/main/db/schema.sql** — click the
   **copy** icon at the top-right of the code block, paste everything into the
   SQL Editor, and press **Run**. It should say "Success. No rows returned".
6. Now get the connection address:
   - Click the **Connect** button at the very top of the Supabase dashboard
     (or Project Settings → Database).
   - Find the section called **Transaction pooler** (sometimes shown under
     "Connection string"). Copy the URI that looks like
     `postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`
   - Replace the text `[YOUR-PASSWORD]` (including the square brackets) with the
     database password you saved in step 3.
7. Give it to Vercel:
   - Go to **https://vercel.com**, sign in, open the **medcall** project.
   - Click **Settings** (top bar) → **Environment Variables** (left menu).
   - Click **Add new** / **Add another**: Key = `DATABASE_URL`, Value = the full
     address from step 6, environment = **Production**. Click **Save**.
8. Redeploy so the app picks it up:
   - Click **Deployments** (top bar) → the three-dots menu **⋯** on the top
     (most recent) deployment → **Redeploy** → confirm **Redeploy**.
9. **Check it worked:** open https://medcall-tau.vercel.app on your phone, choose
   your language, tap **Get started**. If you land on the Today screen, the
   database is connected. (If it says you need an internet connection, the
   DATABASE_URL is wrong — re-check step 6's password replacement.)

## Part 2 — The heartbeat (cron-job.org, ~5 minutes)

Think of this as a metronome: a free service taps our app on the shoulder once a
minute, and on each tap the app checks who needs a reminder right now. Without it,
no notifications are ever sent — and the same tap keeps the Supabase database from
ever being paused for inactivity.

1. Go to **https://cron-job.org** and click **Sign up** (email + password, free).
   Confirm the verification email if they send one.
2. Click **Create cronjob** (big button on the dashboard).
3. Fill in:
   - **Title:** `MedCall tick`
   - **URL:** `https://medcall-tau.vercel.app/api/tick`
   - **Execution schedule:** choose **Every 1 minute(s)**.
4. Open the **Advanced** tab (still on the same create screen):
   - **Request method:** POST
   - Under **Headers** click **Add header**:
     - **Key:** `x-cron-secret`
     - **Value:** the long secret I sent you in our chat. (You can also read it
       any time in Vercel → medcall → Settings → Environment Variables →
       CRON_SECRET → click the eye icon.)
5. Click **Create cronjob**.
6. **Check it worked:** on the cron-job.org dashboard, open the job → **History**.
   Within a minute or two you should see executions with status **200 OK**.
   If you see **401**, the header key or value has a typo.

## Part 3 — Test on real phones

**Android (the main target):**
1. Open https://medcall-tau.vercel.app in Chrome. Tap **Get started**.
2. Tap **Turn on reminders** and allow notifications.
3. In Chrome's menu (⋮) choose **Add to Home screen** → **Install**.
4. Under **Medicines**, add a test medicine with a time **two minutes from now**.
5. Lock the phone and put it down. At the set minute a notification should arrive
   naming the medicine, with **Taken** and **Snooze 10 min** buttons.
6. Ignore it. Ten minutes later it should come again.
7. Tap **Taken** on the notification itself — the nagging stops for that medicine.

**iPhone (iOS 16.4 or newer):**
1. Open the same address in Safari.
2. Tap the **Share** button (square with an arrow) → **Add to Home Screen** → **Add**.
3. Open MedCall **from the new Home Screen icon** (this matters — reminders cannot
   work from inside Safari).
4. Tap **Get started**, then **Turn on reminders**, and allow.
5. Add a test medicine two minutes ahead, lock the phone.
6. The notification has no buttons on iPhone — tapping it opens a big
   **Did you take it?** screen with one large **Yes — Taken** button.

**Family link:**
1. On your phone: **More → Share with a family member → Create a link → Share this
   link**, and send it over WhatsApp.
2. The family member opens it — no code, nothing to type — and sees the log.
3. To test the missed-dose alert, they should tap **Turn on alerts** on that page
   (on iPhone: Add to Home Screen first). Leave a dose unconfirmed; exactly one
   alert should reach them an hour after it was due.
4. Revoking: **More → Share → Manage links → Revoke** (tap twice). Their link then
   shows "This link has been turned off".

---

## Updating to a newer version

Do this **before** the new code goes live, or reminders will stop until it is done:
Supabase → **SQL Editor** → **New query** → paste everything from
the newest file in `db/migrations` that you have not run yet → **Run**. If Supabase
asks about RLS, choose **Run and enable RLS**. These files keep all existing data and
are safe to run twice. (A brand-new setup using `db/schema.sql` does not need it.)

---

## If something misbehaves

- **No notification arrived (Android):** check cron-job.org History shows 200s;
  check phone Settings → Notifications → Chrome is allowed; reopen the app once
  (it silently repairs its push subscription on every launch).
- **No notification arrived (iPhone):** confirm the app was opened from the Home
  Screen icon, not Safari, when you tapped Turn on reminders.
- **"Too many attempts" when typing a code:** wait 15 minutes; it is the
  brute-force protection.
- **Changing the nag timings:** edit `lib/config.ts` in the repo — the 10-minute
  interval, the 12-nag cutoff, and the 60-minute caregiver alert all live there.
