// Payload validation and allow-list HTML sanitization for the CV publisher.
//
// The sanitizer parses the input with a small HTML tokenizer and rebuilds the
// output from allow-listed tags and attributes. It never copies raw input
// tags: unsafe tags, attributes and URL schemes are dropped. This avoids the
// bypasses that come with regex stripping (for example
// `<img/src=x/onerror=alert(1)>` or `<svg/onload=alert(1)>`).

const MAX_PAYLOAD_BYTES = 1024 * 1024; // 1 MB
const MAX_MARKUP_BYTES = 512 * 1024;
const MAX_PHOTO_BYTES = 300 * 1024;
const MAX_ATTR_LENGTH = 4096;
const MAX_STYLE_LENGTH = 2000;

const ALLOWED_TAGS = new Set([
  'a', 'abbr', 'address', 'article', 'aside', 'b', 'blockquote', 'br',
  'caption', 'code', 'dd', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure',
  'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'i', 'img',
  'li', 'main', 'mark', 'ol', 'p', 'pre', 's', 'section', 'small', 'span',
  'strong', 'sub', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead',
  'tr', 'u', 'ul', 'font',
]);

const VOID_TAGS = new Set(['br', 'hr', 'img', 'wbr']);

// Content inside these elements is dropped completely, not rendered as text.
const RAW_TEXT_TAGS = new Set([
  'script', 'style', 'iframe', 'xmp', 'noembed', 'noframes', 'plaintext',
  'noscript', 'title', 'textarea',
]);

const GLOBAL_ATTRS = new Set(['class', 'id', 'style', 'title', 'dir', 'lang']);

const TAG_ATTRS = {
  a: new Set(['href']),
  img: new Set(['src', 'alt', 'width', 'height']),
  font: new Set(['size', 'color', 'face']),
  td: new Set(['colspan', 'rowspan']),
  th: new Set(['colspan', 'rowspan']),
  ol: new Set(['start']),
  li: new Set(['value']),
};

const ALLOWED_CSS_PROPS = new Set([
  'background', 'background-color', 'border', 'border-bottom', 'border-color',
  'border-left', 'border-radius', 'border-right', 'border-style', 'border-top',
  'border-width', 'break-after', 'break-before', 'break-inside', 'color',
  'font', 'font-family', 'font-size', 'font-style', 'font-variant',
  'font-weight', 'height', 'letter-spacing', 'line-height', 'list-style',
  'list-style-position', 'list-style-type', 'margin', 'margin-bottom',
  'margin-left', 'margin-right', 'margin-top', 'page-break-after',
  'page-break-before', 'page-break-inside', 'padding', 'padding-bottom',
  'padding-left', 'padding-right', 'padding-top', 'text-align',
  'text-decoration', 'text-decoration-color', 'text-decoration-line',
  'text-transform', 'vertical-align', 'white-space', 'width', 'word-spacing',
]);

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", colon: ':', tab: '\t',
  newline: '\n', sol: '/', bsol: '\\', nbsp: '\u00a0',
};

function decodeEntities(value) {
  return String(value)
    .replace(/&#x([0-9a-f]+);?/gi, (m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);?/g, (m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&([a-z]+);?/gi, (m, name) => {
      const key = String(name).toLowerCase();
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, key) ? NAMED_ENTITIES[key] : m;
    });
}

function escapeText(value) {
  // Only '<' and '>' can start markup. '&' is left alone so that entities
  // produced by the browser serializer (for example &amp;) are not doubled.
  return String(value).replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function splitStyleDeclarations(value) {
  const parts = [];
  let current = '';
  let quote = '';
  let depth = 0;
  for (const ch of String(value)) {
    if (quote) {
      current += ch;
      if (ch === quote) quote = '';
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      current += ch;
    } else if (ch === '(') {
      depth++;
      current += ch;
    } else if (ch === ')') {
      depth = Math.max(0, depth - 1);
      current += ch;
    } else if (ch === ';' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current);
  return parts;
}

export function sanitizeStyle(value) {
  const out = [];
  for (const decl of splitStyleDeclarations(value)) {
    const idx = decl.indexOf(':');
    if (idx < 1) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    let val = decl.slice(idx + 1).trim();
    if (!ALLOWED_CSS_PROPS.has(prop)) continue;
    if (!val || val.length > MAX_STYLE_LENGTH) continue;
    if (/[<>\\{}]|url\s*\(|image-set\s*\(|cross-fade\s*\(|element\s*\(|paint\s*\(|expression\s*\(|@import|javascript:|behavior\s*:|-moz-binding|var\s*\(\s*--/i.test(val)) continue;
    val = val.replace(/!important/gi, '').trim();
    if (!val) continue;
    if (!/^[#a-zA-Z0-9\s,.%'"()+\-*/]+$/.test(val)) continue;
    out.push(prop + ': ' + val);
  }
  return out.join('; ');
}

function isSafeUrl(value, kind) {
  const decoded = decodeEntities(value).replace(/[\u0000-\u0020\u007f]+/g, '').toLowerCase();
  if (!decoded) return false;
  if (kind === 'img') {
    if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,/.test(decoded)) return true;
    return /^(https?:|\/|\.\/|\.\.\/)/.test(decoded);
  }
  return /^(https?:|mailto:|tel:)/.test(decoded) || /^[#/?]/.test(decoded) || /^\.{0,2}\//.test(decoded);
}

function sanitizeAttr(name, value, tag) {
  if (name === 'id') {
    return /^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(value) ? value : '';
  }
  if (name === 'class') {
    return /^[A-Za-z0-9 _-]{0,200}$/.test(value) ? value : '';
  }
  if (name === 'style') return sanitizeStyle(value);
  if (name === 'title' || name === 'alt' || name === 'lang') {
    return value.length <= 300 ? value : '';
  }
  if (name === 'dir') return /^(ltr|rtl|auto)$/i.test(value) ? value.toLowerCase() : '';
  if (name === 'href') return isSafeUrl(value, 'a') ? value : '';
  if (name === 'src') return isSafeUrl(value, 'img') ? value : '';
  if (name === 'width' || name === 'height') return /^\d{1,4}%?$/.test(value) ? value : '';
  if (name === 'colspan' || name === 'rowspan') return /^\d{1,3}$/.test(value) ? value : '';
  if (name === 'start' || name === 'value') return /^-?\d{1,6}$/.test(value) ? value : '';
  if (name === 'size') return /^([1-7]|[1-9]\d{0,2})$/.test(value) ? value : '';
  if (name === 'color') return /^#[0-9a-f]{3,8}$/i.test(value) ? value : '';
  if (name === 'face') return /^[A-Za-z0-9 ,'-]{1,80}$/.test(value) ? value : '';
  return '';
}

function parseTag(source, start) {
  let i = start + 1;
  const nameStart = i;
  while (i < source.length && /[A-Za-z0-9:-]/.test(source[i])) i++;
  if (i === nameStart) return null;
  const name = source.slice(nameStart, i).toLowerCase();
  const attrs = [];
  while (i < source.length) {
    while (i < source.length && /\s/.test(source[i])) i++;
    if (i >= source.length) return null;
    const ch = source[i];
    if (ch === '<') return null;
    if (ch === '>') {
      i++;
      return { name, attrs, next: i };
    }
    if (ch === '/') {
      if (source[i + 1] === '>') {
        i += 2;
        return { name, attrs, next: i };
      }
      // A stray slash before an attribute name: browsers treat the slash as
      // part of the tag syntax and keep reading attributes.
      i++;
      continue;
    }
    const attrStart = i;
    while (i < source.length && !/[\s=/>]/.test(source[i])) {
      if (source[i] === '<') return null;
      i++;
    }
    if (i === attrStart) {
      i++;
      continue;
    }
    const attrName = source.slice(attrStart, i).toLowerCase();
    while (i < source.length && /\s/.test(source[i])) i++;
    let value = '';
    if (source[i] === '=') {
      i++;
      while (i < source.length && /\s/.test(source[i])) i++;
      if (i >= source.length) return null;
      const quote = source[i];
      if (quote === '"' || quote === "'") {
        i++;
        const valueStart = i;
        while (i < source.length && source[i] !== quote) i++;
        if (i >= source.length) return null;
        value = source.slice(valueStart, i);
        i++;
      } else {
        const valueStart = i;
        while (i < source.length && !/[\s>]/.test(source[i])) i++;
        value = source.slice(valueStart, i);
      }
    }
    attrs.push([attrName, value]);
  }
  return null;
}

export function sanitizeMarkup(html) {
  if (typeof html !== 'string' || !html) return '';
  let out = '';
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      out += escapeText(html.slice(i));
      break;
    }
    if (lt > i) out += escapeText(html.slice(i, lt));
    i = lt;

    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      i = end < 0 ? html.length : end + 3;
      continue;
    }
    if (/^<[!?]/.test(html.slice(i, i + 2))) {
      const end = html.indexOf('>', i);
      i = end < 0 ? html.length : end + 1;
      continue;
    }
    if (html[i + 1] === '/') {
      const match = /^<\/([A-Za-z][A-Za-z0-9:-]*)\s*>?/.exec(html.slice(i));
      if (!match) {
        out += '&lt;';
        i++;
        continue;
      }
      const name = match[1].toLowerCase();
      i += match[0].length;
      if (ALLOWED_TAGS.has(name) && !VOID_TAGS.has(name)) out += '</' + name + '>';
      continue;
    }

    const tag = parseTag(html, i);
    if (!tag) {
      out += '&lt;';
      i++;
      continue;
    }
    i = tag.next;
    const name = tag.name;

    if (RAW_TEXT_TAGS.has(name)) {
      const close = new RegExp('</' + name + '\\s*>', 'i');
      const rest = html.slice(i);
      const match = close.exec(rest);
      i = match ? i + match.index + match[0].length : html.length;
      continue;
    }
    if (!ALLOWED_TAGS.has(name)) continue;

    let tagOut = '<' + name;
    const allowed = TAG_ATTRS[name] || new Set();
    const seen = new Set();
    for (const [attrName, attrValue] of tag.attrs) {
      if (seen.has(attrName)) continue;
      if (!GLOBAL_ATTRS.has(attrName) && !allowed.has(attrName)) continue;
      seen.add(attrName);
      if (attrValue.length > MAX_ATTR_LENGTH) continue;
      const clean = sanitizeAttr(attrName, attrValue, name);
      if (!clean) continue;
      tagOut += ' ' + attrName + '="' + escapeAttr(clean) + '"';
    }
    tagOut += '>';
    out += tagOut;

    if (out.length > MAX_MARKUP_BYTES) return '';
  }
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

// Explicit layout schema. Unknown keys are dropped and invalid values reject
// the payload, so layout values cannot inject CSS declarations.
const LAYOUT_NUMBERS = {
  ver: [0, 1000],
  split: [20, 90],
  headerSplit: [20, 90],
  gap: [0, 40],
  headerGap: [0, 40],
  marginTop: [0, 50],
  marginRight: [0, 50],
  marginBottom: [0, 50],
  marginLeft: [0, 50],
  space: [0, 40],
  sideSpace: [0, 40],
  weight: [0, 10],
  headingGap: [0, 30],
  sideHeadingGap: [0, 30],
  lineHeight: [0.8, 2.5],
  sideLineHeight: [0.8, 2.5],
  entryGap: [0, 30],
  sideEntryGap: [0, 30],
  titleGap: [0, 15],
  sideTitleGap: [0, 15],
  headerContentGap: [0, 40],
  sideWidth: [100, 800],
};

const FONT_VALUE = /^[A-Za-z0-9 ,'"-]{1,80}$/;
const ACCENT_VALUE = /^#[0-9a-fA-F]{3,8}$/;
const DIVIDERS = new Set(['none', 'solid', 'subtle', 'accent']);
const PHOTO_VALUE = /^data:image\/(png|jpe?g|gif|webp|avif);base64,[A-Za-z0-9+/]+={0,2}$/;
const SECTION_KEY = /^[A-Za-z0-9 _-]{1,64}$/;

function validateLayout(layout) {
  if (!isPlainObject(layout)) return { error: 'layout must be an object', order: null };
  const clean = {};
  for (const [field, [min, max]] of Object.entries(LAYOUT_NUMBERS)) {
    if (!(field in layout)) continue;
    const value = layout[field];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
      return { error: 'layout.' + field + ' is invalid', order: null };
    }
    clean[field] = value;
  }
  if ('sideHidden' in layout) {
    if (typeof layout.sideHidden !== 'boolean') {
      return { error: 'layout.sideHidden is invalid', order: null };
    }
    clean.sideHidden = layout.sideHidden;
  }
  if ('divider' in layout) {
    if (typeof layout.divider !== 'string' || !DIVIDERS.has(layout.divider)) {
      return { error: 'layout.divider is invalid', order: null };
    }
    clean.divider = layout.divider;
  }
  if ('accent' in layout) {
    if (typeof layout.accent !== 'string' || !ACCENT_VALUE.test(layout.accent)) {
      return { error: 'layout.accent is invalid', order: null };
    }
    clean.accent = layout.accent;
  }
  if ('font' in layout) {
    if (typeof layout.font !== 'string' || !FONT_VALUE.test(layout.font)) {
      return { error: 'layout.font is invalid', order: null };
    }
    clean.font = layout.font;
  }
  if ('photo' in layout) {
    const photo = layout.photo;
    if (typeof photo !== 'string') {
      return { error: 'layout.photo is invalid', order: null };
    }
    if (photo && !PHOTO_VALUE.test(photo)) {
      return { error: 'layout.photo is invalid', order: null };
    }
    clean.photo = photo;
  }
  if ('sectionGaps' in layout) {
    const gaps = layout.sectionGaps;
    if (!isPlainObject(gaps) || Object.keys(gaps).length > 50) {
      return { error: 'layout.sectionGaps is invalid', order: null };
    }
    const cleanGaps = {};
    for (const [key, value] of Object.entries(gaps)) {
      if (!SECTION_KEY.test(key)) return { error: 'layout.sectionGaps key is invalid', order: null };
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 40) {
        return { error: 'layout.sectionGaps.' + key + ' is invalid', order: null };
      }
      cleanGaps[key] = value;
    }
    clean.sectionGaps = cleanGaps;
  }
  return { error: null, order: clean };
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
  const layoutResult = validateLayout(body.layout);
  if (layoutResult.error) errors.push(layoutResult.error);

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

  body.markup = sanitizeMarkup(body.markup);
  body.layout = layoutResult.order;
  return { ok: true, errors: [], body };
}

export {
  MAX_PAYLOAD_BYTES,
  MAX_MARKUP_BYTES,
  MAX_PHOTO_BYTES,
  ALLOWED_TAGS,
};
