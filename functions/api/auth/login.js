import {
  verifyPassword,
  createSessionToken,
  createSessionId,
  createSession,
  buildSessionCookie,
  secureFlag,
  checkRateLimit,
  recordFailedLogin,
  clearFailedLogins,
} from '../../_lib/auth.js';
import { checkSameOrigin, bodyTooLarge, getClientIp } from '../../_lib/http.js';

const MAX_LOGIN_BODY_BYTES = 4 * 1024;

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

  const originError = checkSameOrigin(request);
  if (originError) {
    return json({ error: originError }, 403);
  }

  if (!env || !env.CV_DB) {
    return json({ error: 'storage_not_configured' }, 503);
  }

  if (bodyTooLarge(request, MAX_LOGIN_BODY_BYTES)) {
    return json({ error: 'payload_too_large' }, 413);
  }

  const ip = getClientIp(request);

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
  if (password.length > 1024) {
    return json({ error: 'password_too_long' }, 400);
  }

  const hash = env.ADMIN_PASSWORD_HASH;
  if (!hash) {
    return json({ error: 'auth_not_configured' }, 503);
  }

  const secret = env.SESSION_SECRET;
  if (!secret) {
    return json({ error: 'session_not_configured' }, 503);
  }

  const ok = await verifyPassword(password, hash);
  if (!ok) {
    await recordFailedLogin(env, ip);
    return json({ error: 'invalid_credentials' }, 401);
  }

  await clearFailedLogins(env, ip);

  const sid = createSessionId();
  try {
    await createSession(env, sid);
  } catch (e) {
    return json({ error: 'session_storage_error' }, 500);
  }

  const token = await createSessionToken(secret, sid);
  const secure = secureFlag(request);
  const cookie = buildSessionCookie(token, secure);

  return json({ ok: true }, 200, { 'Set-Cookie': cookie });
}
