// Password-based owner authentication for the CV publishing system.
// Uses Web Crypto PBKDF2 + signed session cookies with D1-backed revocation.

const PBKDF2_ITERATIONS = 100000;
// Cloudflare Workers rejects PBKDF2 above 100000 iterations.
const MAX_ITERATIONS = PBKDF2_ITERATIONS;
const SALT_BYTES = 16;
const HASH_BYTES = 32;
const SESSION_TTL_SECONDS = 24 * 60 * 60; // 24 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_FAILURES = 5;
const PUBLISH_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const PUBLISH_LIMIT_MAX = 10;
const COOKIE_NAME = 'cv_session';

function b64urlEncode(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function timingSafeEqual(a, b) {
  if (!(a instanceof Uint8Array) || !(b instanceof Uint8Array)) return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function derivePbkdf2(password, salt, iterations) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    keyMaterial,
    HASH_BYTES * 8,
  );
  return new Uint8Array(bits);
}

// Encoded format: pbkdf2-sha256$<iterations>$<salt_b64url>$<hash_b64url>
export function normalizeEncodedHash(encoded) {
  if (typeof encoded !== 'string') return '';
  let value = encoded.trim();
  if (value.length >= 2) {
    const first = value[0];
    const last = value[value.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      value = value.slice(1, -1).trim();
    }
  }
  value = value.replace(/\\\$/g, '$');
  return value;
}

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derivePbkdf2(password, salt, PBKDF2_ITERATIONS);
  return 'pbkdf2-sha256$' + PBKDF2_ITERATIONS + '$' + b64urlEncode(salt) + '$' + b64urlEncode(hash);
}

export async function verifyPassword(password, encoded) {
  if (typeof encoded !== 'string' || typeof password !== 'string') return false;
  const parts = normalizeEncodedHash(encoded).split('$');
  if (parts.length !== 4) return false;
  const [algo, iterStr, saltB64, hashB64] = parts;
  if (algo !== 'pbkdf2-sha256') return false;
  const iterations = parseInt(iterStr, 10);
  if (!Number.isFinite(iterations) || iterations < 1) return false;
  // Hashes above the Workers limit cannot be verified in production, so reject
  // them here instead of failing at login time.
  if (iterations > MAX_ITERATIONS) return false;
  let salt, expected;
  try {
    salt = b64urlDecode(saltB64);
    expected = b64urlDecode(hashB64);
  } catch (e) {
    return false;
  }
  if (salt.length !== SALT_BYTES || expected.length !== HASH_BYTES) return false;
  let derived;
  try {
    derived = await derivePbkdf2(password, salt, iterations);
  } catch (e) {
    return false;
  }
  return timingSafeEqual(derived, expected);
}

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

export function createSessionId() {
  return b64urlEncode(crypto.getRandomValues(new Uint8Array(16)));
}

export async function createSessionToken(secret, sid, ttlSeconds = SESSION_TTL_SECONDS) {
  const now = nowSeconds();
  const payload = {
    iat: now,
    exp: now + ttlSeconds,
    nonce: b64urlEncode(crypto.getRandomValues(new Uint8Array(16))),
    sid,
  };
  const payloadStr = JSON.stringify(payload);
  const payloadB64 = b64urlEncode(new TextEncoder().encode(payloadStr));
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  const sigB64 = b64urlEncode(new Uint8Array(sig));
  return payloadB64 + '.' + sigB64;
}

// Verifies the signature and expiry. Returns the payload, or null.
export async function readSessionToken(token, secret) {
  if (typeof token !== 'string' || typeof secret !== 'string' || !secret) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  let key;
  try {
    key = await hmacKey(secret);
  } catch (e) {
    return null;
  }
  let sigBytes;
  try {
    sigBytes = b64urlDecode(sigB64);
  } catch (e) {
    return null;
  }
  let valid = false;
  try {
    valid = await crypto.subtle.verify('HMAC', key, sigBytes, new TextEncoder().encode(payloadB64));
  } catch (e) {
    valid = false;
  }
  if (!valid) return null;
  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(b64urlDecode(payloadB64)));
  } catch (e) {
    return null;
  }
  if (!payload || typeof payload !== 'object') return null;
  if (typeof payload.exp !== 'number' || payload.exp < nowSeconds()) return null;
  return payload;
}

export async function verifySessionToken(token, secret) {
  return (await readSessionToken(token, secret)) !== null;
}

export function getSessionTokenFromRequest(request) {
  const cookieHeader = request.headers.get('Cookie') || '';
  const cookies = cookieHeader.split(';').map((c) => c.trim());
  for (const c of cookies) {
    const idx = c.indexOf('=');
    if (idx < 0) continue;
    const name = c.slice(0, idx).trim();
    if (name === COOKIE_NAME) {
      return c.slice(idx + 1).trim();
    }
  }
  return null;
}

export async function getSessionIdFromRequest(request, env) {
  const secret = env && env.SESSION_SECRET;
  if (!secret) return null;
  const token = getSessionTokenFromRequest(request);
  if (!token) return null;
  const payload = await readSessionToken(token, secret);
  if (!payload || typeof payload.sid !== 'string' || !payload.sid) return null;
  return payload.sid;
}

export async function createSession(env, sid) {
  if (!env || !env.CV_DB) throw new Error('CV_DB binding missing');
  const now = nowSeconds();
  await env.CV_DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now).run();
  await env.CV_DB.prepare(
    'INSERT OR REPLACE INTO sessions (sid, created_at, expires_at) VALUES (?, ?, ?)',
  )
    .bind(sid, now, now + SESSION_TTL_SECONDS)
    .run();
}

export async function deleteSession(env, sid) {
  if (!env || !env.CV_DB || !sid) return;
  await env.CV_DB.prepare('DELETE FROM sessions WHERE sid = ?').bind(sid).run();
}

export async function isAuthenticated(request, env) {
  const secret = env && env.SESSION_SECRET;
  if (!secret || !env.CV_DB) return false;
  const sid = await getSessionIdFromRequest(request, env);
  if (!sid) return false;
  try {
    const row = await env.CV_DB.prepare(
      'SELECT sid FROM sessions WHERE sid = ? AND expires_at > ?',
    )
      .bind(sid, nowSeconds())
      .first();
    return Boolean(row);
  } catch (e) {
    return false;
  }
}

export function buildSessionCookie(token, secure) {
  const parts = [COOKIE_NAME + '=' + token, 'HttpOnly', 'Path=/', 'SameSite=Strict', 'Max-Age=' + SESSION_TTL_SECONDS];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearCookie(secure) {
  const parts = [COOKIE_NAME + '=', 'HttpOnly', 'Path=/', 'SameSite=Strict', 'Max-Age=0'];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function isHttps(request) {
  try {
    return new URL(request.url).protocol === 'https:';
  } catch (e) {
    return false;
  }
}

export function secureFlag(request) {
  return isHttps(request);
}

// Rate limiting via D1 tables created by migrations/0001_init.sql and
// migrations/0002_sessions.sql. Both limiters fail closed: if D1 is not
// available, the request is refused instead of allowed.
function rateLimited(retryAfter) {
  return { allowed: false, retryAfter };
}

export async function checkRateLimit(env, ip) {
  if (!env || !env.CV_DB) return rateLimited(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000));
  try {
    const cutoff = Date.now() - RATE_LIMIT_WINDOW_MS;
    const row = await env.CV_DB.prepare(
      'SELECT COUNT(*) AS c FROM login_attempts WHERE ip = ? AND created_at > ?',
    ).bind(ip, cutoff).first();
    const count = (row && row.c) || 0;
    if (count >= RATE_LIMIT_MAX_FAILURES) {
      return rateLimited(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000));
    }
    return { allowed: true };
  } catch (e) {
    return rateLimited(Math.ceil(RATE_LIMIT_WINDOW_MS / 1000));
  }
}

export async function recordFailedLogin(env, ip) {
  if (!env || !env.CV_DB) return;
  try {
    const cutoff = Date.now() - RATE_LIMIT_WINDOW_MS;
    await env.CV_DB.prepare('DELETE FROM login_attempts WHERE created_at < ?').bind(cutoff).run();
    await env.CV_DB.prepare('INSERT INTO login_attempts (ip, created_at) VALUES (?, ?)').bind(ip, Date.now()).run();
  } catch (e) {
    // The limiter already fails closed; nothing else to do here.
  }
}

export async function clearFailedLogins(env, ip) {
  if (!env || !env.CV_DB) return;
  try {
    await env.CV_DB.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
  } catch (e) {
    // ignore
  }
}

// Counts every publish attempt per IP, including failed ones.
export async function checkPublishRateLimit(env, ip) {
  if (!env || !env.CV_DB) return rateLimited(Math.ceil(PUBLISH_LIMIT_WINDOW_MS / 1000));
  try {
    const now = Date.now();
    const cutoff = now - PUBLISH_LIMIT_WINDOW_MS;
    await env.CV_DB.prepare('DELETE FROM publish_attempts WHERE created_at < ?').bind(cutoff).run();
    const row = await env.CV_DB.prepare(
      'SELECT COUNT(*) AS c FROM publish_attempts WHERE ip = ? AND created_at > ?',
    ).bind(ip, cutoff).first();
    const count = (row && row.c) || 0;
    if (count >= PUBLISH_LIMIT_MAX) {
      return rateLimited(Math.ceil(PUBLISH_LIMIT_WINDOW_MS / 1000));
    }
    await env.CV_DB.prepare('INSERT INTO publish_attempts (ip, created_at) VALUES (?, ?)').bind(ip, now).run();
    return { allowed: true };
  } catch (e) {
    return rateLimited(Math.ceil(PUBLISH_LIMIT_WINDOW_MS / 1000));
  }
}

export {
  PBKDF2_ITERATIONS,
  MAX_ITERATIONS,
  SESSION_TTL_SECONDS,
  COOKIE_NAME,
  RATE_LIMIT_MAX_FAILURES,
  PUBLISH_LIMIT_MAX,
};
