export async function getLatestPublished(env) {
  if (!env || !env.CV_DB) throw new Error('CV_DB binding missing');
  const row = await env.CV_DB.prepare(
    'SELECT payload, updated_at, version FROM cv_publications WHERE id = 1',
  ).first();
  if (!row) return null;
  let payload;
  try {
    payload = JSON.parse(row.payload);
  } catch (e) {
    payload = null;
  }
  return {
    payload,
    updated_at: row.updated_at,
    version: row.version,
  };
}

export async function publishCv(env, body) {
  if (!env || !env.CV_DB) throw new Error('CV_DB binding missing');

  const existing = await env.CV_DB.prepare(
    'SELECT version FROM cv_publications WHERE id = 1',
  ).first();
  const nextVersion = existing ? (existing.version || 0) + 1 : 1;
  const now = new Date().toISOString();

  const payload = JSON.stringify({
    data: body.data,
    markup: body.markup,
    layout: body.layout,
  });

  await env.CV_DB.prepare(
    `INSERT INTO cv_publications (id, payload, updated_at, version)
     VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       payload = excluded.payload,
       updated_at = excluded.updated_at,
       version = excluded.version`,
  )
    .bind(payload, now, nextVersion)
    .run();

  return { updated_at: now, version: nextVersion };
}
