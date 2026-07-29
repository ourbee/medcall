/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localTimeLabel } from '../lib/notifText.ts';
import { newPairingCode, newShareToken, newDeviceToken } from '../lib/ids.ts';
import { doseSig, verifyDoseSig } from '../lib/sign.ts';

test('notification times follow the profile timezone, not the server clock', () => {
  // 04:30 UTC is 10:00 in Kolkata — the label must say 10:00 wherever the server runs.
  const instant = new Date('2026-07-18T04:30:00Z');
  assert.match(localTimeLabel(instant, 'Asia/Kolkata', 'en').toLowerCase(), /10:00/);
});

test('a travelling profile just needs its timezone updated: same instant, new label', () => {
  const instant = new Date('2026-07-18T04:30:00Z');
  const kolkata = localTimeLabel(instant, 'Asia/Kolkata', 'en');
  const london = localTimeLabel(instant, 'Europe/London', 'en'); // 05:30 BST
  assert.match(kolkata.toLowerCase(), /10:00/);
  assert.match(london.toLowerCase(), /5:30/);
  assert.notEqual(kolkata, london);
});

test('a dose at 00:15 local converts across midnight boundaries', () => {
  // 18:45 UTC on the 17th is 00:15 on the 18th in Kolkata.
  const instant = new Date('2026-07-17T18:45:00Z');
  assert.match(localTimeLabel(instant, 'Asia/Kolkata', 'en').toLowerCase(), /12:15/);
});

test('pairing codes avoid ambiguous characters and are 6 long', () => {
  for (let i = 0; i < 200; i++) {
    const code = newPairingCode();
    assert.match(code, /^[A-HJ-NP-Z2-9]{6}$/);
    assert.doesNotMatch(code, /[O0I1L]/);
  }
});

test('share tokens are long and URL safe; device tokens longer still', () => {
  assert.match(newShareToken(), /^[A-Za-z0-9]{24}$/);
  assert.match(newDeviceToken(), /^[A-Za-z0-9]{32}$/);
  assert.notEqual(newShareToken(), newShareToken());
});

test('dose signatures verify and do not transfer between doses', () => {
  const sig = doseSig('dose-a');
  assert.equal(verifyDoseSig('dose-a', sig), true);
  assert.equal(verifyDoseSig('dose-b', sig), false);
  assert.equal(verifyDoseSig('dose-a', 'garbage'), false);
});
