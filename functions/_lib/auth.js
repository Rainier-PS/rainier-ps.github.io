// Cloudflare Access JWT verification for Pages Functions.
// Verifies the Cf-Access-Jwt-Assertion header using the team's JWKS.

const JWKS_CACHE = new Map();
const JWKS_TTL_MS = 10 * 60 * 1000;

function normalizeTeamDomain(value) {
  if (!value) return '';
  let v = String(value).trim();
  if (!/^https?:\/\//i.test(v)) v = 'https://' + v;
  return v.replace(/\/+$/, '');
}

function b64urlDecode(str) {
  const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
  const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function decodeJwtPart(str) {
  const bytes = b64urlDecode(str);
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function fetchJwks(teamDomain) {
  const now = Date.now();
  const cached = JWKS_CACHE.get(teamDomain);
  if (cached && now - cached.fetchedAt < JWKS_TTL_MS) return cached.keys;
  const url = teamDomain + '/cdn-cgi/access/certs';
  const res = await fetch(url, { cf: { cacheTtl: 300 } });
  if (!res.ok) throw new Error('JWKS fetch failed: ' + res.status);
  const json = await res.json();
  const keys = json.keys || [];
  JWKS_CACHE.set(teamDomain, { keys, fetchedAt: now });
  return keys;
}

export async function verifyAccessJwt(request, env) {
  const result = { ok: false, email: null, error: 'unauthorized' };
  const teamDomain = normalizeTeamDomain(env.ACCESS_TEAM_DOMAIN);
  const audience = env.ACCESS_AUD;
  if (!teamDomain || !audience) {
    result.error = 'access_not_configured';
    return result;
  }

  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) {
    result.error = 'missing_token';
    return result;
  }

  let header, payload;
  const parts = token.split('.');
  if (parts.length !== 3) {
    result.error = 'malformed_token';
    return result;
  }
  try {
    header = decodeJwtPart(parts[0]);
    payload = decodeJwtPart(parts[1]);
  } catch (e) {
    result.error = 'invalid_token_encoding';
    return result;
  }

  if (header.alg !== 'RS256') {
    result.error = 'unsupported_alg';
    return result;
  }

  let keys;
  try {
    keys = await fetchJwks(teamDomain);
  } catch (e) {
    result.error = 'jwks_unavailable';
    return result;
  }
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    result.error = 'unknown_key';
    return result;
  }

  let cryptoKey;
  try {
    cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
  } catch (e) {
    result.error = 'key_import_failed';
    return result;
  }

  const data = new TextEncoder().encode(parts[0] + '.' + parts[1]);
  const signature = b64urlDecode(parts[2]);
  let valid = false;
  try {
    valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, signature, data);
  } catch (e) {
    valid = false;
  }
  if (!valid) {
    result.error = 'bad_signature';
    return result;
  }

  const issuer = teamDomain + '/';
  if (payload.iss !== issuer && payload.iss !== teamDomain) {
    result.error = 'bad_issuer';
    return result;
  }

  const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  if (!aud.includes(audience)) {
    result.error = 'bad_audience';
    return result;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp < nowSec) {
    result.error = 'expired';
    return result;
  }
  if (typeof payload.nbf === 'number' && payload.nbf > nowSec + 60) {
    result.error = 'not_yet_valid';
    return result;
  }

  result.ok = true;
  result.email = payload.email || payload.sub || null;
  result.error = null;
  return result;
}
