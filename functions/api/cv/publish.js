import { isAuthenticated, checkPublishRateLimit } from '../../_lib/auth.js';
import { validatePublishPayload, MAX_PAYLOAD_BYTES } from '../../_lib/validation.js';
import { publishCv } from '../../_lib/cv-storage.js';
import { checkSameOrigin, bodyTooLarge, getClientIp } from '../../_lib/http.js';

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

  const originError = checkSameOrigin(request);
  if (originError) {
    return json({ error: originError }, 403);
  }

  const authed = await isAuthenticated(request, env);
  if (!authed) {
    return json({ error: 'unauthorized' }, 401);
  }

  if (bodyTooLarge(request, MAX_PAYLOAD_BYTES)) {
    return json({ error: 'payload_too_large' }, 413);
  }

  const rl = await checkPublishRateLimit(env, getClientIp(request));
  if (!rl.allowed) {
    return json({ error: 'rate_limited', retry_after: rl.retryAfter }, 429);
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
    if (typeof caches !== 'undefined') {
      try {
        await caches.default.delete(new Request(new URL('/api/cv/public', request.url).toString(), { method: 'GET' }));
      } catch (e) {
        // Cache purge is best-effort; the TTL still expires the old copy.
      }
    }
    return json({
      success: true,
      version: result.version,
      updated_at: result.updated_at,
      published_by: 'owner',
    });
  } catch (e) {
    return json({ error: 'storage_error' }, 500);
  }
}
