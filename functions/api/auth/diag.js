import { normalizeEncodedHash, PBKDF2_ITERATIONS } from '../../_lib/auth.js';

function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function b64urlLength(value) {
  if (typeof value !== 'string') return 0;
  return value.replace(/=+$/, '').length;
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method !== 'GET') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  const raw = env && env.ADMIN_PASSWORD_HASH;
  const configured = typeof raw === 'string' && raw.length > 0;
  if (!configured) {
    return json({ configured: false, sessionSecretPresent: Boolean(env && env.SESSION_SECRET), dbPresent: Boolean(env && env.CV_DB) });
  }

  const trimmed = raw.trim();
  const normalized = normalizeEncodedHash(raw);
  const parts = normalized.split('$');
  const iterations = parts.length === 4 ? parseInt(parts[1], 10) : NaN;
  const fingerprint = (await sha256Hex(normalized)).slice(0, 12);

  return json({
    configured: true,
    rawLength: raw.length,
    normalizedLength: normalized.length,
    parts: parts.length,
    algoOk: parts[0] === 'pbkdf2-sha256',
    iterationsFinite: Number.isFinite(iterations),
    expectedIterations: iterations === PBKDF2_ITERATIONS,
    withinWorkersLimit: Number.isFinite(iterations) && iterations <= PBKDF2_ITERATIONS,
    saltLength: parts.length === 4 ? b64urlLength(parts[2]) : 0,
    hashLength: parts.length === 4 ? b64urlLength(parts[3]) : 0,
    flags: {
      trimmed: raw !== trimmed,
      quoted: trimmed.length >= 2 && ((trimmed[0] === '"' && trimmed[trimmed.length - 1] === '"') || (trimmed[0] === "'" && trimmed[trimmed.length - 1] === "'")),
      escapedDollar: raw.includes('\\$'),
      hasPrefixLine: raw.startsWith('ADMIN_PASSWORD_HASH='),
      hasWhitespaceInside: /\s/.test(normalized),
    },
    fingerprint,
    sessionSecretPresent: Boolean(env && env.SESSION_SECRET),
    dbPresent: Boolean(env && env.CV_DB),
  });
}
