import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { verifyPassword } from '../functions/_lib/auth.js';

const require = createRequire(import.meta.url);
const { createInputState, applyChunk, getInputPassword, hashPassword } = require('../scripts/hash-password.js');
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const scriptPath = join(root, 'scripts', 'hash-password.js');

function feed(chunks) {
  const state = createInputState();
  for (const chunk of chunks) applyChunk(state, chunk);
  return state;
}

test('normal single character input ends on newline', () => {
  const state = feed(['s', 'a', 'm', 'p', 'l', 'e', '1', '2', '\r']);
  assert.equal(state.done, true);
  assert.equal(state.cancelled, false);
  assert.equal(getInputPassword(state), 'sample12');
});

test('multiple characters in one chunk are all kept', () => {
  const state = feed(['sample12']);
  assert.equal(state.done, false);
  assert.equal(getInputPassword(state), 'sample12');
});

test('password followed by CR, LF, or CRLF in the same chunk excludes line endings', () => {
  assert.equal(getInputPassword(feed(['sample12\r', 'ignored'])), 'sample12');
  assert.equal(getInputPassword(feed(['sample12\n', 'ignored'])), 'sample12');
  const crlf = feed(['sample12\r\nmore']);
  assert.equal(crlf.done, true);
  assert.equal(getInputPassword(crlf), 'sample12');
});

test('backspace removes the last character and never removes past the start', () => {
  assert.equal(getInputPassword(feed(['sample12x', '\u007f', '3'])), 'sample123');
  assert.equal(getInputPassword(feed(['ab\b\b\bcd'])), 'cd');
  const state = feed(['ab', '\u007f']);
  assert.equal(state.erased, 1);
});

test('control characters are ignored and Ctrl+C cancels', () => {
  assert.equal(getInputPassword(feed(['sample\u000012\t\u001b\u0007'])), 'sample12');
  const state = feed(['sample12', '\u0003', 'more']);
  assert.equal(state.cancelled, true);
  assert.equal(state.done, false);
  assert.equal(getInputPassword(state), 'sample12');
});

test('generator and verifier are compatible for piped input with LF and CRLF', async () => {
  for (const eol of ['\n', '\r\n']) {
    const input = 'SamplePass123' + eol + 'SamplePass123' + eol;
    const result = spawnSync(process.execPath, [scriptPath], { input, encoding: 'utf8' });
    assert.equal(result.status, 0);
    const line = result.stdout.split('\n').find((l) => l.startsWith('ADMIN_PASSWORD_HASH='));
    assert.equal(typeof line, 'string');
    const hash = line.slice('ADMIN_PASSWORD_HASH='.length);
    assert.equal(await verifyPassword('SamplePass123', hash), true);
    assert.equal(await verifyPassword('SamplePass123\r', hash), false);
    assert.equal(await verifyPassword('SamplePass123\n', hash), false);
    assert.equal(await verifyPassword('wrong-password', hash), false);
  }
});

test('hashPassword output verifies and rejects different passwords', async () => {
  const hash = await hashPassword('SamplePass123');
  assert.equal(hash.split('$').length, 4);
  assert.equal(hash.split('$')[0], 'pbkdf2-sha256');
  assert.equal(hash.split('$')[1], '100000');
  assert.equal(Number(hash.split('$')[1]) <= 100000, true);
  assert.equal(await verifyPassword('SamplePass123', hash), true);
  assert.equal(await verifyPassword('samplepass123', hash), false);
  assert.equal(await verifyPassword('SamplePass1234', hash), false);
});
