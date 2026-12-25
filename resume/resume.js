(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const loading = $('loading');
  const empty = $('empty');
  const error = $('error');
  const wrap = $('paper-wrap');
  const page = $('cv');
  const stage = $('resume-stage');

  function sanitize(html) {
    const t = document.createElement('template');
    t.innerHTML = String(html ?? '');
    t.content.querySelectorAll('script,iframe,object,embed,link,meta,style,base,form').forEach((n) => n.remove());
    t.content.querySelectorAll('.header-handle,.column-handle,.header-content-guide,.section-resize-guide,.margin-guide,.photo-hint').forEach((n) => n.remove());
    t.content.querySelectorAll('*').forEach((el) => {
      [...el.attributes].forEach((a) => {
        if (/^on/i.test(a.name)) el.removeAttribute(a.name);
        if (a.name.toLowerCase() === 'contenteditable') el.removeAttribute(a.name);
        if (a.value && /javascript:/i.test(a.value)) el.removeAttribute(a.name);
      });
    });
    const pageEl = t.content.querySelector('#cv');
    if (pageEl) pageEl.setAttribute('contenteditable', 'false');
    return t.innerHTML;
  }

  function applyLayout(layout) {
    if (!layout || !page) return;
    const L = layout;
    page.style.setProperty('--page-mt', (L.marginTop ?? 10) + 'mm');
    page.style.setProperty('--page-mr', (L.marginRight ?? 12.5) + 'mm');
    page.style.setProperty('--page-mb', (L.marginBottom ?? 0) + 'mm');
    page.style.setProperty('--page-ml', (L.marginLeft ?? 12.5) + 'mm');
    page.style.setProperty('--section-space', (L.space ?? 6.7) + 'mm');
    page.style.setProperty('--divider-width', (L.weight ?? 1) + 'px');
    page.style.setProperty('--accent', L.accent || '#1478d4');
    page.style.setProperty('--paper-font', L.font || 'Georgia,serif');
    page.style.setProperty('--heading-gap', (L.headingGap ?? 3.8) + 'mm');
    page.style.setProperty('--body-line-height', L.lineHeight ?? 1.4);
    page.style.setProperty('--entry-gap', (L.entryGap ?? 4) + 'mm');
    page.style.setProperty('--title-gap', (L.titleGap ?? 1) + 'mm');
    page.style.setProperty('--header-content-gap', (L.headerContentGap ?? 7) + 'mm');
    page.classList.remove('divider-none', 'divider-solid', 'divider-subtle', 'divider-accent');
    page.classList.add('divider-' + (L.divider || 'none'));
    const columns = page.querySelector('.cv-columns');
    if (columns) {
      columns.style.gridTemplateColumns = `minmax(0,${L.split ?? 70}fr) minmax(0,${100 - (L.split ?? 70)}fr)`;
      columns.style.columnGap = (L.gap ?? 6) + 'mm';
    }
    const header = page.querySelector('.cv-header');
    if (header) {
      header.style.gridTemplateColumns = `minmax(0,${L.headerSplit ?? 73}fr) minmax(0,${100 - (L.headerSplit ?? 73)}fr)`;
      const photoColumn = header.querySelector('.photo-column');
      if (photoColumn) photoColumn.style.gridColumn = '2';
      header.style.columnGap = (L.headerGap ?? 6) + 'mm';
    }
    const sideColumn = page.querySelector('.side-column');
    if (sideColumn) {
      sideColumn.style.setProperty('--section-space', (L.sideSpace ?? 6) + 'mm');
      sideColumn.style.setProperty('--heading-gap', (L.sideHeadingGap ?? 3) + 'mm');
      sideColumn.style.setProperty('--body-line-height', L.sideLineHeight ?? 1.36);
      sideColumn.style.setProperty('--entry-gap', (L.sideEntryGap ?? 3) + 'mm');
      sideColumn.style.setProperty('--title-gap', (L.sideTitleGap ?? 1) + 'mm');
    }
    page.querySelectorAll('.cv-section').forEach((sec) => {
      const side = !!sec.closest('.side-column');
      const key = sec.id || ((sec.querySelector('h2') && sec.querySelector('h2').textContent) || 'section').trim().toLowerCase();
      const ov = L.sectionGaps && L.sectionGaps[key];
      const v = (ov === undefined || ov === null || ov === '') ? (side ? (L.sideSpace ?? 6) : (L.space ?? 6.7)) : +ov;
      sec.style.setProperty('--section-space', v + 'mm');
    });
    // photo
    const img = page.querySelector('#photo');
    const hint = page.querySelector('.photo-hint');
    const src = L.photo || '';
    if (img) {
      if (src) { img.src = src; img.hidden = false; if (hint) hint.hidden = true; }
      else { img.hidden = true; img.removeAttribute('src'); if (hint) hint.hidden = false; }
    }
  }

  // Scale the A4 sheet to the available width. The wrap gets the scaled size
  // so the page keeps its place in the document and the body can scroll.
  let fitFrame = 0;
  function fitPaper() {
    if (!stage || !wrap || !page || wrap.hidden) return;
    const styles = getComputedStyle(stage);
    const padding =
      (parseFloat(styles.paddingLeft) || 0) + (parseFloat(styles.paddingRight) || 0);
    const available = Math.max(140, stage.clientWidth - padding);
    const pageWidth = page.offsetWidth || 794;
    const pageHeight = page.offsetHeight || 1123;
    const scale = Math.min(1, available / pageWidth);
    wrap.style.width = Math.round(pageWidth * scale) + 'px';
    wrap.style.height = Math.round(pageHeight * scale) + 'px';
    page.style.transform = scale < 0.999 ? 'scale(' + scale + ')' : '';
  }
  function scheduleFit() {
    if (fitFrame) cancelAnimationFrame(fitFrame);
    fitFrame = requestAnimationFrame(() => {
      fitFrame = 0;
      fitPaper();
    });
  }
  window.addEventListener('resize', scheduleFit);
  window.addEventListener('orientationchange', scheduleFit);

  function show(state) {
    loading.hidden = state !== 'loading';
    empty.hidden = state !== 'empty';
    error.hidden = state !== 'error';
    wrap.hidden = state !== 'ready';
  }

  const CACHE_KEY = 'cv-public-cache-v1:' + location.origin;
  const CACHE_TTL_MS = 5 * 60 * 1000;
  let memoryCache = null;

  function readCache() {
    if (memoryCache && Date.now() - memoryCache.savedAt < CACHE_TTL_MS) return memoryCache;
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const entry = JSON.parse(raw);
      if (!entry || Date.now() - entry.savedAt >= CACHE_TTL_MS) return null;
      memoryCache = entry;
      return entry;
    } catch (e) {
      return null;
    }
  }

  function writeCache(version, json) {
    const entry = { version, savedAt: Date.now(), json };
    memoryCache = entry;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(entry));
    } catch (e) {
      // Session storage can be full or disabled; the in-memory copy still works.
    }
  }

  function render(json) {
    if (!json.published) { show('empty'); return; }
    document.title = (json.data && json.data.name ? json.data.name + ' — CV' : 'CV');
    page.innerHTML = sanitize(json.markup || '');
    page.contentEditable = 'false';
    applyLayout(json.layout);
    show('ready');
    fitPaper();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(scheduleFit);
  }

  function readAnyCache() {
    if (memoryCache) return memoryCache;
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const entry = JSON.parse(raw);
      if (!entry) return null;
      memoryCache = entry;
      return entry;
    } catch (e) {
      return null;
    }
  }

  async function load() {
    const cached = readAnyCache();
    if (cached && cached.json && cached.json.published) {
      render(cached.json);
      // A fresh cache avoids another network request entirely.
      if (Date.now() - cached.savedAt < CACHE_TTL_MS) return;
      // Stale cache: revalidate in the background without blocking the view.
      try {
        const res = await fetch('/api/cv/public', {
          cache: 'no-store',
          headers: cached.version ? { 'If-None-Match': '"' + cached.version + '"' } : undefined,
        });
        if (res.status === 304) {
          cached.savedAt = Date.now();
          memoryCache = cached;
          try { localStorage.setItem(CACHE_KEY, JSON.stringify(cached)); } catch (e) {}
          return;
        }
        if (!res.ok) return;
        const json = await res.json();
        if (json.version !== cached.version || json.updated_at !== cached.json.updated_at) {
          writeCache(json.version, json);
          render(json);
        } else {
          cached.savedAt = Date.now();
          memoryCache = cached;
          try { localStorage.setItem(CACHE_KEY, JSON.stringify(cached)); } catch (e) {}
        }
      } catch (e) {
        // Keep showing the cached copy when the network check fails.
      }
      return;
    }

    show('loading');
    try {
      const res = await fetch('/api/cv/public', { cache: 'no-store' });
      if (!res.ok) throw new Error('http ' + res.status);
      const json = await res.json();
      writeCache(json.version, json);
      render(json);
    } catch (e) {
      show('error');
    }
  }

  const printBtn = $('print-btn');
  if (printBtn) printBtn.addEventListener('click', () => window.print());

  load();
})();
