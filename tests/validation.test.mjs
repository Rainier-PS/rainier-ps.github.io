import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeMarkup, sanitizeStyle, validatePublishPayload } from '../functions/_lib/validation.js';

test('sanitizer removes the audit bypass payloads', () => {
  const cases = [
    '<img/src=x/onerror=alert(1)>',
    '<svg/onload=alert(1)>',
    '<a href="jav&#x61;script:alert(1)">x</a>',
  ];
  for (const input of cases) {
    const out = sanitizeMarkup(input);
    assert.ok(!/onerror/i.test(out), 'onerror survived: ' + out);
    assert.ok(!/onload/i.test(out), 'onload survived: ' + out);
    assert.ok(!/javascript:/i.test(out), 'javascript: survived: ' + out);
    assert.ok(!/<svg/i.test(out), 'svg survived: ' + out);
  }
});

test('sanitizer removes event handlers in normal and malformed attributes', () => {
  const cases = [
    '<img src=x onerror=alert(1)>',
    '<img src="x" ONERROR="alert(1)">',
    '<div onclick=alert(1)>x</div>',
    '<a href="#" onmouseover=alert(1)>x</a>',
    '<body onload=alert(1)>x</body>',
  ];
  for (const input of cases) {
    const out = sanitizeMarkup(input);
    assert.ok(!/\son[a-z]+\s*=/i.test(out), 'handler survived: ' + input + ' -> ' + out);
  }
});

test('sanitizer drops script, style, iframe and their content', () => {
  const out = sanitizeMarkup(
    '<p>ok</p><script>alert(1)</script><style>body{}</style><iframe src="x"></iframe>',
  );
  assert.equal(out, '<p>ok</p>');
});

test('sanitizer survives the nested tag probe', () => {
  const out = sanitizeMarkup('<scr<script>ipt>alert(1)</script>');
  assert.ok(!/<script/i.test(out), out);
  assert.ok(out.includes('&lt;'), out);
});

test('sanitizer blocks unsafe URL schemes and keeps safe ones', () => {
  const unsafe = [
    '<a href="javascript:alert(1)">x</a>',
    '<a href="JaVaScRiPt:alert(1)">x</a>',
    '<a href=" java\t script:alert(1)">x</a>',
    '<a href="data:text/html;base64,PHNjcmlwdD4=">x</a>',
    '<a href="vbscript:msgbox(1)">x</a>',
    '<img src="javascript:alert(1)">',
    '<img src="data:text/html;base64,PHNjcmlwdD4=">',
  ];
  for (const input of unsafe) {
    const out = sanitizeMarkup(input);
    assert.ok(!/(javascript|vbscript|data:text)/i.test(out), input + ' -> ' + out);
  }
  const safe = [
    ['<a href="https://example.com">x</a>', 'https://example.com'],
    ['<a href="/resume/">x</a>', '/resume/'],
    ['<a href="#contact">x</a>', '#contact'],
    ['<a href="mailto:a@b.co">x</a>', 'mailto:a@b.co'],
    ['<img src="data:image/png;base64,AAAA">', 'data:image/png;base64,AAAA'],
  ];
  for (const [input, expected] of safe) {
    assert.ok(sanitizeMarkup(input).includes(expected), input);
  }
});

test('sanitizer preserves legitimate CV formatting', () => {
  const input =
    '<section class="cv-section" id="experience-section"><h2>Experience</h2>' +
    '<p style="font-size: 11pt; color: #123456"><strong>Org</strong>, City — <em>Role</em></p>' +
    '<ul><li>One &amp; two</li></ul><br><hr></section>';
  const out = sanitizeMarkup(input);
  assert.equal(
    out,
    '<section class="cv-section" id="experience-section"><h2>Experience</h2>' +
      '<p style="font-size: 11pt; color: #123456"><strong>Org</strong>, City — <em>Role</em></p>' +
      '<ul><li>One &amp; two</li></ul><br><hr></section>',
  );
});

test('sanitizer drops unknown tags and attributes but keeps text', () => {
  const out = sanitizeMarkup('<video controls><p>text</p></video><p data-x="1" form="f">ok</p>');
  assert.equal(out, '<p>text</p><p>ok</p>');
});

test('CSS sanitizer blocks url(), expression and unknown properties', () => {
  assert.equal(sanitizeStyle('color: #fff; background-image: url(http://x/y)'), 'color: #fff');
  assert.equal(sanitizeStyle('width: expression(alert(1)); color: red'), 'color: red');
  assert.equal(sanitizeStyle('position: fixed; color: red'), 'color: red');
  assert.equal(sanitizeStyle('background: image-set("https://evil/x.png") 1x'), '');
  assert.equal(sanitizeStyle('background: var(--custom)'), '');
  assert.equal(sanitizeStyle('font-family: "Times New Roman", serif'), 'font-family: "Times New Roman", serif');
});

test('payload validation rejects bad bodies', () => {
  const good = {
    data: { name: 'A', contact: [] },
    markup: '<p>x</p>',
    layout: {},
  };
  const text = JSON.stringify(good);
  assert.equal(validatePublishPayload(text, 'application/json').ok, true);
  assert.equal(validatePublishPayload(text, 'text/plain').ok, false);
  assert.equal(validatePublishPayload('{', 'application/json').ok, false);
  assert.equal(validatePublishPayload(JSON.stringify({ data: { contact: [] }, markup: '', layout: {} }), 'application/json').ok, false);
  assert.equal(validatePublishPayload(JSON.stringify({ data: good.data, markup: 1, layout: {} }), 'application/json').ok, false);
  assert.equal(validatePublishPayload(JSON.stringify({ data: good.data, markup: '', layout: [] }), 'application/json').ok, false);
});

test('layout validation keeps known fields and drops unknown keys', () => {
  const layout = {
    accent: '#123456',
    split: 70,
    gap: 6,
    divider: 'accent',
    font: 'Georgia,serif',
    lineHeight: 1.4,
    sectionGaps: { 'experience-section': 5 },
    sideWidth: 340,
    sideHidden: false,
    ver: 9,
    injected: 'color: red',
  };
  const result = validatePublishPayload(
    JSON.stringify({ data: { name: 'A', contact: [] }, markup: '', layout }),
    'application/json',
  );
  assert.equal(result.ok, true);
  assert.equal(result.body.layout.accent, '#123456');
  assert.equal(result.body.layout.sectionGaps['experience-section'], 5);
  assert.equal('injected' in result.body.layout, false);
});

test('layout validation rejects CSS injection and out-of-range values', () => {
  const attempts = [
    { accent: 'red; background: url(http://evil)' },
    { accent: 'expression(alert(1))' },
    { font: 'Georgia; color: red' },
    { font: 'x' + 'y'.repeat(100) },
    { split: -5 },
    { split: 500 },
    { split: '70' },
    { gap: Infinity },
    { divider: 'dashed' },
    { sideHidden: 'yes' },
    { photo: 'javascript:alert(1)' },
    { photo: 'data:text/html;base64,AAAA' },
    { sectionGaps: { 'a;b': 2 } },
    { sectionGaps: { key: 999 } },
    { sectionGaps: [] },
  ];
  for (const layout of attempts) {
    const result = validatePublishPayload(
      JSON.stringify({ data: { name: 'A', contact: [] }, markup: '', layout }),
      'application/json',
    );
    assert.equal(result.ok, false, JSON.stringify(layout));
  }
});

test('payload validation sanitizes markup before returning it', () => {
  const result = validatePublishPayload(
    JSON.stringify({ data: { name: 'A', contact: [] }, markup: '<p onclick="x">ok</p>', layout: {} }),
    'application/json',
  );
  assert.equal(result.ok, true);
  assert.equal(result.body.markup, '<p>ok</p>');
});
