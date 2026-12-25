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

// Publishes the CV in one atomic batch. The version is incremented by SQL
// (version = version + 1), so two concurrent publishes cannot produce the
// same version number. The second statement reads the row that the first
// statement just wrote inside the same transaction.
export async function publishCv(env, body) {
  if (!env || !env.CV_DB) throw new Error('CV_DB binding missing');

  const now = new Date().toISOString();
  const payload = JSON.stringify({
    data: body.data,
    markup: body.markup,
    layout: body.layout,
  });

  const [writeResult, readResult] = await env.CV_DB.batch([
    env.CV_DB.prepare(
      `INSERT INTO cv_publications (id, payload, updated_at, version)
       VALUES (1, ?, ?, 1)
       ON CONFLICT(id) DO UPDATE SET
         payload = excluded.payload,
         updated_at = excluded.updated_at,
         version = cv_publications.version + 1`,
    ).bind(payload, now),
    env.CV_DB.prepare(
      'SELECT version, updated_at FROM cv_publications WHERE id = 1',
    ),
  ]);

  if (writeResult && writeResult.error) throw new Error(writeResult.error);
  if (readResult && readResult.error) throw new Error(readResult.error);

  const row = readResult && readResult.results && readResult.results[0];
  if (!row) throw new Error('publish result missing');

  return { updated_at: row.updated_at, version: row.version };
}
