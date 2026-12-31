/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

'use client';

// Start links made on this phone. A link works once, so the sender opening it
// to see what it looks like must not use it up.
const KEY = 'mc.sent';

function read(): string[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]');
  } catch {
    return [];
  }
}

export function rememberSent(token: string) {
  const sent = read();
  if (sent.includes(token)) return;
  try {
    localStorage.setItem(KEY, JSON.stringify([...sent, token].slice(-20)));
  } catch {
    // storage unavailable
  }
}

export const wasSentFromHere = (token: string) => read().includes(token);
