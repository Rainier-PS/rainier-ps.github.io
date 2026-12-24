#!/usr/bin/env node
// Generates an ADMIN_PASSWORD_HASH value from a password entered privately.
// Usage: node scripts/hash-password.js
// The password is read from stdin with echo disabled.

const { webcrypto } = require('node:crypto');
const crypto = webcrypto;

const PBKDF2_ITERATIONS = 600000;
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
    let password = '';
    const onData = (ch) => {
      if (ch === '\n' || ch === '\r' || ch === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(password);
        return;
      }
      if (ch === '\u0003') {
        process.exit(1);
      }
      if (ch === '\u007f' || ch === '\b') {
        if (password.length > 0) {
          password = password.slice(0, -1);
          process.stdout.write('\b \b');
        }
        return;
      }
      password += ch;
      process.stdout.write('*');
    };
    stdin.on('data', onData);
  });
}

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
