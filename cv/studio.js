(() => {
  "use strict";
  const $ = (id) => document.getElementById(id),
    key = "rainier-cv-editor-v3";
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const original = clone(window.CV_DATA);
  let data = clone(original);
  const defaultPhoto =
    typeof window.CV_DEFAULT_PHOTO === "string" ? window.CV_DEFAULT_PHOTO : "";
  const defaults = {
    ver: 9,
    sectionGaps: {},
    split: 70,
    gap: 6,
    divider: "none",
    weight: 1,
    space: 6.7,
    font: "Georgia,serif",
    accent: "#1478d4",
    headerSplit: 73,
    sideWidth: 340,
    sideHidden: false,
    headerGap: 6,
    headerContentGap: 7,
    photo: defaultPhoto,
    marginTop: 10,
    marginRight: 12.5,
    marginBottom: 0,
    marginLeft: 12.5,
    headingGap: 3.8,
    lineHeight: 1.4,
    entryGap: 4,
    titleGap: 1,
    sideSpace: 6,
    sideHeadingGap: 3,
    sideLineHeight: 1.36,
    sideEntryGap: 3,
    sideTitleGap: 1,
  };
  const oldDefaults = {
    headerContentGap: 9.3,
    space: 10,
    headingGap: 5.1,
    lineHeight: 1.42,
    entryGap: 6.3,
    titleGap: 1.2,
    sideSpace: 9.2,
    sideHeadingGap: 4.2,
    sideLineHeight: 1.42,
    sideEntryGap: 6.3,
    sideTitleGap: 1.2,
  };
  let layout = { ...defaults, sectionGaps: {} };
  const page = $("cv");
  let columns, handle, header, headerHandle, sideColumn;
  const esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  function sanitize(html) {
    const t = document.createElement("template");
    t.innerHTML = String(html ?? "");
    t.content
      .querySelectorAll("script,iframe,object,embed,link,meta")
      .forEach((n) => n.remove());
    t.content.querySelectorAll("*").forEach((el) => {
      [...el.attributes].forEach((a) => {
        if (/^on/i.test(a.name)) el.removeAttribute(a.name);
        if (a.value && /javascript:/i.test(a.value)) el.removeAttribute(a.name);
      });
    });
    return t.innerHTML;
  }
  function el(parent, tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html !== undefined) n.innerHTML = sanitize(html);
    parent.append(n);
    return n;
  }
  function render(d) {
    $("name").textContent = d.name || "";
    $("headline").textContent = d.headline || "";
    $("contact").replaceChildren();
    (d.contact || []).forEach((s) => {
      el($("contact"), "div", "", esc(s));
    });
    $("experience").replaceChildren();
    (d.experience || []).forEach((x) => {
      const e = el($("experience"), "article", "entry");
      el(
        e,
        "p",
        "entry-title",
        `<strong>${esc(x.organization)}</strong>, ${esc(x.location)} — <em>${esc(x.role)}</em>`,
      );
      el(e, "p", "entry-date", esc(x.date));
      el(e, "p", "entry-description", esc(x.description));
    });
    $("education").replaceChildren();
    (d.education || []).forEach((x) => {
      const e = el($("education"), "article", "entry");
      el(
        e,
        "p",
        "entry-title",
        `<strong>${esc(x.institution)}</strong>, ${esc(x.level)}`,
      );
      el(e, "p", "entry-date", esc(x.date));
    });
    $("projects").replaceChildren();
    (d.projects || []).forEach((x) => {
      const e = el($("projects"), "article", "entry");
      el(e, "p", "entry-title", `<strong>${esc(x.name)}</strong>`);
      el(e, "p", "entry-description", esc(x.description));
    });
    $("skills").replaceChildren();
    (d.skills || []).forEach((x) => {
      const e = el($("skills"), "div", "skill-item"),
        p = el(e, "p");
      el(p, "strong", "", esc(x[0]) + ": ");
      p.append(document.createTextNode(x[1]));
    });
    $("awards").replaceChildren();
    (d.awards || []).forEach((s) => {
      const e = el($("awards"), "article", "entry"),
        p = el(e, "p", "entry-title"),
        i = s.indexOf(" — ");
      if (i > 0) {
        el(p, "strong", "", esc(s.slice(0, i)));
        p.append(document.createTextNode(s.slice(i)));
      } else p.textContent = s;
    });
    $("languages").textContent = d.languages || "";
    addSectionGuides();
  }
  function sectionKey(sec) {
    const h = sec.querySelector("h2");
    return sec.id || ((h && h.textContent) || "section").trim().toLowerCase();
  }
  function pageScale() {
    const r = page.getBoundingClientRect();
    return r.width ? r.width / 793.7 : 1;
  }
  function announce(msg) {
    const n = $("live-status");
    if (n) n.textContent = msg;
  }
  let toastTimer = null;
  function showToast(msg, type) {
    const toast = $("toast"),
      message = $("toast-message");
    if (!toast || !message) return;
    message.textContent = msg;
    toast.classList.remove("toast-success", "toast-error", "toast-info");
    toast.classList.add(
      type === "error"
        ? "toast-error"
        : type === "success"
          ? "toast-success"
          : "toast-info",
    );
    toast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 4000);
  }
  const toastClose = $("toast-close");
  if (toastClose) {
    toastClose.addEventListener("click", () => {
      const toast = $("toast");
      if (toast) toast.hidden = true;
      if (toastTimer) clearTimeout(toastTimer);
    });
  }
  function applyFit() {
    const app = document.querySelector(".app"),
      stage = document.querySelector(".paper-stage");
    if (!app || !stage) return;
    const cs = getComputedStyle(stage),
      pad =
        (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const k = Math.max(0.3, Math.min(4, (stage.clientWidth - pad - 2) / 793.7)),
      q = Math.round(k * 1000) / 1000;
    app.style.setProperty("--fit", q >= 0.999 ? "1" : String(q));
    const wrap = stage.querySelector(".paper-wrap"),
      pg = stage.querySelector(".cv-page");
    if (wrap) {
      wrap.style.width = 210 * q + "mm";
      wrap.style.height = 297 * q + "mm";
    }
    if (pg) pg.style.transform = "scale(" + q + ")";
  }
  let fitFrame = 0;
  let zoomMode = "percent";
  let zoomPercent = 100;
  function applyZoomPercent(pct) {
    const app = document.querySelector(".app"),
      stage = document.querySelector(".paper-stage");
    if (!app || !stage) return;
    const scale = Math.max(0.1, Math.min(4, (parseFloat(pct) || 100) / 100)),
      q = Math.round(scale * 1000) / 1000;
    zoomPercent = q * 100;
    app.style.setProperty("--fit", q >= 0.999 ? "1" : String(q));
    const wrap = stage.querySelector(".paper-wrap"),
      pg = stage.querySelector(".cv-page");
    if (wrap) {
      wrap.style.width = 210 * q + "mm";
      wrap.style.height = 297 * q + "mm";
    }
    if (pg) pg.style.transform = "scale(" + q + ")";
  }
  function applyZoom() {
    if (zoomMode === "fit") applyFit();
    else applyZoomPercent(zoomPercent);
  }
  function fitSoon() {
    if (fitFrame) return;
    fitFrame = requestAnimationFrame(() => {
      fitFrame = 0;
      applyZoom();
    });
  }
  function addSectionGuides() {
    if (!layout.sectionGaps) layout.sectionGaps = {};
    page.querySelectorAll(".section-resize-guide").forEach((x) => x.remove());
    page.querySelectorAll(".cv-section").forEach((sec) => {
      const g = document.createElement("div");
      g.className = "section-resize-guide";
      g.contentEditable = "false";
      g.title = "Drag to adjust the gap after this section";
      sec.append(g);
      let y = 0,
        start = 0;
      const key = sectionKey(sec),
        side = !!sec.closest(".side-column");
      g.addEventListener("pointerdown", (e) => {
        y = e.clientY;
        const ov = layout.sectionGaps[key];
        start =
          ov === undefined || ov === null || ov === ""
            ? +(side ? layout.sideSpace : layout.space)
            : +ov;
        g.classList.add("dragging");
        g.setPointerCapture(e.pointerId);
      });
      g.addEventListener("pointermove", (e) => {
        if (!g.hasPointerCapture(e.pointerId)) return;
        layout.sectionGaps[key] = Math.max(
          1,
          Math.min(25, Math.round(start + (e.clientY - y) / (3 * pageScale()))),
        );
        applyLayout();
      });
      g.addEventListener("pointerup", () => {
        g.classList.remove("dragging");
        save();
      });
      g.addEventListener("pointercancel", () => {
        g.classList.remove("dragging");
        save();
      });
    });
  }
  function applyLayout() {
    columns.style.gridTemplateColumns = `minmax(0,${layout.split}fr) 5px minmax(0,${100 - layout.split}fr)`;
    columns.style.columnGap = layout.gap + "mm";
    header.style.gridTemplateColumns = `minmax(0,${layout.headerSplit}fr) 5px minmax(0,${100 - layout.headerSplit}fr)`;
    header.style.columnGap = layout.headerGap + "mm";
    page.style.setProperty(
      "--header-content-gap",
      layout.headerContentGap + "mm",
    );
    page.style.setProperty("--page-mt", layout.marginTop + "mm");
    page.style.setProperty("--page-mr", layout.marginRight + "mm");
    page.style.setProperty("--page-mb", layout.marginBottom + "mm");
    page.style.setProperty("--page-ml", layout.marginLeft + "mm");
    page.style.setProperty("--section-space", layout.space + "mm");
    page.style.setProperty("--divider-width", layout.weight + "px");
    page.style.setProperty("--accent", layout.accent);
    page.style.setProperty("--paper-font", layout.font);
    page.style.setProperty("--heading-gap", layout.headingGap + "mm");
    page.style.setProperty("--body-line-height", layout.lineHeight);
    page.style.setProperty("--entry-gap", layout.entryGap + "mm");
    page.style.setProperty("--title-gap", layout.titleGap + "mm");
    if (sideColumn) {
      sideColumn.style.setProperty("--section-space", layout.sideSpace + "mm");
      sideColumn.style.setProperty(
        "--heading-gap",
        layout.sideHeadingGap + "mm",
      );
      sideColumn.style.setProperty("--body-line-height", layout.sideLineHeight);
      sideColumn.style.setProperty("--entry-gap", layout.sideEntryGap + "mm");
      sideColumn.style.setProperty("--title-gap", layout.sideTitleGap + "mm");
    }
    page.querySelectorAll(".cv-section").forEach((sec) => {
      const ov = layout.sectionGaps && layout.sectionGaps[sectionKey(sec)];
      const v =
        ov === undefined || ov === null || ov === ""
          ? sec.closest(".side-column")
            ? layout.sideSpace
            : layout.space
          : +ov;
      sec.style.setProperty("--section-space", v + "mm");
    });
    page.classList.remove(
      "divider-none",
      "divider-solid",
      "divider-subtle",
      "divider-accent",
    );
    page.classList.add("divider-" + layout.divider);
    const vals = {
      "column-width": layout.split,
      "column-gap": layout.gap,
      "divider-style": layout.divider,
      "divider-weight": layout.weight,
      "divider-space": layout.space,
      "base-font": layout.font,
      "accent-color": layout.accent,
      "header-width": layout.headerSplit,
      "header-content-gap": layout.headerContentGap,
      "margin-top": layout.marginTop,
      "margin-right": layout.marginRight,
      "margin-bottom": layout.marginBottom,
      "margin-left": layout.marginLeft,
      "heading-gap": layout.headingGap,
      "line-height": layout.lineHeight,
      "title-gap": layout.titleGap,
      "side-space": layout.sideSpace,
      "side-heading-gap": layout.sideHeadingGap,
      "side-line-height": layout.sideLineHeight,
      "side-title-gap": layout.sideTitleGap,
    };
    Object.entries(vals).forEach(([id, v]) => {
      if ($(id)) $(id).value = v;
    });
    $("column-value").textContent = `${layout.split} / ${100 - layout.split}`;
    $("gap-value").textContent = layout.gap + " mm";
    $("weight-value").textContent = layout.weight + " px";
    $("space-value").textContent = layout.space + " mm";
    $("header-value").textContent =
      `${layout.headerSplit} / ${100 - layout.headerSplit}`;
    $("header-content-gap-value").textContent = layout.headerContentGap + " mm";
    $("margin-top-value").textContent = layout.marginTop + " mm";
    $("margin-right-value").textContent = layout.marginRight + " mm";
    $("margin-bottom-value").textContent = layout.marginBottom + " mm";
    $("margin-left-value").textContent = layout.marginLeft + " mm";
    $("heading-gap-value").textContent = layout.headingGap + " mm";
    $("line-height-value").textContent = layout.lineHeight.toFixed(2);
    $("title-gap-value").textContent = layout.titleGap + " mm";
    $("side-space-value").textContent = layout.sideSpace + " mm";
    $("side-heading-gap-value").textContent = layout.sideHeadingGap + " mm";
    $("side-line-height-value").textContent = layout.sideLineHeight.toFixed(2);
    $("side-title-gap-value").textContent = layout.sideTitleGap + " mm";
    applyPhoto();
    applySidebar();
  }
  function applyPhoto() {
    syncTitle();
    const img = $("photo"),
      hint = page.querySelector(".photo-hint");
    if (!img) return;
    const src = layout.photo || "";
    if (src) {
      if (img.getAttribute("src") !== src) img.src = src;
      img.hidden = false;
      if (hint) hint.hidden = true;
    } else {
      img.hidden = true;
      img.removeAttribute("src");
      if (hint) hint.hidden = false;
    }
  }
  function useImageFile(f) {
    if (!f || !/^image\//.test(String(f.type || ""))) {
      announce("That file is not an image");
      return;
    }
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const max = 900,
          sc = Math.min(1, max / Math.max(im.width || 1, im.height || 1));
        const c = document.createElement("canvas");
        c.width = Math.round((im.width || 1) * sc);
        c.height = Math.round((im.height || 1) * sc);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        layout.photo = c.toDataURL("image/jpeg", 0.85);
        applyLayout();
        save();
      };
      im.onerror = () => {
        announce("That file is not an image");
      };
      im.src = String(rd.result || "");
    };
    rd.readAsDataURL(f);
  }
  const hasFiles = (e) =>
    !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes("Files"));
  document.addEventListener("dragover", (e) => {
    if (hasFiles(e)) e.preventDefault();
  });
  document.addEventListener("drop", (e) => {
    if (hasFiles(e)) e.preventDefault();
  });
  function bindPhoto() {
    const col = $("photo-column"),
      inp = $("photo-input");
    if (!col || !inp) return;
    if (!col._photoBound) {
      col._photoBound = true;
      col.addEventListener("click", (e) => {
        e.preventDefault();
        inp.click();
      });
      col.addEventListener("dragover", (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        col.classList.add("dropping");
      });
      col.addEventListener("dragleave", (e) => {
        if (e.relatedTarget && col.contains(e.relatedTarget)) return;
        col.classList.remove("dropping");
      });
      col.addEventListener("drop", (e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        col.classList.remove("dropping");
        const dt = e.dataTransfer;
        if (dt.files && dt.files[0]) useImageFile(dt.files[0]);
      });
    }
    if (!inp._photoBound) {
      inp._photoBound = true;
      inp.addEventListener("change", () => {
        const f = inp.files && inp.files[0];
        inp.value = "";
        useImageFile(f);
      });
    }
  }
  function maxSideWidth() {
    return Math.max(240, Math.min((210 * 96) / 25.4, window.innerWidth - 300));
  }
  function clampSide(v) {
    const n = Number(v);
    return Math.min(
      maxSideWidth(),
      Math.max(240, Math.round(isFinite(n) && n > 0 ? n : 340)),
    );
  }
  function applySidebar() {
    const app = document.querySelector(".app");
    if (!app) return;
    app.style.setProperty("--side-w", clampSide(layout.sideWidth) + "px");
    app.classList.toggle("panel-hidden", !!layout.sideHidden);
    const b = $("panel-toggle");
    if (b) {
      const on = !!layout.sideHidden;
      b.setAttribute("aria-pressed", String(on));
      b.classList.toggle("active", on);
      const use = b.querySelector("use");
      if (use) use.setAttribute("href", on ? "#i-show-panel" : "#i-hide-panel");
      const label = on ? "Show panel" : "Hide panel";
      b.title = label;
      b.setAttribute("aria-label", label);
    }
    fitSoon();
  }
  function bindSidebar() {
    const app = document.querySelector(".app"),
      rz = $("side-resizer");
    if (!app) return;
    if (rz && !rz._sideBound) {
      rz._sideBound = true;
      let drag = false,
        x = 0,
        start = 0;
      const end = () => {
        if (!drag) return;
        drag = false;
        rz.classList.remove("dragging");
        save();
      };
      rz.addEventListener("pointerdown", (e) => {
        if (layout.sideHidden) return;
        drag = true;
        x = e.clientX;
        start = clampSide(layout.sideWidth);
        rz.classList.add("dragging");
        rz.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      rz.addEventListener("pointermove", (e) => {
        if (!drag) return;
        const next = clampSide(start + (e.clientX - x));
        if (next !== layout.sideWidth) {
          layout.sideWidth = next;
          applySidebar();
        }
      });
      rz.addEventListener("pointerup", end);
      rz.addEventListener("pointercancel", end);
    }
    const sidebar = document.querySelector(".app > .sidebar");
    const handle = $("side-drag-handle");
    if (handle && !handle._bound && sidebar) {
      handle._bound = true;
      let drag = false,
        y = 0,
        startH = 0;
      const end = () => {
        if (!drag) return;
        drag = false;
        save();
      };
      handle.addEventListener("pointerdown", (e) => {
        if (window.innerWidth > 900) return;
        drag = true;
        y = e.clientY;
        startH = sidebar.offsetHeight;
        handle.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      handle.addEventListener("pointermove", (e) => {
        if (!drag) return;
        const next = Math.max(
          120,
          Math.min(window.innerHeight, startH + (y - e.clientY)),
        );
        sidebar.style.height = next + "px";
      });
      handle.addEventListener("pointerup", end);
      handle.addEventListener("pointercancel", end);
    }
    ["panel-toggle"].forEach((id) => {
      const t = $(id);
      if (t && !t._sideBound) {
        t._sideBound = true;
        t.addEventListener("click", () => {
          layout.sideHidden = !layout.sideHidden;
          layout.sideWidth = defaults.sideWidth;
          applySidebar();
          save();
        });
      }
    });
    if (!app._sideResize) {
      app._sideResize = true;
      window.addEventListener("resize", () => {
        layout.sideWidth = clampSide(layout.sideWidth);
        applySidebar();
        const sb = document.querySelector(".app > .sidebar");
        if (sb && window.innerWidth > 900) sb.style.height = "";
        fitSoon();
      });
    }
  }
  bindSidebar();
  function bindSliderInputs() {
    document.querySelectorAll(".slider-reset").forEach((wrap) => {
      const range = wrap.querySelector('input[type="range"]');
      if (!range || wrap.querySelector('input[type="number"]')) return;
      const num = document.createElement("input");
      num.type = "number";
      num.className = "slider-number";
      const lab = range.id
        ? document.querySelector('label[for="' + range.id + '"]')
        : null;
      if (lab) {
        const clone = lab.cloneNode(true);
        clone.querySelectorAll("output, button").forEach((n) => n.remove());
        const labelText = clone.textContent.replace(/\s+/g, " ").trim();
        if (labelText) num.setAttribute("aria-label", labelText);
      }
      num.min = range.min;
      num.max = range.max;
      num.step = range.step || 1;
      num.value = range.value;
      const btn = wrap.querySelector(".reset-param");
      wrap.insertBefore(num, btn);
      range.addEventListener("input", () => {
        num.value = range.value;
      });
      num.addEventListener("input", () => {
        if (num.value === "") return;
        range.value = num.value;
        range.dispatchEvent(new Event("input", { bubbles: true }));
      });
      num.addEventListener("change", () => {
        range.value = num.value;
        range.dispatchEvent(new Event("change", { bubbles: true }));
      });
    });
  }
  bindSliderInputs();
  function collectMarkup() {
    const c = page.cloneNode(true),
      im = c.querySelector("#photo");
    if (im) im.removeAttribute("src");
    return c.innerHTML;
  }
  function saveLocal() {
    syncTitle();
    try {
      localStorage.setItem(
        key,
        JSON.stringify({ data, markup: collectMarkup(), layout }),
      );
    } catch (e) {}
  }
  function save() {
    saveLocal();
    if (!isRestoring) pushHistory(false);
    updatePublishStatusText();
  }
  function restore() {
    if (!pristineMarkup) pristineMarkup = page.innerHTML;
    try {
      const s = JSON.parse(localStorage.getItem(key));
      if (s) {
        data = s.data || data;
        const oldVer = s.layout && s.layout.ver;
        layout = { ...defaults, ...s.layout };
        layout.sideWidth = defaults.sideWidth;
        if (oldVer !== 2) {
          Object.keys(oldDefaults).forEach((k) => {
            if (Number(layout[k]) === oldDefaults[k]) layout[k] = defaults[k];
          });
          layout.ver = 2;
        }
        if (oldVer < 3) {
          [
            ["gap", 9],
            ["headerGap", 9],
            ["space", 6.5],
            ["sideSpace", 5.5],
          ].forEach(([k, v]) => {
            if (Number(layout[k]) === v) layout[k] = defaults[k];
          });
          layout.ver = 3;
        }
        if (!(oldVer >= 4)) {
          if (Number(layout.headerSplit) === 63)
            layout.headerSplit = defaults.headerSplit;
          layout.ver = 4;
        }
        if (!(oldVer >= 5)) {
          if (Number(layout.headerContentGap) === 5.5)
            layout.headerContentGap = defaults.headerContentGap;
          layout.ver = 5;
        }
        if (!(oldVer >= 6)) {
          if (Number(layout.space) === 5) layout.space = defaults.space;
          if (Number(layout.sideSpace) === 4.5)
            layout.sideSpace = defaults.sideSpace;
          layout.ver = 6;
        }
        if (!(oldVer >= 7)) {
          if (Number(layout.space) === 15) layout.space = defaults.space;
          if (Number(layout.sideSpace) === 13.5)
            layout.sideSpace = defaults.sideSpace;
          layout.ver = 7;
        }
        if (!(oldVer >= 8)) {
          if (Number(layout.headerContentGap) === 17.5)
            layout.headerContentGap = defaults.headerContentGap;
          if (Number(layout.marginTop) === 17.5)
            layout.marginTop = defaults.marginTop;
          if (Number(layout.marginRight) === 17.5)
            layout.marginRight = defaults.marginRight;
          if (Number(layout.marginBottom) === 16)
            layout.marginBottom = defaults.marginBottom;
          if (Number(layout.marginLeft) === 17.5)
            layout.marginLeft = defaults.marginLeft;
          if (Number(layout.space) === 10) layout.space = defaults.space;
          if (Number(layout.sideSpace) === 9)
            layout.sideSpace = defaults.sideSpace;
          layout.ver = 8;
        }
        if (!(oldVer >= 9)) {
          if (!layout.photo) layout.photo = defaultPhoto;
          if (Number(layout.split) === 67) layout.split = defaults.split;
          layout.ver = 9;
        }
        if (oldVer < 10) {
          if (
            layout.photo &&
            layout.photo.length > 75500 &&
            layout.photo.length < 75750
          )
            layout.photo = defaultPhoto;
          layout.ver = 10;
        }
        layout.sectionGaps = { ...((s.layout && s.layout.sectionGaps) || {}) };
        layout.split = Math.min(
          78,
          Math.max(50, Number(layout.split) || defaults.split),
        );
        layout.sideWidth = clampSide(layout.sideWidth);
        if (window.innerWidth > 900) layout.sideHidden = false;
        render(data);
        if (s.markup) page.innerHTML = sanitize(s.markup);
        const pn = page.querySelector(".page-number");
        if (pn) pn.remove();
        addSectionGuides();
      }
    } catch (e) {}
    refreshRefs();
    applyLayout();
  }
  function exportData() {
    const content =
      "window.CV_DATA = " +
      JSON.stringify(data, null, 2) +
      ";\nwindow.CV_MARKUP = " +
      JSON.stringify(collectMarkup()) +
      ";\nwindow.CV_LAYOUT = " +
      JSON.stringify(layout, null, 2) +
      ";\n";
    downloadBlob(
      "CV-Data_" + personName() + ".js",
      "text/javascript;charset=utf-8",
      content,
    );
  }
  function clearColumnGaps(side) {
    page.querySelectorAll(".cv-section").forEach((sec) => {
      if (!!sec.closest(".side-column") === side)
        delete layout.sectionGaps[sectionKey(sec)];
    });
  }
  let layoutFrame = 0;
  function layoutSoon() {
    if (layoutFrame) return;
    layoutFrame = requestAnimationFrame(() => {
      layoutFrame = 0;
      applyLayout();
    });
  }
  function bindRange(id, prop) {
    const r = $(id);
    r.addEventListener("input", (e) => {
      layout[prop] = +e.target.value;
      if (prop === "space") clearColumnGaps(false);
      else if (prop === "sideSpace") clearColumnGaps(true);
      layoutSoon();
    });
    r.addEventListener("change", () => {
      applyLayout();
      save();
    });
  }
  bindRange("column-width", "split");
  bindRange("column-gap", "gap");
  bindRange("divider-weight", "weight");
  bindRange("divider-space", "space");
  bindRange("header-width", "headerSplit");
  bindRange("header-content-gap", "headerContentGap");
  bindRange("margin-top", "marginTop");
  bindRange("margin-right", "marginRight");
  bindRange("margin-bottom", "marginBottom");
  bindRange("margin-left", "marginLeft");
  bindRange("heading-gap", "headingGap");
  bindRange("line-height", "lineHeight");
  bindRange("title-gap", "titleGap");
  bindRange("side-space", "sideSpace");
  bindRange("side-heading-gap", "sideHeadingGap");
  bindRange("side-line-height", "sideLineHeight");
  bindRange("side-title-gap", "sideTitleGap");
  $("divider-style").addEventListener("change", (e) => {
    layout.divider = e.target.value;
    applyLayout();
    save();
  });
  $("base-font").addEventListener("change", (e) => {
    layout.font = e.target.value;
    applyLayout();
    save();
  });
  $("accent-color").addEventListener("input", (e) => {
    layout.accent = e.target.value;
    layoutSoon();
  });
  $("accent-color").addEventListener("change", () => save());
  document.querySelectorAll(".reset-param").forEach((b) =>
    b.addEventListener("click", () => {
      const map = { divider: "divider", font: "font", accent: "accent" };
      const prop = map[b.dataset.reset] || b.dataset.reset;
      layout[prop] = defaults[prop];
      applyLayout();
      save();
    }),
  );
  function makeDrag(target, prop, min, max) {
    let dragging = false,
      startX = 0,
      start = 0;
    target.addEventListener("pointerdown", (e) => {
      dragging = true;
      startX = e.clientX;
      start = layout[prop];
      target.classList.add("dragging");
      target.setPointerCapture(e.pointerId);
    });
    target.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const r = target.parentElement.getBoundingClientRect();
      const delta = ((e.clientX - startX) / r.width) * 100;
      layout[prop] = Math.max(min, Math.min(max, Math.round(start + delta)));
      applyLayout();
    });
    const end = () => {
      if (dragging) {
        dragging = false;
        target.classList.remove("dragging");
        save();
      }
    };
    target.addEventListener("pointerup", end);
    target.addEventListener("pointercancel", end);
  }
  function addMarginGuides() {
    page.querySelectorAll(".margin-guide").forEach((n) => n.remove());
    [
      ["top", "marginTop", false, 1],
      ["bottom", "marginBottom", false, -1],
      ["left", "marginLeft", true, 1],
      ["right", "marginRight", true, -1],
    ].forEach(([side, prop, vertical, dir]) => {
      const g = document.createElement("div");
      g.className = "margin-guide margin-guide-" + side;
      g.contentEditable = "false";
      g.title = "Drag to adjust the " + side + " margin";
      page.append(g);
      let dragging = false,
        startPos = 0,
        start = 0;
      g.addEventListener("pointerdown", (e) => {
        dragging = true;
        startPos = vertical ? e.clientX : e.clientY;
        start = layout[prop];
        g.classList.add("dragging");
        g.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      g.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const r = page.getBoundingClientRect(),
          mmPerPx = 210 / (r.width || 1),
          d = ((vertical ? e.clientX : e.clientY) - startPos) * mmPerPx * dir,
          v = Math.max(0, Math.min(30, Math.round((start + d) * 2) / 2));
        if (v !== layout[prop]) {
          layout[prop] = v;
          applyLayout();
        }
      });
      const end = () => {
        if (!dragging) return;
        dragging = false;
        g.classList.remove("dragging");
        save();
      };
      g.addEventListener("pointerup", end);
      g.addEventListener("pointercancel", end);
    });
  }
  function normalizeMarkup() {
    let moved = false;
    const ct = $("contact"),
      side = page.querySelector(".side-column");
    if (ct && side && !ct.closest(".side-column")) {
      let sec = side.querySelector("#contact-section");
      if (!sec) {
        sec = document.createElement("section");
        sec.className = "cv-section";
        sec.id = "contact-section";
        const h = document.createElement("h2");
        h.textContent = "Contact";
        sec.append(h);
        const lg = $("languages"),
          ls = lg ? lg.closest(".cv-section") : null;
        if (ls && ls.parentElement === side) ls.after(sec);
        else side.append(sec);
        moved = true;
      }
      sec.append(ct);
      ct.querySelectorAll(":scope > div").forEach((n) =>
        n.style.removeProperty("font-weight"),
      );
    }
    const hdr = page.querySelector(".cv-header");
    if (hdr && !hdr.querySelector(".photo-column")) {
      const pc = document.createElement("div");
      pc.className = "photo-column";
      pc.id = "photo-column";
      pc.contentEditable = "false";
      pc.title = "Click to add or change the profile photo";
      pc.innerHTML =
        '<img id="photo" class="photo" alt="Profile photo" hidden><span class="photo-hint">Add photo</span>';
      const h = hdr.querySelector(".header-handle");
      if (h) hdr.insertBefore(pc, h);
      else hdr.append(pc);
    }
    const pics = page.querySelectorAll(".photo-column");
    if (pics.length > 1)
      pics.forEach((n, i) => {
        if (i) pics[i].remove();
      });
    if (moved) addSectionGuides();
  }
  function refreshRefs() {
    normalizeMarkup();
    header = $("name").closest(".cv-header");
    if (header && !header.querySelector(".header-content-guide")) {
      const g = document.createElement("div");
      g.className = "header-content-guide";
      g.id = "header-content-guide";
      g.contentEditable = "false";
      g.title = "Drag to adjust spacing between header and content";
      header.append(g);
    }
    columns = $("cv-columns");
    handle = $("column-handle");
    headerHandle = $("header-handle");
    sideColumn = page.querySelector(".side-column");
    addMarginGuides();
    bindHandles();
    bindPhoto();
  }
  function bindHeaderGapDrag(g) {
    let dragging = false,
      y = 0,
      start = 0;
    g.addEventListener("pointerdown", (e) => {
      dragging = true;
      y = e.clientY;
      start = layout.headerContentGap;
      g.classList.add("dragging");
      g.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    g.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const rect = page.getBoundingClientRect();
      const mmPerPx = 210 / (rect.width || 1);
      layout.headerContentGap = Math.max(
        0,
        Math.min(25, Math.round((start + (e.clientY - y) * mmPerPx) * 10) / 10),
      );
      applyLayout();
    });
    const end = () => {
      if (!dragging) return;
      dragging = false;
      g.classList.remove("dragging");
      save();
    };
    g.addEventListener("pointerup", end);
    g.addEventListener("pointercancel", end);
  }
  function bindHandles() {
    if (handle && !handle._dragBound) {
      handle._dragBound = true;
      makeDrag(handle, "split", 50, 78);
    }
    if (headerHandle && !headerHandle._dragBound) {
      headerHandle._dragBound = true;
      makeDrag(headerHandle, "headerSplit", 45, 78);
    }
    const g = $("header-content-guide");
    if (g && !g._dragBound) {
      g._dragBound = true;
      bindHeaderGapDrag(g);
    }
  }
  const history = [];
  let future = [],
    lastHistoryAt = 0,
    isRestoring = false;
  function captureState() {
    return {
      data: clone(data),
      markup: collectMarkup(),
      layout: clone(layout),
    };
  }
  function stateEqual(a, b) {
    return (
      a.markup === b.markup &&
      JSON.stringify(a.data) === JSON.stringify(b.data) &&
      JSON.stringify(a.layout) === JSON.stringify(b.layout)
    );
  }
  function updateHistoryUI() {
    const u = $("undo"),
      r = $("redo");
    if (u) u.disabled = history.length <= 1;
    if (r) r.disabled = future.length === 0;
  }
  function pushHistory(force) {
    const snap = captureState(),
      last = history[history.length - 1];
    if (last && stateEqual(last, snap)) return;
    const now = Date.now();
    if (!force && history.length >= 2 && last && now - lastHistoryAt < 450) {
      snap._t = last._t || now;
      history[history.length - 1] = snap;
    } else {
      snap._t = now;
      history.push(snap);
      if (history.length > 80) history.shift();
    }
    lastHistoryAt = now;
    future = [];
    updateHistoryUI();
  }
  function applyState(s) {
    if (!s) return;
    isRestoring = true;
    data = clone(s.data);
    layout = clone(s.layout);
    if (!layout.sectionGaps) layout.sectionGaps = {};
    page.innerHTML = sanitize(s.markup);
    addSectionGuides();
    refreshRefs();
    applyLayout();
    savedRange = null;
    renderForm();
    page.contentEditable = editing ? "true" : "false";
    isRestoring = false;
    saveLocal();
    updateHistoryUI();
  }
  function undoChange() {
    if (history.length <= 1) return;
    future.push(history.pop());
    applyState(history[history.length - 1]);
  }
  function redoChange() {
    if (!future.length) return;
    const next = future.pop();
    history.push(next);
    applyState(next);
  }
  $("undo").addEventListener("click", undoChange);
  $("redo").addEventListener("click", redoChange);
  const printBtn = $("print-btn");
  if (printBtn)
    printBtn.addEventListener("click", () =>
      safeExport("pdf", () => setTimeout(() => window.print(), 50)),
    );
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const k = (e.key || "").toLowerCase();
    if (k !== "z" && k !== "y") return;
    const t = e.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    e.preventDefault();
    if (k === "y" || (k === "z" && e.shiftKey)) redoChange();
    else undoChange();
  });
  window.addEventListener("beforeunload", saveLocal);
  let editing = true;
  function applyEditingUI() {
    const b = $("edit-toggle"),
      fb = $("formatbar");
    if (b) {
      const use = b.querySelector("use");
      if (use) use.setAttribute("href", editing ? "#i-pencil" : "#i-eye");
      b.classList.toggle("active", editing);
      const label = editing
        ? "Editing on. Click to switch to view."
        : "View mode. Click to switch to edit.";
      b.title = label;
      b.setAttribute("aria-label", label);
      b.setAttribute("aria-pressed", String(editing));
    }
    if (fb) fb.classList.toggle("editing-off", !editing);
  }
  $("edit-toggle").addEventListener("click", () => {
    editing = !editing;
    page.contentEditable = editing ? "true" : "false";
    applyEditingUI();
    if (!editing) save();
  });
  applyEditingUI();
  page.contentEditable = "true";
  const themeIcon = $("theme-icon");
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    try {
      localStorage.setItem("theme", theme);
    } catch (e) {}
    if (themeIcon)
      themeIcon.setAttribute("href", theme === "dark" ? "#i-sun" : "#i-moon");
    const tb = $("theme-toggle");
    if (tb)
      tb.setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to light theme" : "Switch to dark theme",
      );
  }
  let savedTheme = "light";
  try {
    savedTheme = localStorage.getItem("theme") || savedTheme;
  } catch (e) {}
  if (!localStorage.getItem("theme")) {
    savedTheme = window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  applyTheme(savedTheme);
  const themeBtn = $("theme-toggle");
  if (themeBtn)
    themeBtn.addEventListener("click", () => {
      const next =
        document.documentElement.getAttribute("data-theme") === "dark"
          ? "light"
          : "dark";
      applyTheme(next);
    });
  let headerHidden = false;
  try {
    headerHidden = localStorage.getItem("cv-header-hidden") === "1";
  } catch (e) {}
  function applyHeader() {
    document.body.classList.toggle("appbar-hidden", headerHidden);
    const hb = $("header-toggle");
    if (hb) {
      const use = hb.querySelector("use");
      if (use)
        use.setAttribute(
          "href",
          headerHidden ? "#i-chevron-down" : "#i-chevron-up",
        );
      hb.title = headerHidden ? "Show header" : "Hide header";
      hb.setAttribute(
        "aria-label",
        headerHidden ? "Show header" : "Hide header",
      );
      hb.setAttribute("aria-pressed", String(headerHidden));
    }
  }
  applyHeader();
  const headerBtn = $("header-toggle");
  if (headerBtn)
    headerBtn.addEventListener("click", () => {
      headerHidden = !headerHidden;
      try {
        localStorage.setItem("cv-header-hidden", headerHidden ? "1" : "0");
      } catch (e) {}
      applyHeader();
    });
  page.addEventListener("input", () => save());
  let savedRange = null;
  function captureSelection(keepCollapsed) {
    const sel = window.getSelection();
    if (
      sel &&
      sel.rangeCount &&
      page.contains(sel.anchorNode) &&
      (keepCollapsed || !sel.isCollapsed)
    )
      savedRange = sel.getRangeAt(0).cloneRange();
  }
  document.addEventListener("selectionchange", () => captureSelection(false));
  function restoreSelection() {
    if (!savedRange) return;
    const sel = window.getSelection();
    sel.removeAllRanges();
    try {
      sel.addRange(savedRange);
    } catch (e) {}
  }
  function command(cmd, val = null) {
    page.focus();
    restoreSelection();
    document.execCommand("styleWithCSS", false, true);
    if (!document.execCommand(cmd, false, val) && cmd === "hiliteColor")
      document.execCommand("backColor", false, val);
    captureSelection(false);
    save();
  }
  document
    .querySelectorAll("[data-cmd]")
    .forEach((b) => b.addEventListener("click", () => command(b.dataset.cmd)));
  const sizeInput = $("font-size"),
    sizeMenu = $("font-size-menu"),
    zoomInput = $("zoom"),
    zoomMenu = $("zoom-menu");
  const fmtSize = (v) => String(Math.round(v * 10) / 10);
  function selectionElement() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !page.contains(sel.anchorNode)) return null;
    const n = sel.anchorNode;
    return n.nodeType === 1 ? n : n.parentElement;
  }
  function syncFontSizeControl(force) {
    const el = selectionElement();
    if (!el) return;
    const pt =
      Math.round(parseFloat(getComputedStyle(el).fontSize) * 0.75 * 2) / 2;
    if (isFinite(pt) && (force || document.activeElement !== sizeInput))
      sizeInput.value = fmtSize(pt);
  }
  function firstFamily(css) {
    return String(css || "")
      .split(",")[0]
      .split(/["']/)
      .join("")
      .trim()
      .toLowerCase();
  }
  function selectionFamily() {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !page.contains(sel.anchorNode)) return null;
    const r = sel.getRangeAt(0);
    let fam = null,
      count = 0;
    const w = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    let n = w.nextNode();
    while (n && count < 800) {
      count++;
      if (n.nodeValue && n.nodeValue.trim() && r.intersectsNode(n)) {
        const el = n.parentElement;
        if (el) {
          const f = firstFamily(getComputedStyle(el).fontFamily);
          if (!fam) fam = f;
          else if (fam !== f) return "mixed";
        }
      }
      n = w.nextNode();
    }
    return fam;
  }
  function syncFontFamily() {
    const el = $("font-family");
    if (!el) return;
    const fam = selectionFamily();
    if (!fam || fam === "mixed") {
      el.value = "";
      return;
    }
    const hit = [...el.options].find(
      (o) => o.value && firstFamily(o.value) === fam,
    );
    el.value = hit ? hit.value : "";
  }
  function ptOfEl(el) {
    return Math.round(parseFloat(getComputedStyle(el).fontSize) * 0.75 * 2) / 2;
  }
  function stepFontSize(delta) {
    if (!savedRange) return;
    const range = savedRange.cloneRange(),
      targets = [];
    const w = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
    let n = w.nextNode();
    while (n) {
      const el = n.parentElement;
      if (
        n.nodeValue &&
        n.nodeValue.trim() &&
        el &&
        !el.closest(EXPORT_SKIP) &&
        page.contains(n) &&
        range.intersectsNode(n)
      ) {
        let a = 0,
          b = n.nodeValue.length;
        if (n === range.startContainer) a = range.startOffset;
        if (n === range.endContainer) b = range.endOffset;
        if (a < b) targets.push({ node: n, start: a, end: b, el });
      }
      n = w.nextNode();
    }
    if (!targets.length) return;
    page.focus();
    restoreSelection();
    let first = null,
      last = null;
    targets.forEach(({ node, start, end, el }) => {
      const v = Math.max(
        6,
        Math.min(96, Math.round((ptOfEl(el) + delta) * 2) / 2),
      );
      const whole =
        start === 0 &&
        end === node.nodeValue.length &&
        el.textContent === node.nodeValue &&
        el !== page;
      if (whole) {
        el.style.fontSize = v + "pt";
        if (!first) first = { node, offset: 0 };
        last = { node, offset: node.nodeValue.length };
      } else {
        const r = document.createRange();
        r.setStart(node, start);
        r.setEnd(node, end);
        const span = document.createElement("span");
        span.style.fontSize = v + "pt";
        try {
          r.surroundContents(span);
          const t = span.firstChild;
          if (t) {
            if (!first) first = { node: t, offset: 0 };
            last = { node: t, offset: t.nodeValue.length };
          }
        } catch (err) {}
      }
    });
    const live = window.getSelection();
    if (first && last && live) {
      const nr = document.createRange();
      try {
        nr.setStart(first.node, first.offset);
        nr.setEnd(last.node, last.offset);
        live.removeAllRanges();
        live.addRange(nr);
      } catch (err) {}
    }
    captureSelection(false);
    save();
    syncFontSizeControl(true);
  }
  function applyFontSize(raw) {
    const n = parseFloat(String(raw ?? "").replace(",", "."));
    if (!isFinite(n)) {
      syncFontSizeControl(true);
      return;
    }
    const v = Math.max(6, Math.min(96, Math.round(n * 2) / 2));
    sizeInput.value = fmtSize(v);
    if (!savedRange) return;
    page.focus();
    restoreSelection();
    document.execCommand("styleWithCSS", false, false);
    document.execCommand("fontSize", false, "7");
    page.querySelectorAll('font[size="7"]').forEach((el) => {
      el.removeAttribute("size");
      el.style.fontSize = v + "pt";
    });
    captureSelection(false);
    save();
  }
  function openSizeMenu() {
    if (!sizeMenu) return;
    const st = $("font-size-menu-toggle");
    if (st) st.setAttribute("aria-expanded", "true");
    const cur = fmtSize(parseFloat(sizeInput.value) || 0);
    sizeMenu.querySelectorAll("[data-size]").forEach((b) => {
      const on = b.dataset.size === cur;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    sizeMenu.hidden = false;
    sizeInput.setAttribute("aria-expanded", "true");
  }
  function closeSizeMenu() {
    if (!sizeMenu) return;
    sizeMenu.hidden = true;
    sizeInput.setAttribute("aria-expanded", "false");
    const st = $("font-size-menu-toggle");
    if (st) st.setAttribute("aria-expanded", "false");
  }
  let choosingSize = false;
  sizeInput.addEventListener("focus", () => {
    sizeInput.select();
    openSizeMenu();
  });
  sizeInput.addEventListener("click", () => {
    sizeInput.select();
    openSizeMenu();
  });
  sizeInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      applyFontSize(sizeInput.value);
      closeSizeMenu();
    } else if (e.key === "Escape") {
      e.preventDefault();
      syncFontSizeControl(true);
      closeSizeMenu();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      openSizeMenu();
    }
  });
  sizeInput.addEventListener("change", () => {
    if (!choosingSize) applyFontSize(sizeInput.value);
  });
  if (sizeMenu) {
    sizeMenu.addEventListener("mousedown", (e) => e.preventDefault());
    sizeMenu.addEventListener("click", (e) => {
      const b = e.target.closest("[data-size]");
      if (!b) return;
      choosingSize = true;
      applyFontSize(b.dataset.size);
      closeSizeMenu();
      setTimeout(() => {
        choosingSize = false;
      }, 0);
    });
  }
  document.addEventListener("pointerdown", (e) => {
    if (!e.target.closest(".font-size-control")) closeSizeMenu();
  });
  ["font-size-dec", "font-size-inc"].forEach((id) =>
    $(id).addEventListener("mousedown", (e) => e.preventDefault()),
  );
  $("font-size-dec").addEventListener("click", () => {
    closeSizeMenu();
    if (savedRange) {
      stepFontSize(-1);
    } else {
      applyFontSize((parseFloat(sizeInput.value) || 11) - 1);
    }
  });
  $("font-size-inc").addEventListener("click", () => {
    closeSizeMenu();
    if (savedRange) {
      stepFontSize(1);
    } else {
      applyFontSize((parseFloat(sizeInput.value) || 11) + 1);
    }
  });
  function closeZoomMenu() {
    if (!zoomMenu) return;
    zoomMenu.hidden = true;
    if (zoomInput) zoomInput.setAttribute("aria-expanded", "false");
    const zt = $("zoom-menu-toggle");
    if (zt) zt.setAttribute("aria-expanded", "false");
  }
  function openZoomMenu() {
    if (!zoomMenu) return;
    const zt = $("zoom-menu-toggle");
    if (zt) zt.setAttribute("aria-expanded", "true");
    const cur = zoomInput ? zoomInput.value.trim().toLowerCase() : "";
    zoomMenu.querySelectorAll("[data-zoom]").forEach((b) => {
      const key = b.dataset.zoom.toLowerCase();
      const on =
        key === cur || (cur !== "fit" && key === String(parseInt(cur, 10)));
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    zoomMenu.hidden = false;
    if (zoomInput) zoomInput.setAttribute("aria-expanded", "true");
  }
  let choosingZoom = false;
  function syncZoomControl() {
    if (!zoomInput) return;
    zoomInput.value =
      zoomMode === "fit" ? "Fit" : String(Math.round(zoomPercent));
  }
  function applyZoomOption(opt) {
    const v = String(opt).trim().toLowerCase();
    if (v === "fit") {
      zoomMode = "fit";
      syncZoomControl();
      applyFit();
    } else {
      const num = parseFloat(v.replace("%", ""));
      if (!isFinite(num) || num <= 0) return;
      zoomMode = "percent";
      applyZoomPercent(num);
      syncZoomControl();
    }
  }
  function applyZoomFromInput() {
    if (!zoomInput) return;
    const v = zoomInput.value.trim().toLowerCase();
    if (v === "fit") {
      applyZoomOption("fit");
      return;
    }
    const num = parseFloat(v.replace("%", ""));
    if (isFinite(num) && num > 0) {
      zoomMode = "percent";
      applyZoomPercent(num);
      syncZoomControl();
    } else {
      syncZoomControl();
    }
  }
  if (zoomInput) {
    zoomInput.addEventListener("focus", () => {
      zoomInput.select();
      openZoomMenu();
    });
    zoomInput.addEventListener("click", () => {
      zoomInput.select();
      openZoomMenu();
    });
    zoomInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        applyZoomFromInput();
        closeZoomMenu();
      } else if (e.key === "Escape") {
        e.preventDefault();
        syncZoomControl();
        closeZoomMenu();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        openZoomMenu();
      }
    });
    zoomInput.addEventListener("change", () => {
      if (!choosingZoom) applyZoomFromInput();
    });
  }
  if (zoomMenu) {
    zoomMenu.addEventListener("mousedown", (e) => e.preventDefault());
    zoomMenu.addEventListener("click", (e) => {
      const b = e.target.closest("[data-zoom]");
      if (!b) return;
      choosingZoom = true;
      applyZoomOption(b.dataset.zoom);
      closeZoomMenu();
      setTimeout(() => {
        choosingZoom = false;
      }, 0);
    });
  }
  // update pointerdown close handler to include zoom menu
  // (existing handler below remains; add zoom close here via override)
  document.addEventListener("pointerdown", (e) => {
    const inSize = !!(
      e.target.closest("#font-size") ||
      e.target.closest("#font-size-menu") ||
      e.target.closest("#font-size-menu-toggle") ||
      e.target.closest(".font-size-control")
    );
    const inZoom = !!(
      e.target.closest("#zoom") ||
      e.target.closest("#zoom-menu") ||
      e.target.closest("#zoom-menu-toggle") ||
      e.target.closest(".font-size-control")
    );
    if (!inSize) closeSizeMenu();
    if (!inZoom) closeZoomMenu();
  });
  const zoomToggle = $("zoom-menu-toggle");
  if (zoomToggle) {
    zoomToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      if (zoomMenu && zoomMenu.hidden) openZoomMenu();
      else closeZoomMenu();
    });
  }
  const sizeToggle = $("font-size-menu-toggle");
  if (sizeToggle) {
    sizeToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      if (sizeMenu && sizeMenu.hidden) openSizeMenu();
      else closeSizeMenu();
    });
  }
  syncZoomControl();

  const alignOrder = ["left", "center", "right", "justify"];
  const alignCmds = {
    left: "justifyLeft",
    center: "justifyCenter",
    right: "justifyRight",
    justify: "justifyFull",
  };
  const alignLabels = {
    left: "Left",
    center: "Center",
    right: "Right",
    justify: "Justify",
  };
  const alignIcons = {
    left: '<path d="M21 6H3"/><path d="M15 12H3"/><path d="M17 18H3"/>',
    center: '<path d="M21 6H3"/><path d="M17 12H7"/><path d="M19 18H5"/>',
    right: '<path d="M21 6H3"/><path d="M21 12H9"/><path d="M21 18H7"/>',
    justify: '<path d="M3 6h18"/><path d="M3 12h18"/><path d="M3 18h18"/>',
  };
  let currentAlign = "left";
  function setAlignUI(a) {
    if (!alignOrder.includes(a)) return;
    currentAlign = a;
    const b = $("align-toggle");
    if (b) {
      b.dataset.align = a;
      b.title = "Text alignment: " + alignLabels[a] + " (click to change)";
      b.setAttribute(
        "aria-label",
        "Text alignment: " + alignLabels[a] + ". Click to change.",
      );
      const svg = b.querySelector("svg");
      if (svg) svg.innerHTML = alignIcons[a];
    }
    document.querySelectorAll("#align-menu .align-option").forEach((opt) => {
      const on = opt.dataset.align === a;
      opt.classList.toggle("active", on);
      opt.setAttribute("aria-checked", on ? "true" : "false");
    });
  }
  function openAlignMenu(open) {
    const menu = $("align-menu");
    const toggle = $("align-menu-toggle");
    if (!menu || !toggle) return;
    menu.hidden = !open;
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.classList.toggle("active", open);
  }
  setAlignUI("left");
  $("align-toggle").addEventListener("mousedown", (e) => e.preventDefault());
  $("align-toggle").addEventListener("click", () => {
    openAlignMenu(false);
    const next =
      alignOrder[(alignOrder.indexOf(currentAlign) + 1) % alignOrder.length];
    setAlignUI(next);
    command(alignCmds[next]);
  });
  $("align-menu-toggle").addEventListener("mousedown", (e) =>
    e.preventDefault(),
  );
  $("align-menu-toggle").addEventListener("click", () => {
    closeSizeMenu();
    const menu = $("align-menu");
    if (menu) openAlignMenu(menu.hidden);
  });
  document.querySelectorAll("#align-menu .align-option").forEach((opt) => {
    opt.addEventListener("mousedown", (e) => e.preventDefault());
    opt.addEventListener("click", () => {
      const a = opt.dataset.align;
      if (!alignOrder.includes(a)) return;
      setAlignUI(a);
      command(alignCmds[a]);
      openAlignMenu(false);
    });
  });
  document.addEventListener("click", (e) => {
    const menu = $("align-menu");
    if (!menu || menu.hidden) return;
    if (e.target.closest(".align-control")) return;
    openAlignMenu(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") openAlignMenu(false);
  });
  $("font-family").addEventListener("change", (e) => {
    if (!e.target.value || !savedRange) return;
    command("fontName", e.target.value.split(",")[0].trim());
    e.target.value = "";
    save();
  });
  document.addEventListener("selectionchange", () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !page.contains(sel.anchorNode)) return;
    ["bold", "italic", "underline"].forEach((cmd) => {
      const b = document.querySelector(`[data-cmd="${cmd}"]`);
      if (b) {
        let on = false;
        try {
          on = document.queryCommandState(cmd);
        } catch (err) {}
        b.classList.toggle("active", on);
      }
    });
    syncFontSizeControl();
    syncFontFamily();
    let a = "left";
    try {
      if (document.queryCommandState("justifyCenter")) a = "center";
      else if (document.queryCommandState("justifyRight")) a = "right";
      else if (document.queryCommandState("justifyFull")) a = "justify";
      else if (document.queryCommandState("justifyLeft")) a = "left";
    } catch (err) {}
    setAlignUI(a);
  });
  function bindToolColor(id, swatch, cmd) {
    const inp = $(id);
    const sync = (v) => {
      const s = $(swatch);
      if (s) s.style.background = v;
      if (id === "text-color" && $("text-color-glyph"))
        $("text-color-glyph").style.borderBottom = "3px solid " + v;
    };
    sync(inp.value);
    inp.addEventListener("input", (e) => {
      sync(e.target.value);
      command(cmd, e.target.value);
    });
  }
  bindToolColor("text-color", "text-color-swatch", "foreColor");
  bindToolColor("highlight-color", "highlight-swatch", "hiliteColor");
  const highlightTool = $("highlight-color").closest(".color-tool");
  if (highlightTool) {
    highlightTool.addEventListener("click", (e) => {
      const sel = window.getSelection();
      const hasSel = !!(
        sel &&
        sel.rangeCount &&
        !sel.isCollapsed &&
        page.contains(sel.anchorNode)
      );
      if (!hasSel) return;
      e.preventDefault();
      e.stopPropagation();
      const node =
        sel.anchorNode.nodeType === 1
          ? sel.anchorNode
          : sel.anchorNode.parentElement;
      const isHighlighted = !!(
        node &&
        node.style &&
        node.style.backgroundColor
      );
      const target = $("highlight-color").value;
      if (isHighlighted) {
        command("hiliteColor", "transparent");
      } else {
        command("hiliteColor", target);
      }
    });
  }
  $("add-link").addEventListener("click", () => {
    const url = prompt("Enter the link URL (https://…)");
    if (url)
      command(
        "createLink",
        /^(https?:|mailto:)/i.test(url) ? url : "https://" + url,
      );
  });
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if ((e.key || "").toLowerCase() !== "k") return;
    const t = e.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (!editing) return;
    e.preventDefault();
    const b = $("add-link");
    if (b) b.click();
  });
  $("clear-format").addEventListener("click", () => command("removeFormat"));
  const EXPORT_SKIP =
    ".header-handle,.column-handle,.header-content-guide,.section-resize-guide,.margin-guide,.photo-hint";
  const EXPORT_PROPS = [
    "color",
    "background-color",
    "font-family",
    "font-size",
    "font-weight",
    "font-style",
    "text-decoration-line",
    "text-decoration-color",
    "text-align",
    "text-transform",
    "letter-spacing",
    "line-height",
    "white-space",
    "word-break",
    "overflow-wrap",
    "margin-top",
    "margin-right",
    "margin-bottom",
    "margin-left",
    "padding-top",
    "padding-right",
    "padding-bottom",
    "padding-left",
    "border-top-width",
    "border-top-style",
    "border-top-color",
    "border-right-width",
    "border-right-style",
    "border-right-color",
    "border-bottom-width",
    "border-bottom-style",
    "border-bottom-color",
    "border-left-width",
    "border-left-style",
    "border-left-color",
    "border-radius",
    "display",
    "grid-template-columns",
    "grid-column-start",
    "grid-column-end",
    "grid-row-start",
    "grid-row-end",
    "column-gap",
    "row-gap",
    "align-items",
    "justify-content",
    "align-self",
    "min-width",
    "min-height",
    "width",
    "height",
    "max-width",
    "position",
    "top",
    "left",
    "right",
    "bottom",
    "overflow",
    "flex",
    "box-sizing",
    "vertical-align",
    "text-underline-offset",
  ];
  function inlineStyles(src, dst) {
    const cs = getComputedStyle(src);
    let s = "";
    EXPORT_PROPS.forEach((p) => {
      const v = cs.getPropertyValue(p);
      if (v && v !== "none" && v !== "auto" && v !== "normal")
        s += p + ":" + v + ";";
    });
    dst.setAttribute("style", s);
    dst.removeAttribute("contenteditable");
    dst.removeAttribute("id");
    const srcKids = [...src.children].filter((c) => !c.matches(EXPORT_SKIP));
    const dstKids = [...dst.children];
    srcKids.forEach((c, i) => {
      if (dstKids[i]) inlineStyles(c, dstKids[i]);
    });
  }
  function buildExportBody() {
    const clone = page.cloneNode(true);
    clone.querySelectorAll(EXPORT_SKIP).forEach((n) => n.remove());
    clone.removeAttribute("contenteditable");
    inlineStyles(page, clone);
    const hdr = clone.querySelector(".cv-header");
    if (hdr) {
      hdr.style.gridTemplateColumns = `minmax(0,${layout.headerSplit}fr) minmax(0,${100 - layout.headerSplit}fr)`;
      hdr.style.columnGap = layout.headerGap + "mm";
    }
    const cols = clone.querySelector(".cv-columns");
    if (cols) {
      cols.style.gridTemplateColumns = `minmax(0,${layout.split}fr) minmax(0,${100 - layout.split}fr)`;
      cols.style.columnGap = layout.gap + "mm";
    }
    const ct = clone.querySelector(".contact");
    if (ct) ct.style.gridColumn = "auto";
    const pc = clone.querySelector(".photo-column");
    if (pc) {
      pc.style.gridColumn = "auto";
      if (!layout.photo) pc.remove();
    }
    clone.querySelectorAll("a").forEach((a) => {
      const href = a.getAttribute("href");
      if (href) a.setAttribute("href", href);
    });
    return clone.outerHTML;
  }
  function downloadBlob(name, type, content) {
    const blob =
        content instanceof Blob ? content : new Blob([content], { type }),
      url = URL.createObjectURL(blob),
      a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  function personName() {
    return (
      ($("name").textContent || "")
        .replace(/[\\/:*?"<>|]+/g, " ")
        .replace(/\s+/g, " ")
        .trim() || "CV"
    );
  }
  function docName() {
    return "CV_" + personName();
  }
  function syncTitle() {
    document.title = docName();
  }
  function fileBase() {
    return docName();
  }
  const MODEL_BLOCKS = new Set([
    "P",
    "DIV",
    "ARTICLE",
    "ADDRESS",
    "H1",
    "H2",
    "H3",
    "H4",
    "H5",
    "H6",
    "LI",
    "UL",
    "OL",
    "BLOCKQUOTE",
    "SECTION",
    "HEADER",
    "ASIDE",
    "FIGURE",
  ]);
  const MODEL_SKIP =
    ".section-resize-guide,.header-handle,.column-handle,.header-content-guide,.margin-guide,.photo-column,.photo-hint,.icon-sprite";
  function styleInfo(n) {
    const cs = getComputedStyle(n),
      td = cs.textDecorationLine || cs.textDecoration || "";
    return {
      color: cs.color,
      bold: (parseInt(cs.fontWeight, 10) || 400) >= 600,
      italic:
        cs.fontStyle === "italic" || cs.fontStyle.indexOf("oblique") === 0,
      underline: td.indexOf("underline") >= 0,
      size: parseFloat(cs.fontSize) || 14.7,
      font: (cs.fontFamily || "").split(",")[0].replace(/["']/g, "").trim(),
      align: cs.textAlign,
      upper: cs.textTransform === "uppercase",
    };
  }
  function runsOf(node, st) {
    const raw = [];
    const walk = (n, s) => {
      Array.prototype.forEach.call(n.childNodes, (k) => {
        if (k.nodeType === 3) {
          const t = k.nodeValue.replace(/\s+/g, " ");
          if (!t.trim()) return;
          raw.push({
            text: s.upper ? t.toUpperCase() : t,
            bold: s.bold,
            italic: s.italic,
            underline: s.underline,
            color: s.color,
            size: s.size,
            font: s.font,
          });
          return;
        }
        if (k.nodeType !== 1) return;
        if (k.tagName === "BR") {
          raw.push({ br: true });
          return;
        }
        if (k.tagName === "SVG" || k.matches(MODEL_SKIP)) return;
        walk(k, styleInfo(k));
      });
    };
    walk(node, st);
    const out = [];
    raw.forEach((r) => {
      if (r.br) {
        out.push(r);
        return;
      }
      const p = out[out.length - 1];
      if (
        p &&
        !p.br &&
        p.bold === r.bold &&
        p.italic === r.italic &&
        p.underline === r.underline &&
        p.color === r.color &&
        p.size === r.size &&
        p.font === r.font
      )
        p.text += r.text;
      else out.push({ ...r });
    });
    if (out.length && !out[0].br) out[0].text = out[0].text.replace(/^\s+/, "");
    const last = out[out.length - 1];
    if (last && !last.br) last.text = last.text.replace(/\s+$/, "");
    return out.filter((r) => r.br || r.text.length);
  }
  function paraOf(n) {
    const cs = getComputedStyle(n),
      st = styleInfo(n),
      fs = parseFloat(cs.fontSize) || 14.7,
      lh = parseFloat(cs.lineHeight) || 0;
    const ls = parseFloat(cs.letterSpacing);
    return {
      runs: runsOf(n, st),
      align: st.align,
      before: parseFloat(cs.marginTop) || 0,
      after: parseFloat(cs.marginBottom) || 0,
      line: lh ? Math.round((lh / fs) * 1000) / 1000 : 0,
      lineH: lh || 0,
      spacing: isFinite(ls) ? ls : 0,
    };
  }
  function collectBlocks(node, out) {
    const kids = [...node.children].filter(
        (c) => c.tagName !== "SVG" && !c.matches(MODEL_SKIP),
      ),
      blockKids = kids.filter((c) => MODEL_BLOCKS.has(c.tagName));
    if (!blockKids.length) {
      const p = paraOf(node);
      if (p.runs.length) out.push(p);
      return;
    }
    const start = out.length;
    blockKids.forEach((c) => collectBlocks(c, out));
    if (out.length > start) {
      const cs = getComputedStyle(node),
        mt = parseFloat(cs.marginTop) || 0,
        mb = parseFloat(cs.marginBottom) || 0;
      if (mt > out[start].before) out[start].before = mt;
      if (mb > out[out.length - 1].after) out[out.length - 1].after = mb;
    }
  }
  function harvestSection(sec) {
    const h = sec.querySelector("h2"),
      blocks = [];
    if (h) {
      const t = paraOf(h);
      if (t.runs.length) {
        t.heading = true;
        blocks.push(t);
      }
    }
    [...sec.children].forEach((c) => {
      if (c === h || c.tagName === "SVG" || c.matches(MODEL_SKIP)) return;
      collectBlocks(c, blocks);
    });
    return {
      title: ((h && h.textContent) || "").trim(),
      blocks,
      after: parseFloat(getComputedStyle(sec).marginBottom) || 0,
    };
  }
  function docModel() {
    const m = {
      title: ($("name").textContent || "CV").trim(),
      name: null,
      headline: null,
      sections: { main: [], side: [] },
      headerGap: layout.headerContentGap,
      page: {
        w: 210,
        h: 297,
        mt: layout.marginTop,
        mr: layout.marginRight,
        mb: layout.marginBottom,
        ml: layout.marginLeft,
        split: layout.split,
        gap: layout.gap,
        headerSplit: layout.headerSplit,
        headerGap: layout.headerGap,
        font:
          (layout.font || "Georgia,serif")
            .split(",")[0]
            .replace(/["']/g, "")
            .trim() || "Georgia",
      },
    };
    const nm = $("name"),
      hl = $("headline");
    if (nm) m.name = paraOf(nm);
    if (hl) m.headline = paraOf(hl);
    const pimg = $("photo");
    if (pimg && layout.photo && !pimg.hidden) {
      const r = pimg.getBoundingClientRect(),
        sc = pageScale() || 1,
        k = 25.4 / 96,
        rw = r.width / sc,
        rh = r.height / sc;
      if (rw > 1 && rh > 1)
        m.photo = {
          src: layout.photo,
          w: Math.round(rw * k * 10) / 10,
          h: Math.round(rh * k * 10) / 10,
        };
    }
    [
      ["main", ".main-column"],
      ["side", ".side-column"],
    ].forEach(([k, sel]) => {
      const col = page.querySelector(sel);
      if (col)
        col
          .querySelectorAll(":scope > .cv-section")
          .forEach((sec) => m.sections[k].push(harvestSection(sec)));
    });
    return m;
  }
  function safeExport(label, fn) {
    try {
      fn();
    } catch (err) {
      const msg = "Export failed: " + ((err && err.message) || label);
      announce(msg);
    }
  }
  function exportDocx() {
    downloadBlob(
      fileBase() + ".docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      CvFormats.docx(docModel()),
    );
  }
  function exportOdt() {
    downloadBlob(
      fileBase() + ".odt",
      "application/vnd.oasis.opendocument.text",
      CvFormats.odt(docModel()),
    );
  }
  function exportRtf() {
    downloadBlob(
      fileBase() + ".rtf",
      "application/rtf",
      CvFormats.rtf(docModel()),
    );
  }
  function exportMd() {
    downloadBlob(
      fileBase() + ".md",
      "text/markdown;charset=utf-8",
      CvFormats.md(docModel()),
    );
  }
  function exportEpub() {
    const body = buildExportBody();
    const xhtml = new XMLSerializer().serializeToString(
      new DOMParser().parseFromString(
        "<!doctype html><html><body>" + body + "</body></html>",
        "text/html",
      ).body,
    );
    downloadBlob(
      fileBase() + ".epub",
      "application/epub+zip",
      CvFormats.epub({
        title: $("name").textContent || "CV",
        body: xhtml,
        photo: layout.photo,
        w: Math.round(210 * 3.7795),
        h: Math.round(297 * 3.7795),
      }),
    );
  }
  let pristineMarkup = "";
  async function resetAll() {
    if (
      !(await openConfirmModal({
        title: "Reset everything",
        message: "This clears all content, formatting and the saved draft.",
        confirmText: "Reset",
      }))
    )
      return;
    localStorage.removeItem(key);
    data = clone(original);
    layout = { ...defaults, sectionGaps: {} };
    page.innerHTML = sanitize(pristineMarkup);
    render(data);
    refreshRefs();
    applyLayout();
    renderForm();
    save();
    announce("Everything was reset");
  }
  async function resetContent() {
    if (
      !(await openConfirmModal({
        title: "Reset content",
        message:
          "Reset the text content to the original CV? Your layout and formatting stay.",
        confirmText: "Reset",
      }))
    )
      return;
    data = clone(original);
    page.innerHTML = sanitize(pristineMarkup);
    render(data);
    refreshRefs();
    applyLayout();
    renderForm();
    save();
    announce("Content was reset");
  }
  function clearInlineFormat() {
    page.querySelectorAll("font").forEach((f) => {
      f.replaceWith(...[...f.childNodes]);
    });
    page.querySelectorAll("[style]").forEach((n) => n.removeAttribute("style"));
  }
  async function resetFormatting() {
    if (
      !(await openConfirmModal({
        title: "Reset formatting",
        message:
          "Reset all formatting and layout to the defaults? Your text stays.",
        confirmText: "Reset",
      }))
    )
      return;
    const photo = layout.photo;
    layout = { ...defaults, sectionGaps: {}, photo };
    clearInlineFormat();
    refreshRefs();
    applyLayout();
    renderForm();
    save();
    announce("Formatting was reset");
  }
  function exportHtml() {
    const body = buildExportBody();
    const title = esc($("name").textContent || "CV");
    const doc = `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} — CV</title><style>@page{size:A4 portrait;margin:0}*{box-sizing:border-box}html,body{margin:0;padding:0}body{background:#f2f4f7;display:flex;justify-content:center;padding:24px 12px;-webkit-print-color-adjust:exact;print-color-adjust:exact}.cv-page{position:relative;width:210mm;height:297mm;overflow:hidden;background:#fff;box-shadow:0 7px 28px #17212f1c}a{color:inherit}@media print{body{background:#fff;padding:0;display:block}.cv-page{box-shadow:none;transform:none!important;height:296.8mm!important;min-height:296.8mm!important;margin:0;break-after:avoid;page-break-after:avoid}}</style></head><body>${body}</body></html>`;
    downloadBlob(fileBase() + ".html", "text/html;charset=utf-8", doc);
  }
  function exportWord() {
    downloadBlob(
      fileBase() + ".doc",
      "application/msword;charset=utf-8",
      CvFormats.doc(docModel()),
    );
  }
  function exportTxt() {
    const text = page.innerText
      .replace(/^1\s*\n/, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    downloadBlob(fileBase() + ".txt", "text/plain;charset=utf-8", text);
  }
  const exportToggle = $("export-toggle"),
    exportList = $("export-list");
  function closeExport() {
    exportList.hidden = true;
    exportToggle.setAttribute("aria-expanded", "false");
  }
  exportToggle.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = exportList.hidden;
    closeReset();
    exportList.hidden = !open;
    exportToggle.setAttribute("aria-expanded", String(open));
  });
  exportList.addEventListener("click", (e) => {
    const b = e.target.closest("[data-export]");
    if (!b) return;
    const t = b.dataset.export;
    closeExport();
    safeExport(t, () => {
      if (t === "pdf") setTimeout(() => window.print(), 50);
      else if (t === "doc") exportWord();
      else if (t === "docx") exportDocx();
      else if (t === "odt") exportOdt();
      else if (t === "rtf") exportRtf();
      else if (t === "epub") exportEpub();
      else if (t === "md") exportMd();
      else if (t === "html") exportHtml();
      else if (t === "txt") exportTxt();
      else if (t === "data") exportData();
    });
  });
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".export-menu")) closeExport();
    if (!e.target.closest(".reset-menu")) closeReset();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeExport();
      closeReset();
    }
  });
  const resetToggle = $("reset-toggle"),
    resetList = $("reset-list");
  function closeReset() {
    if (resetList) resetList.hidden = true;
    if (resetToggle) resetToggle.setAttribute("aria-expanded", "false");
  }
  resetToggle.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = resetList.hidden;
    closeExport();
    resetList.hidden = !open;
    resetToggle.setAttribute("aria-expanded", String(open));
  });
  resetList.addEventListener("click", (e) => {
    const b = e.target.closest("[data-reset]");
    if (!b) return;
    closeReset();
    if (b.dataset.reset === "all") resetAll();
    else if (b.dataset.reset === "format") resetFormatting();
    else if (b.dataset.reset === "content") resetContent();
  });
  const publishToggle = $("publish-toggle"),
    publishList = $("publish-list"),
    publishStatus = $("publish-status");
  let publishedVersion = null,
    publishedUpdatedAt = null,
    publishedSnapshot = null;
  function closePublish() {
    if (publishList) publishList.hidden = true;
    if (publishToggle) publishToggle.setAttribute("aria-expanded", "false");
  }
  if (publishToggle && publishList) {
    publishToggle.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = publishList.hidden;
      closeExport();
      closeReset();
      publishList.hidden = !open;
      publishToggle.setAttribute("aria-expanded", String(open));
    });
    publishList.addEventListener("click", (e) => {
      const b = e.target.closest("[data-publish]");
      if (!b) return;
      const t = b.dataset.publish;
      closePublish();
      if (t === "publish") doPublish();
      else if (t === "status") refreshPublishedStatus();
    });
  }
  function updatePublishStatusText() {
    if (!publishStatus) return;
    const parts = [];
    if (publishedVersion !== null) parts.push("Published v" + publishedVersion);
    if (publishedUpdatedAt)
      parts.push(new Date(publishedUpdatedAt).toLocaleString());
    const diff =
      publishedSnapshot !== null && publishedSnapshot !== currentSnapshot();
    if (publishedVersion !== null)
      parts.push(diff ? "Local draft differs" : "In sync with published");
    publishStatus.textContent = parts.join(" \u00b7 ");
  }
  function currentSnapshot() {
    try {
      return JSON.stringify({ data, markup: collectMarkup(), layout });
    } catch (e) {
      return "";
    }
  }
  async function refreshPublishedStatus() {
    try {
      const res = await fetch("/api/cv/public", { cache: "no-store" });
      if (!res.ok) throw new Error("http " + res.status);
      const json = await res.json();
      if (!json.published) {
        publishedVersion = null;
        publishedUpdatedAt = null;
        publishedSnapshot = null;
        updatePublishStatusText();
        showToast("No published CV yet", "info");
        return;
      }
      publishedVersion = json.version;
      publishedUpdatedAt = json.updated_at;
      publishedSnapshot = JSON.stringify({
        data: json.data,
        markup: json.markup,
        layout: json.layout,
      });
      updatePublishStatusText();
      announce("Published status refreshed");
    } catch (e) {
      showToast("Could not refresh published status", "error");
    }
  }
  async function doPublish() {
    if (!authed) {
      openAuthModal();
      showToast("Login required to publish", "error");
      return;
    }
    const snapshot = currentSnapshot();
    if (
      !(await openConfirmModal({
        title: "Publish CV",
        message: "Publish the current CV to the public resume page?",
        confirmText: "Publish",
      }))
    )
      return;
    if (publishStatus) publishStatus.textContent = "Publishing\u2026";
    try {
      const parsed = JSON.parse(snapshot);
      const res = await fetch('/api/cv/publish', {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(parsed),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        const msg =
          (json && (json.error || (json.details && json.details.join(", ")))) ||
          "HTTP " + res.status;
        showToast("Publish failed: " + msg, "error");
        updatePublishStatusText();
        return;
      }
      publishedVersion = json.version;
      publishedUpdatedAt = json.updated_at;
      publishedSnapshot = snapshot;
      updatePublishStatusText();
      showToast("Published successfully (v" + json.version + ")", "success");
    } catch (e) {
      showToast(
        "Publish failed: " + (e && e.message ? e.message : "network error"),
        "error",
      );
      updatePublishStatusText();
    }
  }
  document.addEventListener("click", (e) => {
    if (
      publishList &&
      !e.target.closest(".publish-menu") &&
      !publishList.hidden
    )
      closePublish();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closePublish();
  });
  setTimeout(refreshPublishedStatus, 500);
  const authBtn = $("auth-btn"),
    authModal = $("auth-modal"),
    authPassword = $("auth-password"),
    authError = $("auth-error"),
    authCancel = $("auth-cancel"),
    authSubmit = $("auth-submit"),
    logoutModal = $("logout-modal"),
    logoutCancel = $("logout-cancel"),
    logoutConfirm = $("logout-confirm"),
    confirmModal = $("confirm-modal"),
    confirmTitle = $("confirm-modal-title"),
    confirmMessage = $("confirm-modal-message"),
    confirmCancel = $("confirm-cancel"),
    confirmOk = $("confirm-ok");
  let authed = false;
  function setAuthed(v) {
    authed = !!v;
    if (authBtn) {
      const label = authed ? "Logout" : "Login";
      authBtn.setAttribute("aria-label", label);
      authBtn.setAttribute("title", label);
      const use = authBtn.querySelector("use");
      if (use) use.setAttribute("href", authed ? "#i-logout" : "#i-user");
      authBtn.classList.toggle("is-authed", authed);
    }
  }
  async function checkSession() {
    try {
      const res = await fetch("/api/auth/session", {
        cache: "no-store",
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));
      setAuthed(!!(json && json.authenticated));
    } catch (e) {
      setAuthed(false);
    }
  }
  let authReturnFocus = null;
  function authFocusable() {
    if (!authModal) return [];
    return [
      ...authModal.querySelectorAll(
        'button, input, [href], [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((n) => !n.disabled && !n.hidden);
  }
  function openAuthModal() {
    if (!authModal) return;
    authReturnFocus = document.activeElement;
    authModal.hidden = false;
    if (authPassword) {
      authPassword.value = "";
      authPassword.focus();
    }
    if (authError) {
      authError.hidden = true;
      authError.textContent = "";
    }
  }
  function closeAuthModal() {
    if (!authModal || authModal.hidden) return;
    authModal.hidden = true;
    const target =
      authReturnFocus && authReturnFocus.focus ? authReturnFocus : authBtn;
    authReturnFocus = null;
    if (target && target.focus) target.focus();
  }
  let logoutReturnFocus = null;
  function openLogoutModal() {
    if (!logoutModal) return;
    logoutReturnFocus = document.activeElement;
    logoutModal.hidden = false;
    if (logoutConfirm) logoutConfirm.focus();
  }
  function closeLogoutModal() {
    if (!logoutModal || logoutModal.hidden) return;
    logoutModal.hidden = true;
    const target =
      logoutReturnFocus && logoutReturnFocus.focus
        ? logoutReturnFocus
        : authBtn;
    logoutReturnFocus = null;
    if (target && target.focus) target.focus();
  }
  let confirmResolver = null;
  let confirmReturnFocus = null;
  function openConfirmModal(opts) {
    opts = opts || {};
    if (!confirmModal) return Promise.resolve(false);
    confirmReturnFocus = document.activeElement;
    if (confirmTitle) confirmTitle.textContent = opts.title || "Confirm";
    if (confirmMessage) confirmMessage.textContent = opts.message || "";
    if (confirmCancel) confirmCancel.textContent = opts.cancelText || "Cancel";
    if (confirmOk) confirmOk.textContent = opts.confirmText || "Confirm";
    confirmModal.hidden = false;
    if (confirmOk) confirmOk.focus();
    return new Promise((resolve) => {
      confirmResolver = resolve;
    });
  }
  function closeConfirmModal(result) {
    if (!confirmModal || confirmModal.hidden) return;
    confirmModal.hidden = true;
    const resolver = confirmResolver;
    confirmResolver = null;
    if (resolver) resolver(!!result);
    const target =
      confirmReturnFocus && confirmReturnFocus.focus
        ? confirmReturnFocus
        : authBtn || document.body;
    confirmReturnFocus = null;
    if (target && target.focus) target.focus();
  }
  async function submitLogin() {
    const pw = authPassword ? authPassword.value : "";
    if (!pw) {
      if (authError) {
        authError.textContent = "Password required";
        authError.hidden = false;
      }
      return;
    }
    if (authSubmit) authSubmit.disabled = true;
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ password: pw }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) {
        const msg = (json && json.error) || "HTTP " + res.status;
        if (authError) {
          authError.textContent = "Login failed: " + msg;
          authError.hidden = false;
        }
        setAuthed(false);
        return;
      }
      closeAuthModal();
      setAuthed(true);
      announce("Logged in");
    } catch (e) {
      if (authError) {
        authError.textContent = "Network error";
        authError.hidden = false;
      }
    } finally {
      if (authSubmit) authSubmit.disabled = false;
    }
  }
  async function doLogout() {
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch (e) {}
    closeLogoutModal();
    setAuthed(false);
    showToast("Logged out", "info");
  }
  if (authBtn) {
    authBtn.addEventListener("click", () => {
      if (authed) openLogoutModal();
      else openAuthModal();
    });
  }
  if (authCancel) authCancel.addEventListener("click", closeAuthModal);
  if (authModal)
    authModal.addEventListener("click", (e) => {
      if (e.target === authModal) closeAuthModal();
    });
  if (logoutCancel) logoutCancel.addEventListener("click", closeLogoutModal);
  if (logoutConfirm) logoutConfirm.addEventListener("click", doLogout);
  if (logoutModal)
    logoutModal.addEventListener("click", (e) => {
      if (e.target === logoutModal) closeLogoutModal();
    });
  if (confirmCancel)
    confirmCancel.addEventListener("click", () => closeConfirmModal(false));
  if (confirmOk)
    confirmOk.addEventListener("click", () => closeConfirmModal(true));
  if (confirmModal)
    confirmModal.addEventListener("click", (e) => {
      if (e.target === confirmModal) closeConfirmModal(false);
    });
  const authForm = $("auth-form");
  if (authForm) {
    authForm.addEventListener("submit", (e) => {
      e.preventDefault();
      submitLogin();
    });
  }
  document.addEventListener("keydown", (e) => {
    if (confirmModal && !confirmModal.hidden) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeConfirmModal(false);
      }
      return;
    }
    if (logoutModal && !logoutModal.hidden) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeLogoutModal();
      }
      return;
    }
    if (!authModal || authModal.hidden) return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeAuthModal();
      return;
    }
    if (e.key !== "Tab") return;
    const items = authFocusable();
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || !authModal.contains(active))) {
      e.preventDefault();
      last.focus();
    } else if (
      !e.shiftKey &&
      (active === last || !authModal.contains(active))
    ) {
      e.preventDefault();
      first.focus();
    }
  });
  checkSession();
  const sideTabs = [...document.querySelectorAll(".side-tab")];
  function selectTab(tab) {
    sideTabs.forEach((x) => {
      const on = x === tab;
      x.classList.toggle("active", on);
      x.setAttribute("aria-selected", String(on));
      x.tabIndex = on ? 0 : -1;
    });
    $("layout-panel").hidden = tab.dataset.panel !== "layout-panel";
    $("content-panel").hidden = tab.dataset.panel !== "content-panel";
    if (tab.dataset.panel === "content-panel") renderForm();
    fitSoon();
  }
  sideTabs.forEach((tab, i) => {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", (e) => {
      const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
      if (keys.indexOf(e.key) < 0) return;
      e.preventDefault();
      const next =
        e.key === "ArrowRight"
          ? sideTabs[(i + 1) % sideTabs.length]
          : e.key === "ArrowLeft"
            ? sideTabs[(i - 1 + sideTabs.length) % sideTabs.length]
            : e.key === "Home"
              ? sideTabs[0]
              : sideTabs[sideTabs.length - 1];
      next.focus();
      selectTab(next);
    });
  });
  document.querySelectorAll("[title]").forEach((n) => {
    if (!n.hasAttribute("aria-label") && !(n.textContent || "").trim())
      n.setAttribute("aria-label", n.getAttribute("title"));
  });
  const root = $("form-root");
  const schemas = [
    {
      key: "contact",
      title: "Contact information",
      kind: "strings",
      fields: [["value", "Contact line"]],
    },
    {
      key: "experience",
      title: "Experience",
      kind: "objects",
      fields: [
        ["organization", "Organization"],
        ["location", "Location"],
        ["role", "Role"],
        ["date", "Date"],
        ["description", "Description", true],
      ],
    },
    {
      key: "education",
      title: "Education",
      kind: "objects",
      fields: [
        ["institution", "Institution"],
        ["level", "Level"],
        ["date", "Date"],
      ],
    },
    {
      key: "projects",
      title: "Projects",
      kind: "objects",
      fields: [
        ["name", "Project name"],
        ["description", "Description", true],
      ],
    },
    {
      key: "skills",
      title: "Skills",
      kind: "skills",
      fields: [
        ["label", "Category"],
        ["value", "Skills", true],
      ],
    },
    {
      key: "awards",
      title: "Awards & Achievements",
      kind: "strings",
      fields: [["value", "Award or achievement", true]],
    },
  ];
  function field(value, label, multi, onChange) {
    const wrap = el(document.createElement("div"), "label", "form-field");
    el(wrap, "span", "", label);
    const input = document.createElement(multi ? "textarea" : "input");
    input.value = value ?? "";
    input.addEventListener("input", () => onChange(input.value));
    wrap.append(input);
    return wrap;
  }
  let orderDrag = null;
  function orderCard() {
    const wrap = el(root, "section", "form-section"),
      head = el(wrap, "div", "form-section-head");
    el(head, "strong", "", "Section order");
    el(head, "span", "", "Drag to reorder");
    const body = el(wrap, "div", "form-section-body");
    [
      ["main-column", "Left column"],
      ["side-column", "Right column"],
    ].forEach(([cls, label]) => {
      const col = page.querySelector("." + cls);
      if (!col) return;
      el(body, "div", "order-label", label);
      const list = el(body, "div", "order-list");
      list.dataset.col = cls;
      [...col.querySelectorAll(":scope > .cv-section")].forEach((sec) => {
        const h = sec.querySelector("h2"),
          name = ((h && h.textContent) || "Section").trim();
        const row = el(list, "div", "order-row");
        row.draggable = true;
        row.dataset.key = sectionKey(sec);
        row.tabIndex = 0;
        row.setAttribute("role", "button");
        row.setAttribute("aria-label", "Move " + name + " up or down");
        el(
          row,
          "span",
          "order-grip",
          '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01"/></svg>',
        );
        el(row, "span", "order-name", name);
        row.title = "Drag to move " + name;
        row.addEventListener("keydown", (e) => {
          if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
          e.preventDefault();
          const to =
            e.key === "ArrowUp"
              ? row.previousElementSibling
              : row.nextElementSibling;
          if (!to) return;
          list.insertBefore(row, e.key === "ArrowUp" ? to : to.nextSibling);
          announce(name + " moved " + (e.key === "ArrowUp" ? "up" : "down"));
          commitOrder(list, row.dataset.key);
        });
        list.append(row);
      });
      list.addEventListener("dragstart", (e) => {
        const row = e.target.closest(".order-row");
        if (!row) return;
        orderDrag = row;
        row.classList.add("dragging");
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", row.dataset.key);
        }
      });
      list.addEventListener("dragover", (e) => {
        const row = e.target.closest(".order-row");
        if (
          !row ||
          !orderDrag ||
          row === orderDrag ||
          row.parentElement !== orderDrag.parentElement
        )
          return;
        e.preventDefault();
        const r = row.getBoundingClientRect();
        list.insertBefore(
          orderDrag,
          e.clientY - r.top > r.height / 2 ? row.nextSibling : row,
        );
      });
      list.addEventListener("drop", (e) => e.preventDefault());
      list.addEventListener("dragend", () => {
        if (!orderDrag) return;
        orderDrag.classList.remove("dragging");
        orderDrag = null;
        setTimeout(() => commitOrder(list), 0);
      });
      body.append(list);
    });
    const addWrap = el(body, "div", "add-section-group");
    const addLeft = document.createElement("button");
    addLeft.type = "button";
    addLeft.className = "btn primary small";
    addLeft.textContent = "Add section to left column";
    addLeft.addEventListener("click", () => addCustomSection("main-column"));
    const addRight = document.createElement("button");
    addRight.type = "button";
    addRight.className = "btn ghost small";
    addRight.textContent = "Add section to right column";
    addRight.addEventListener("click", () => addCustomSection("side-column"));
    addWrap.append(addLeft, addRight);
    return wrap;
  }
  function commitOrder(list, keepKey) {
    const col = page.querySelector("." + list.dataset.col);
    if (!col) return;
    const map = {};
    [...col.querySelectorAll(":scope > .cv-section")].forEach((sec) => {
      map[sectionKey(sec)] = sec;
    });
    const seq = [...list.querySelectorAll(".order-row")]
      .map((r) => map[r.dataset.key])
      .filter(Boolean);
    if (!seq.length) return;
    seq.forEach((sec) => col.append(sec));
    addSectionGuides();
    applyLayout();
    save();
    renderForm();
    if (keepKey) {
      const row = [...document.querySelectorAll(".order-row")].find(
        (r) => r.dataset.key === keepKey,
      );
      if (row) row.focus();
    }
  }
  function addCustomSection(colClass) {
    const col = page.querySelector("." + colClass);
    if (!col) return;
    const sec = document.createElement("section");
    sec.className = "cv-section";
    const h = document.createElement("h2");
    h.contentEditable = "true";
    h.textContent = "New section";
    sec.append(h);
    const wrap = document.createElement("div");
    wrap.className = "entry-list";
    wrap.contentEditable = "true";
    const p = document.createElement("p");
    p.className = "body-copy";
    p.textContent = "Add content here.";
    wrap.append(p);
    sec.append(wrap);
    col.append(sec);
    addSectionGuides();
    refreshRefs();
    applyLayout();
    save();
    renderForm();
    announce("Section added");
  }
  function renderForm() {
    root.replaceChildren();
    orderCard();
    const profile = el(root, "section", "form-section");
    el(
      profile,
      "div",
      "form-section-head",
      "<strong>Personal information</strong>",
    );
    const body = el(profile, "div", "form-section-body");
    [
      ["name", "Full name"],
      ["headline", "Headline"],
    ].forEach(([k, l]) =>
      body.append(
        field(data[k], l, false, (v) => {
          data[k] = v;
          updateFromForm(true);
        }),
      ),
    );
    const langSec = el(root, "section", "form-section"),
      langHead = el(langSec, "div", "form-section-head");
    el(langHead, "strong", "", "Languages");
    const langBody = el(langSec, "div", "form-section-body");
    langBody.append(
      field(data.languages, "Languages", true, (v) => {
        data.languages = v;
        updateFromForm(true);
      }),
    );
    schemas.forEach((schema) => {
      const sec = el(root, "section", "form-section"),
        head = el(sec, "div", "form-section-head");
      el(head, "strong", "", schema.title);
      el(head, "span", "", `${(data[schema.key] || []).length} items`);
      const b = el(sec, "div", "form-section-body");
      (data[schema.key] || []).forEach((item, i) => {
        const card = el(b, "div", "form-item"),
          top = el(card, "div", "form-item-head");
        const titleFallback = `${schema.title} ${i + 1}`,
          titleText = () =>
            schema.kind === "strings"
              ? titleFallback
              : item.organization ||
                item.institution ||
                item.name ||
                item[0] ||
                titleFallback,
          titleEl = el(top, "strong", "", titleText());
        const acts = el(top, "div", "form-item-actions");
        [
          ['<svg viewBox="0 0 24 24"><path d="m6 14 6-6 6 6"/></svg>', "up"],
          ['<svg viewBox="0 0 24 24"><path d="m6 10 6 6 6-6"/></svg>', "down"],
          [
            '<svg viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/></svg>',
            "remove",
          ],
        ].forEach(([txt, act]) => {
          const btn = el(
            acts,
            "button",
            "" + (act === "remove" ? "remove" : ""),
            txt,
          );
          btn.type = "button";
          btn.setAttribute(
            "aria-label",
            (act === "remove" ? "Remove " : "Move ") +
              schema.title.replace(/s$/, "") +
              " " +
              (i + 1) +
              (act === "up" ? " up" : act === "down" ? " down" : ""),
          );
          btn.disabled =
            (act === "up" && i === 0) ||
            (act === "down" && i === data[schema.key].length - 1);
          btn.addEventListener("click", () => {
            const arr = data[schema.key];
            if (act === "remove") arr.splice(i, 1);
            else {
              const j = i + (act === "up" ? -1 : 1);
              [arr[i], arr[j]] = [arr[j], arr[i]];
            }
            renderForm();
            updateFromForm();
          });
        });
        const syncTitle = () => {
          if (titleEl) titleEl.textContent = titleText();
        };
        if (schema.kind === "strings")
          card.append(
            field(item, schema.fields[0][1], schema.fields[0][2], (v) => {
              data[schema.key][i] = v;
              updateFromForm(true);
            }),
          );
        else if (schema.kind === "skills")
          schema.fields.forEach(([k, l, m], j) =>
            card.append(
              field(item[j], l, m, (v) => {
                data[schema.key][i][j] = v;
                syncTitle();
                updateFromForm(true);
              }),
            ),
          );
        else
          schema.fields.forEach(([k, l, m]) =>
            card.append(
              field(item[k], l, m, (v) => {
                data[schema.key][i][k] = v;
                syncTitle();
                updateFromForm(true);
              }),
            ),
          );
      });
      const add = el(
        b,
        "button",
        "form-add",
        '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg> Add ' +
          schema.title.replace(/s$/, ""),
      );
      add.type = "button";
      add.addEventListener("click", () => {
        if (schema.kind === "strings") data[schema.key].push("");
        else if (schema.kind === "skills")
          data[schema.key].push(["New category", ""]);
        else {
          const o = {};
          schema.fields.forEach(([k]) => (o[k] = ""));
          data[schema.key].push(o);
        }
        renderForm();
        updateFromForm();
      });
    });
  }
  function updateFromForm(keepForm) {
    render(data);
    if (!keepForm) renderForm();
    applyLayout();
    save();
  }
  const fileMarkup =
    typeof window.CV_MARKUP === "string" ? window.CV_MARKUP : "";
  const fileLayout =
    window.CV_LAYOUT && typeof window.CV_LAYOUT === "object"
      ? window.CV_LAYOUT
      : null;
  const firstVisit = !localStorage.getItem(key) && !fileMarkup;
  render(data);
  renderForm();
  restore();
  if (fileLayout || fileMarkup) {
    if (fileLayout)
      layout = {
        ...defaults,
        ...fileLayout,
        sectionGaps: { ...(fileLayout.sectionGaps || {}) },
      };
    if (fileMarkup) {
      data = clone(original);
      page.innerHTML = sanitize(fileMarkup);
      const pn = page.querySelector(".page-number");
      if (pn) pn.remove();
      addSectionGuides();
      refreshRefs();
      renderForm();
    }
  }
  if (firstVisit && window.matchMedia("(max-width:900px)").matches)
    layout.sideHidden = true;
  layout.split = Math.min(
    78,
    Math.max(50, Number(layout.split) || defaults.split),
  );
  layout.sideWidth = clampSide(layout.sideWidth);
  if (window.innerWidth > 900) layout.sideHidden = false;
  applyLayout();
  save();
  applyZoom();
})();
