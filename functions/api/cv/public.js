import { getLatestPublished } from '../../_lib/cv-storage.js';

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, If-None-Match',
      },
    });
  }
  if (request.method !== 'GET') {
    return new Response(JSON.stringify({ error: 'method_not_allowed' }), {
      status: 405,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }

  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKey = new Request(new URL('/api/cv/public', request.url).toString(), { method: 'GET' });
  if (cache) {
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
  }

  try {
    const row = await getLatestPublished(env);
    if (!row || !row.payload) {
      const response = new Response(JSON.stringify({ published: false }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=30',
          ETag: '"0"',
          'Access-Control-Allow-Origin': '*',
        },
      });
      if (cache) context.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }
    const etag = '"' + row.version + '"';
    if (request.headers.get('If-None-Match') === etag) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: etag,
          'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
          'Access-Control-Allow-Origin': '*',
        },
      });
    }
    const p = row.payload;
    const response = new Response(
      JSON.stringify({
        published: true,
        version: row.version,
        updated_at: row.updated_at,
        data: p.data || null,
        markup: p.markup || '',
        layout: p.layout || null,
      }),
      {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
          ETag: etag,
          'Access-Control-Allow-Origin': '*',
        },
      },
    );
    if (cache) context.waitUntil(cache.put(cacheKey, response.clone()));
    return response;
  } catch (e) {
    return new Response(JSON.stringify({ error: 'storage_error' }), {
      status: 500,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      },
    });
  }
}
