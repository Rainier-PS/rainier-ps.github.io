import { getLatestPublished } from '../../_lib/cv-storage.js';

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    },
  });
}

export async function onRequest(context) {
  const { request, env } = context;
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }
  if (request.method !== 'GET') {
    return json({ error: 'method_not_allowed' }, 405);
  }
  try {
    const row = await getLatestPublished(env);
    if (!row || !row.payload) {
      return json({ published: false }, 200);
    }
    const p = row.payload;
    return json({
      published: true,
      version: row.version,
      updated_at: row.updated_at,
      data: p.data || null,
      markup: p.markup || '',
      layout: p.layout || null,
    });
  } catch (e) {
    return json({ error: 'storage_error' }, 500);
  }
}
