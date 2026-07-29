/*
 * Copyright © 2026 Ritwik Balo. All rights reserved.
 * https://github.com/ourbee
 */

import { randomBytes } from 'crypto';

// No O/0/I/1/L — a code read out over the phone must be unambiguous.
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function randomFrom(alphabet: string, length: number): string {
  const bytes = randomBytes(length * 2);
  let out = '';
  for (let i = 0; out.length < length && i < bytes.length; i++) {
    // rejection sampling keeps the distribution uniform
    if (bytes[i] < 256 - (256 % alphabet.length)) out += alphabet[bytes[i] % alphabet.length];
  }
  while (out.length < length) out += randomFrom(alphabet, 1);
  return out;
}

export function newPairingCode(): string {
  return randomFrom(CODE_ALPHABET, 6);
}

export function newShareToken(): string {
  return randomFrom(TOKEN_ALPHABET, 24);
}

export function newDeviceToken(): string {
  return randomFrom(TOKEN_ALPHABET, 32);
}
