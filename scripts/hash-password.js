#!/usr/bin/env node

import { webcrypto } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const crypto = webcrypto;

const PBKDF2_ITERATIONS = 100000;
const SALT_BYTES = 16;
const HASH_BYTES = 32;

function b64urlEncode(bytes) {
  return Buffer.from(bytes).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    HASH_BYTES * 8,
  );
  const hash = new Uint8Array(bits);
  return 'pbkdf2-sha256$' + PBKDF2_ITERATIONS + '$' + b64urlEncode(salt) + '$' + b64urlEncode(hash);
}

function createInputState() {
  return { chars: [], done: false, cancelled: false, erased: 0 };
}

function isControlCharacter(code) {
  return code < 0x20 || code === 0x7f || (code >= 0x80 && code <= 0x9f);
}

function applyChunk(state, chunk) {
  if (state.done || state.cancelled) return state;
  for (const ch of chunk) {
    const code = ch.codePointAt(0);
    if (ch === '\u0003') {
      state.cancelled = true;
      return state;
    }
    if (ch === '\r' || ch === '\n' || ch === '\u0004') {
      state.done = true;
      return state;
    }
    if (ch === '\u007f' || ch === '\b') {
      if (state.chars.length > 0) {
        state.chars.pop();
        state.erased++;
      }
      continue;
    }
    if (isControlCharacter(code)) continue;
    state.chars.push(ch);
  }
  return state;
}

function getInputPassword(state) {
  return state.chars.join('');
}

let _stdinLines = null;
let _stdinIndex = 0;
async function readPassword(prompt) {
  process.stdout.write(prompt);
  if (!process.stdin.isTTY) {
    if (_stdinLines === null) {
      const data = await new Promise((resolve) => {
        let d = '';
        process.stdin.setEncoding('utf8');
        process.stdin.on('data', (c) => { d += c; });
        process.stdin.on('end', () => resolve(d));
      });
      _stdinLines = data.split(/\r?\n/);
    }
    const line = _stdinLines[_stdinIndex++] || '';
    process.stdout.write('\n');
    return line;
  }
  return new Promise((resolve) => {
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const state = createInputState();
    const cleanup = () => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener('data', onData);
    };
    const onData = (chunk) => {
      const before = state.chars.length;
      const erasedBefore = state.erased;
      applyChunk(state, chunk);
      const after = state.chars.length;
      const erasedNow = state.erased - erasedBefore;
      if (erasedNow > 0) process.stdout.write('\b \b'.repeat(erasedNow));
      if (after > before) process.stdout.write('*'.repeat(after - before));
      if (state.cancelled) {
        cleanup();
        process.stdout.write('\n');
        process.exit(1);
      }
      if (state.done) {
        cleanup();
        process.stdout.write('\n');
        resolve(getInputPassword(state));
      }
    };
    stdin.on('data', onData);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  (async () => {
    const p1 = await readPassword('Enter password: ');
    const p2 = await readPassword('Confirm password: ');
    if (p1 !== p2) {
      console.error('Passwords do not match.');
      process.exit(1);
    }
    if (p1.length < 8) {
      console.error('Password must be at least 8 characters.');
      process.exit(1);
    }
    const hash = await hashPassword(p1);
    console.log('\nADMIN_PASSWORD_HASH=' + hash);
    console.log('\nSet this value as an encrypted secret in Cloudflare Pages.');
  })().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

export {
  PBKDF2_ITERATIONS,
  SALT_BYTES,
  HASH_BYTES,
  b64urlEncode,
  hashPassword,
  createInputState,
  isControlCharacter,
  applyChunk,
  getInputPassword,
  readPassword,
};
