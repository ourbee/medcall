/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

// All timing knobs for the nag engine live here, in one place.

// How long between repeated reminders for an unconfirmed dose.
export const NAG_INTERVAL_MINUTES = 10;

// After this many nags the dose is marked 'missed' and the patient stops being nagged.
// 12 nags x 10 minutes = two hours of nagging.
export const MAX_NAG_COUNT = 12;

// A paired caregiver gets ONE alert when a dose is still pending this long after it was due.
export const CAREGIVER_ALERT_AFTER_MINUTES = 60;

// A pending dose older than this is marked missed no matter what (safety net).
export const STALE_MISSED_HOURS = 12;

// How far ahead dose rows are materialised.
export const GENERATE_AHEAD_HOURS = 24;

// A caregiver alert keeps being retried, and is held for an offline phone, this long.
export const CAREGIVER_ALERT_WINDOW_HOURS = 12;

// If one alert send fails, wait this long before trying it again.
export const ALERT_RETRY_MINUTES = 2;

// Consecutive failures before a push subscription is dropped. High on purpose: a short
// push-service outage must not silently switch off someone's reminders.
export const MAX_PUSH_FAILURES = 50;

// How long a start link, sent to connect a parent's phone, stays usable.
export const START_LINK_DAYS = 7;

// The scheduler runs every minute; silence longer than this means it has stopped.
export const HEARTBEAT_STALE_MINUTES = 10;
