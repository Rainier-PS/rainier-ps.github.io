const MAX_PAYLOAD_BYTES = 1024 * 1024; // 1 MB
const MAX_MARKUP_BYTES = 512 * 1024;
const MAX_PHOTO_BYTES = 300 * 1024;

const FORBIDDEN_TAGS = new Set([
  'script', 'iframe', 'object', 'embed', 'link', 'meta', 'style', 'base', 'form', 'input', 'button',
]);

function sanitizeMarkup(html) {
  if (typeof html !== 'string') return '';
  // Parse with a basic DOMParser-like approach is unavailable in Workers; use regex + iterative cleaning.
  // We perform conservative tag/attribute stripping.
  let out = html;
  // Remove forbidden tags and their content where appropriate.
  for (const tag of FORBIDDEN_TAGS) {
    const re = new RegExp('<' + tag + '\\b[^>]*>[\\s\\S]*?<\\/' + tag + '>', 'gi');
    out = out.replace(re, '');
    const selfClosing = new RegExp('<' + tag + '\\b[^>]*\\/?>', 'gi');
    out = out.replace(selfClosing, '');
  }
  // Remove on* attributes and javascript: URLs.
  out = out.replace(/\s+on[a-z]+\s*=\s*(".*?"|'.*?'|[^\s>]+)/gi, '');
  out = out.replace(/\s+contenteditable\s*=\s*(".*?"|'.*?'|[^\s>]+)/gi, '');
  out = out.replace(/(href|src|xlink:href)\s*=\s*(".*?"|'.*?'|[^\s>]+)/gi, (m, attr, val) => {
    const v = String(val).replace(/^["']|["']$/g, '');
    if (/^\s*javascript:/i.test(v)) return attr + '=""';
    return m;
  });
  // Drop any remaining <script ...> fragments.
  out = out.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  return out;
}

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function validateData(data) {
  if (!isPlainObject(data)) return 'data must be an object';
  if (typeof data.name !== 'string' || data.name.trim() === '') return 'data.name is required';
  if (data.headline !== undefined && typeof data.headline !== 'string') return 'data.headline must be a string';
  if (!Array.isArray(data.contact || [])) return 'data.contact must be an array';
  for (const arr of ['experience', 'education', 'projects', 'skills', 'awards']) {
    if (data[arr] !== undefined && !Array.isArray(data[arr])) return 'data.' + arr + ' must be an array';
  }
  if (data.languages !== undefined && typeof data.languages !== 'string') return 'data.languages must be a string';
  return null;
}

function validateLayout(layout) {
  if (!isPlainObject(layout)) return 'layout must be an object';
  return null;
}

export function validatePublishPayload(rawBody, contentType) {
  const errors = [];
  if (!contentType || !contentType.toLowerCase().includes('application/json')) {
    errors.push('content-type must be application/json');
  }
  let body;
  try {
    body = JSON.parse(rawBody);
  } catch (e) {
    return { ok: false, errors: ['invalid json'], body: null };
  }
  if (!isPlainObject(body)) {
    return { ok: false, errors: ['body must be an object'], body: null };
  }
  if (!('data' in body) || !('markup' in body) || !('layout' in body)) {
    errors.push('body must include data, markup and layout');
  }
  const dataErr = validateData(body.data);
  if (dataErr) errors.push(dataErr);
  if (typeof body.markup !== 'string') errors.push('markup must be a string');
  const layoutErr = validateLayout(body.layout);
  if (layoutErr) errors.push(layoutErr);

  const size = new TextEncoder().encode(rawBody).length;
  if (size > MAX_PAYLOAD_BYTES) errors.push('payload too large');

  if (typeof body.markup === 'string') {
    const mSize = new TextEncoder().encode(body.markup).length;
    if (mSize > MAX_MARKUP_BYTES) errors.push('markup too large');
  }
  const photo = body.layout && body.layout.photo;
  if (typeof photo === 'string' && photo.length > MAX_PHOTO_BYTES * 1.4) {
    errors.push('photo too large');
  }

  if (errors.length) return { ok: false, errors, body: null };

  // Sanitize markup before storage.
  body.markup = sanitizeMarkup(body.markup);
  return { ok: true, errors: [], body };
}

export { sanitizeMarkup, MAX_PAYLOAD_BYTES };
