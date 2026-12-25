import { buildClearCookie, secureFlag, getSessionIdFromRequest, deleteSession } from '../../_lib/auth.js';
import { checkSameOrigin } from '../../_lib/http.js';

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

  // Revoke the server-side session row, then clear the cookie. If revocation
  // fails, the cookie is still cleared but the response reports the failure so
  // the caller knows the token may remain valid until it expires.
  let revoked = true;
  try {
    const sid = await getSessionIdFromRequest(request, env);
    if (sid) await deleteSession(env, sid);
  } catch (e) {
    revoked = false;
  }

  const secure = secureFlag(request);
  const cookie = buildClearCookie(secure);
  if (!revoked) {
    return json({ ok: false, error: 'session_revocation_failed' }, 500, { 'Set-Cookie': cookie });
  }
  return json({ ok: true }, 200, { 'Set-Cookie': cookie });
}
