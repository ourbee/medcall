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
