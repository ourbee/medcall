/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = (locale: string): Record<string, string> =>
  JSON.parse(readFileSync(new URL(`../messages/${locale}.json`, import.meta.url), 'utf8'));

const placeholders = (text: string) => (text.match(/\{[^}]*\}/g) ?? []).sort();

const en = load('en');

for (const locale of ['hi', 'bn']) {
  const messages = load(locale);

  test(`${locale}.json has the same keys as en.json, in the same order`, () => {
    assert.deepEqual(Object.keys(messages), Object.keys(en));
  });

  test(`${locale}.json has a non-empty value with the same placeholders for every key`, () => {
    for (const key of Object.keys(en)) {
      assert.ok(messages[key]?.trim(), `${locale}: ${key} is empty or missing`);
      assert.deepEqual(placeholders(messages[key]), placeholders(en[key]), `${locale}: ${key}`);
    }
  });
}
