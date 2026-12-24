import { verifyAccessJwt } from '../../_lib/auth.js';
import { validatePublishPayload } from '../../_lib/validation.js';
import { publishCv } from '../../_lib/cv-storage.js';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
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

  // CSRF / origin check.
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

  // Authentication.
  const auth = await verifyAccessJwt(request, env);
  if (!auth.ok) {
    return json({ error: 'unauthorized', reason: auth.error }, 401);
  }

  const contentType = request.headers.get('Content-Type') || '';
  let rawBody;
  try {
    rawBody = await request.text();
  } catch (e) {
    return json({ error: 'unreadable_body' }, 400);
  }
  if (!rawBody) {
    return json({ error: 'empty_body' }, 400);
  }

  const validation = validatePublishPayload(rawBody, contentType);
  if (!validation.ok) {
    return json({ error: 'invalid_payload', details: validation.errors }, 400);
  }

  try {
    const result = await publishCv(env, validation.body);
    return json({
      success: true,
      version: result.version,
      updated_at: result.updated_at,
      published_by: auth.email,
    });
  } catch (e) {
    return json({ error: 'storage_error' }, 500);
  }
}
