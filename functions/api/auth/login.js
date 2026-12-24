import {
  verifyPassword,
  createSessionToken,
  buildSessionCookie,
  secureFlag,
  checkRateLimit,
  recordFailedLogin,
  clearFailedLogins,
} from '../../_lib/auth.js';

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }
  if (request.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  // CSRF / origin check (same as publish).
  const origin = request.headers.get('Origin');
  const requestUrl = new URL(request.url);
  if (origin) {
    let originHost;
    try {
      originHost = new URL(origin).host;
    } catch (e) {
      return json({ error: 'bad_origin' }, 403);
    }
    if (originHost !== requestUrl.host) {
      return json({ error: 'forbidden_origin' }, 403);
    }
  }

  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';

  const rl = await checkRateLimit(env, ip);
  if (!rl.allowed) {
    return json({ error: 'rate_limited', retry_after: rl.retryAfter }, 429);
  }

  let body;
  try {
    body = await request.json();
  } catch (e) {
    return json({ error: 'invalid_json' }, 400);
  }
  const password = body && typeof body.password === 'string' ? body.password : '';
  if (!password) {
    return json({ error: 'password_required' }, 400);
  }

  const hash = env && env.ADMIN_PASSWORD_HASH;
  if (!hash) {
    return json({ error: 'auth_not_configured' }, 503);
  }

  const ok = await verifyPassword(password, hash);
  if (!ok) {
    await recordFailedLogin(env, ip);
    return json({ error: 'invalid_credentials' }, 401);
  }

  await clearFailedLogins(env, ip);

  const secret = env.SESSION_SECRET;
  if (!secret) {
    return json({ error: 'session_not_configured' }, 503);
  }

  const token = await createSessionToken(secret);
  const secure = secureFlag(request);
  const cookie = buildSessionCookie(token, secure);

  return json({ ok: true }, 200, { 'Set-Cookie': cookie });
}
