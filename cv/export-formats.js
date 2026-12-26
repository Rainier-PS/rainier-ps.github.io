(function (global) {
  "use strict";

  const escX = (s) =>
    String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const rgb = (c) => {
    const m = /rgba?\(([^)]+)\)/.exec(c || "");
    if (!m) return [34, 34, 34];
    const p = m[1].split(",").map(parseFloat);
    return [p[0] | 0, p[1] | 0, p[2] | 0];
  };
  const hex = (c) => {
    const a = rgb(c);
    return (
      "#" +
      a
        .map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0"))
        .join("")
    );
  };
  const pt = (px) => Math.round((px || 0) * 0.75 * 10) / 10;
  const cmPx = (px) => Math.round((((px || 0) * 0.75) / 28.3465) * 1000) / 1000;
  const cmMm = (mm) => Math.round(mm * 100) / 1000;
  const TW = (mm) => Math.round((mm * 1440) / 25.4);
  const align = (a) =>
    ({ center: "center", right: "right", justify: "justify", end: "end" })[a] ||
    "start";

  const CRC = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(b) {
    let c = 0xffffffff;
    for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }
  function zip(files) {
    const enc = new TextEncoder(),
      parts = [],
      central = [];
    const d = new Date();
    const time =
      ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) &
      0xffff;
    const date =
      (((d.getFullYear() - 1980) << 9) |
        ((d.getMonth() + 1) << 5) |
        d.getDate()) &
      0xffff;
    let off = 0;
    files.forEach((f) => {
      const nm = enc.encode(f.name),
        data = typeof f.data === "string" ? enc.encode(f.data) : f.data,
        crc = crc32(data);
      const lh = new Uint8Array(30 + nm.length),
        lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(10, time, true);
      lv.setUint16(12, date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nm.length, true);
      lh.set(nm, 30);
      parts.push(lh, data);
      const ch = new Uint8Array(46 + nm.length),
        cd = new DataView(ch.buffer);
      cd.setUint32(0, 0x02014b50, true);
      cd.setUint16(4, 20, true);
      cd.setUint16(6, 20, true);
      cd.setUint16(8, 0x0800, true);
      cd.setUint16(12, time, true);
      cd.setUint16(14, date, true);
      cd.setUint32(16, crc, true);
      cd.setUint32(20, data.length, true);
      cd.setUint32(24, data.length, true);
      cd.setUint16(28, nm.length, true);
      cd.setUint32(42, off, true);
      ch.set(nm, 46);
      central.push(ch);
      off += lh.length + data.length;
    });
    let csize = 0;
    central.forEach((c) => (csize += c.length));
    const end = new Uint8Array(22),
      ec = new DataView(end.buffer);
    ec.setUint32(0, 0x06054b50, true);
    ec.setUint16(8, files.length, true);
    ec.setUint16(10, files.length, true);
    ec.setUint32(12, csize, true);
    ec.setUint32(16, off, true);
    const out = new Uint8Array(off + csize + 22);
    let p = 0;
    [...parts, ...central, end].forEach((c) => {
      out.set(c, p);
      p += c.length;
    });
    return out;
  }

  const HANDLE_MM = (5 * 25.4) / 96;
  function dxRun(r, defFont, tracking) {
    if (r.br) return "<w:r><w:br/></w:r>";
    const pr = [],
      f = r.font || defFont;
    if (f)
      pr.push(
        '<w:rFonts w:ascii="' + escX(f) + '" w:hAnsi="' + escX(f) + '"/>',
      );
    if (r.bold) pr.push("<w:b/><w:bCs/>");
    if (r.italic) pr.push("<w:i/><w:iCs/>");
    if (r.color) pr.push('<w:color w:val="' + hex(r.color).slice(1) + '"/>');
    if (tracking)
      pr.push('<w:spacing w:val="' + Math.round(tracking * 15) + '"/>');
    if (r.size) {
      const h = Math.round(pt(r.size) * 2);
      pr.push('<w:sz w:val="' + h + '"/><w:szCs w:val="' + h + '"/>');
    }
    if (r.underline) pr.push('<w:u w:val="single"/>');
    return (
      "<w:r>" +
      (pr.length ? "<w:rPr>" + pr.join("") + "</w:rPr>" : "") +
      '<w:t xml:space="preserve">' +
      escX(r.text) +
      "</w:t></w:r>"
    );
  }
  function dxPara(p, defFont) {
    const sp = [];
    if (p.before) sp.push('w:before="' + Math.round(p.before * 15) + '"');
    if (p.after) sp.push('w:after="' + Math.round(p.after * 15) + '"');
    if (p.lineH)
      sp.push('w:line="' + Math.round(p.lineH * 15) + '" w:lineRule="exact"');
    else if (p.line)
      sp.push('w:line="' + Math.round(p.line * 240) + '" w:lineRule="auto"');
    const runs = (p.runs || [])
      .map((r) => dxRun(r, defFont, p.spacing))
      .join("");
    return (
      "<w:p><w:pPr>" +
      (sp.length ? "<w:spacing " + sp.join(" ") + "/>" : "") +
      '<w:jc w:val="' +
      ({ center: "center", right: "right", justify: "both" }[p.align] ||
        "left") +
      '"/></w:pPr>' +
      runs +
      "</w:p>"
    );
  }
  function dxTable(widths, cells) {
    return (
      '<w:tbl><w:tblPr><w:tblW w:w="' +
      widths.reduce((a, b) => a + b, 0) +
      '" w:type="dxa"/>' +
      '<w:tblBorders><w:top w:val="none" w:sz="0"/><w:left w:val="none" w:sz="0"/><w:bottom w:val="none" w:sz="0"/><w:right w:val="none" w:sz="0"/><w:insideH w:val="none" w:sz="0"/><w:insideV w:val="none" w:sz="0"/></w:tblBorders>' +
      '<w:tblLayout w:type="fixed"/>' +
      '<w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
      "<w:tblGrid>" +
      widths.map((w) => '<w:gridCol w:w="' + w + '"/>').join("") +
      "</w:tblGrid><w:tr>" +
      cells +
      "</w:tr></w:tbl>"
    );
  }
  function dxCell(w, inner) {
    return (
      '<w:tc><w:tcPr><w:tcW w:w="' +
      w +
      '" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr>' +
      (inner || "<w:p/>") +
      "</w:tc>"
    );
  }
  function dxSpacer(w) {
    return dxCell(
      w,
      '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>',
    );
  }
  function dxDrawing(relId, wmm, hmm, id) {
    const cx = Math.round(wmm * 36000),
      cy = Math.round(hmm * 36000);
    return (
      '<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' +
      cx +
      '" cy="' +
      cy +
      '"/>' +
      '<wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="' +
      id +
      '" name="Photo ' +
      id +
      '"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>' +
      '<pic:nvPicPr><pic:cNvPr id="' +
      id +
      '" name="photo"/><pic:cNvPicPr><a:picLocks noChangeAspect="1"/></pic:cNvPicPr></pic:nvPicPr>' +
      '<pic:blipFill><a:blip r:embed="' +
      relId +
      '"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' +
      cx +
      '" cy="' +
      cy +
      '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>' +
      "</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing>"
    );
  }
  const imgData = (src) => {
    const hit = /^data:image\/([a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(
      src || "",
    );
    if (!hit) return null;
    const name = hit[1].toLowerCase(),
      mime = "image/" + (name === "jpg" ? "jpeg" : name);
    const ext = /png/.test(mime) ? "png" : /gif/.test(mime) ? "gif" : "jpg";
    const bin = atob(hit[2].replace(/\s+/g, "")),
      u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return { mime, file: "photo." + ext, bytes: u8 };
  };
  function docx(m) {
    const pg = m.page,
      defFont = pg.font || "Georgia";
    const totalMm = 210 - pg.ml - pg.mr,
      totalW = TW(totalMm);
    const img = m.photo && m.photo.src ? imgData(m.photo.src) : null;
    const headParas = [m.name, m.headline]
      .filter(Boolean)
      .map((p) => dxPara(p, defFont))
      .join("");
    const hGap = pg.headerGap == null ? 6 : +pg.headerGap,
      hSplit = pg.headerSplit == null ? 73 : +pg.headerSplit;
    const hSpace = TW(2 * hGap + HANDLE_MM),
      hUsable = totalMm - 2 * hGap - HANDLE_MM;
    const idW = TW((hUsable * hSplit) / 100),
      photoW = TW((hUsable * (100 - hSplit)) / 100);
    const head = img
      ? dxTable(
          [idW, hSpace, photoW],
          dxCell(idW, headParas || "<w:p/>") +
            dxSpacer(hSpace) +
            dxCell(
              photoW,
              '<w:p><w:pPr><w:spacing w:before="0" w:after="0"/><w:jc w:val="right"/></w:pPr><w:r>' +
                dxDrawing("rId2", m.photo.w, m.photo.h, 1) +
                "</w:r></w:p>",
            ),
        )
      : headParas;
    const gap = m.headerGap
      ? '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="' +
        TW(m.headerGap) +
        '" w:lineRule="exact"/></w:pPr></w:p>'
      : "";
    const flow = (list) =>
      (list || [])
        .map((s) => {
          const b = (s.blocks || []).slice();
          if (!b.length) return "";
          if (s.after)
            b[b.length - 1] = Object.assign({}, b[b.length - 1], {
              after: s.after,
            });
          return b.map((p) => dxPara(p, defFont)).join("");
        })
        .join("");
    const gapMm = 2 * (pg.gap || 0) + HANDLE_MM,
      usable = totalMm - gapMm;
    const lw = TW((usable * (pg.split || 70)) / 100),
      rw = TW((usable * (100 - (pg.split || 70))) / 100),
      gutter = TW(gapMm);
    const table = dxTable(
      [lw, gutter, rw],
      dxCell(lw, flow(m.sections.main)) +
        dxSpacer(gutter) +
        dxCell(rw, flow(m.sections.side)),
    );
    const sect =
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="' +
      TW(pg.mt) +
      '" w:right="' +
      TW(pg.mr) +
      '" w:bottom="' +
      TW(pg.mb) +
      '" w:left="' +
      TW(pg.ml) +
      '" w:header="425" w:footer="425" w:gutter="0"/></w:sectPr>';
    const document =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>' +
      head +
      gap +
      table +
      '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="1" w:lineRule="exact"/></w:pPr></w:p>' +
      sect +
      "</w:body></w:document>";
    const styles =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>' +
      '<w:rFonts w:ascii="' +
      escX(defFont) +
      '" w:hAnsi="' +
      escX(defFont) +
      '" w:cs="' +
      escX(defFont) +
      '"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>';
    const settings =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:zoom w:percent="100"/><w:defaultTabStop w:val="708"/>' +
      '<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';
    const ct =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      (img
        ? '<Default Extension="' +
          img.file.split(".").pop() +
          '" ContentType="' +
          img.mime +
          '"/>'
        : "") +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>';
    const rootRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
    const docRels =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>' +
      (img
        ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/' +
          img.file +
          '"/>'
        : "") +
      "</Relationships>";
    return zip(
      [
        { name: "[Content_Types].xml", data: ct },
        { name: "_rels/.rels", data: rootRels },
        { name: "word/document.xml", data: document },
        { name: "word/styles.xml", data: styles },
        { name: "word/settings.xml", data: settings },
        { name: "word/_rels/document.xml.rels", data: docRels },
      ].concat(
        img ? [{ name: "word/media/" + img.file, data: img.bytes }] : [],
      ),
    );
  }
  function doc(m) {
    const pg = m.page,
      defFont = pg.font || "Georgia";
    const escD = (s) =>
      String(s == null ? "" : s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/[\u0080-\uFFFF]/g, (c) => "&#" + c.charCodeAt(0) + ";");
    const pxPt = (px) => Math.round((px || 0) * 0.75 * 10) / 10;
    const mmPt = (mm) => Math.round((mm || 0) * 2.8346 * 10) / 10;
    const img =
      m.photo && m.photo.src && /^data:image\//.test(m.photo.src)
        ? m.photo.src
        : "";
    const span = (r) => {
      if (r.br) return "<br>";
      const s = [];
      if (r.font) s.push("font-family:'" + escD(r.font) + "',serif");
      if (r.size) s.push("font-size:" + pxPt(r.size) + "pt");
      if (r.color) s.push("color:" + hex(r.color));
      if (r.bold) s.push("font-weight:bold");
      if (r.italic) s.push("font-style:italic");
      if (r.underline) s.push("text-decoration:underline");
      return '<span style="' + s.join(";") + '">' + escD(r.text) + "</span>";
    };
    const para = (p) => {
      const s = ["margin:0"];
      if (p.align && p.align !== "start")
        s.push(
          "text-align:" +
            ({ center: "center", right: "right", justify: "justify" }[
              p.align
            ] || "left"),
        );
      if (p.before) s.push("margin-top:" + pxPt(p.before) + "pt");
      if (p.after) s.push("margin-bottom:" + pxPt(p.after) + "pt");
      if (p.lineH)
        s.push(
          "line-height:" + pxPt(p.lineH) + "pt;mso-line-height-rule:exactly",
        );
      else if (p.line)
        s.push("line-height:" + Math.round(p.line * 1000) / 10 + "%");
      if (p.spacing) s.push("letter-spacing:" + pxPt(p.spacing) + "pt");
      const runs = (p.runs || []).map(span).join("");
      return '<p style="' + s.join(";") + '">' + (runs || "&nbsp;") + "</p>";
    };
    const flow = (list) =>
      (list || [])
        .map((sc) => {
          const b = (sc.blocks || []).slice();
          if (!b.length) return "";
          if (sc.after)
            b[b.length - 1] = Object.assign({}, b[b.length - 1], {
              after: sc.after,
            });
          return b.map(para).join("");
        })
        .join("");
    const table = (cells, widths) =>
      '<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;table-layout:fixed;mso-table-layout-alt:fixed;width:' +
      mmPt(widths.reduce((a, b) => a + b, 0)) +
      'pt"><tr>' +
      cells
        .map(
          (c, i) =>
            '<td style="width:' +
            mmPt(widths[i]) +
            'pt;padding:0;vertical-align:top">' +
            c +
            "</td>",
        )
        .join("") +
      "</tr></table>";
    const total = 210 - pg.ml - pg.mr,
      gap = pg.gap || 0;
    const headParas = [m.name, m.headline].filter(Boolean).map(para).join("");
    const photoCell =
      '<p style="margin:0;text-align:right"><img src="' +
      img +
      '" width="' +
      Math.round(m.photo.w * 3.7795) +
      '" height="' +
      Math.round(m.photo.h * 3.7795) +
      '" style="width:' +
      mmPt(m.photo.w) +
      "pt;height:" +
      mmPt(m.photo.h) +
      'pt"></p>';
    const headerGap = pg.headerGap == null ? 6 : +pg.headerGap,
      headerSplit = pg.headerSplit == null ? 73 : +pg.headerSplit;
    const headSpace = 2 * headerGap + HANDLE_MM,
      headUsable = total - headSpace;
    const head = img
      ? table(
          [headParas, "&nbsp;", photoCell],
          [
            (headUsable * headerSplit) / 100,
            headSpace,
            (headUsable * (100 - headerSplit)) / 100,
          ],
        )
      : headParas;
    const gapPara =
      '<p style="margin:0;font-size:1pt;line-height:' +
      mmPt(m.headerGap) +
      'pt;mso-line-height-rule:exactly">&nbsp;</p>';
    const colSpace = 2 * gap + HANDLE_MM,
      colUsable = total - colSpace;
    const body =
      "<div class=Section1>" +
      head +
      (m.headerGap ? gapPara : "") +
      table(
        [flow(m.sections.main), "&nbsp;", flow(m.sections.side)],
        [
          (colUsable * (pg.split || 70)) / 100,
          colSpace,
          (colUsable * (100 - (pg.split || 70))) / 100,
        ],
      ) +
      "</div>";
    const css =
      "@page Section1{size:595.3pt 841.9pt;margin:" +
      mmPt(pg.mt) +
      "pt " +
      mmPt(pg.mr) +
      "pt " +
      mmPt(pg.mb) +
      "pt " +
      mmPt(pg.ml) +
      "pt;mso-page-orientation:portrait}" +
      "div.Section1{page:Section1}body{margin:0;font-family:" +
      escD(defFont) +
      ";font-size:11pt}p{margin:0;font-family:" +
      escD(defFont) +
      "}td{padding:0;vertical-align:top}img{border:0}";
    return (
      '<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40"><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"><title>' +
      escD(m.title || "CV") +
      "</title>" +
      "<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom><w:DoNotOptimizeForBrowser/></w:WordDocument></xml><![endif]-->" +
      "<style>" +
      css +
      '</style></head><body lang="EN-US">' +
      body +
      "</body></html>"
    );
  }
  function odt(m) {
    const pg = m.page,
      defFont = pg.font || "Georgia";
    const img = m.photo && m.photo.src ? imgData(m.photo.src) : null;
    const P = new Map(),
      T = new Map(),
      fonts = new Set([defFont]);
    let np = 0,
      nt = 0;
    const ptS = (px) => Math.round((px || 0) * 0.75 * 100) / 100 + "pt";
    const cmS = (mm) => cmMm(mm) + "cm";
    const paraStyle = (p) => {
      const k = [
        p.align || "",
        p.before || 0,
        p.after || 0,
        p.lineH || 0,
        p.line || 0,
      ].join("|");
      if (!P.has(k)) P.set(k, "P" + ++np);
      return P.get(k);
    };
    const textStyle = (r, track) => {
      if (r.font) fonts.add(r.font);
      const k = [
        r.bold ? 1 : 0,
        r.italic ? 1 : 0,
        r.underline ? 1 : 0,
        hex(r.color),
        r.size || 0,
        r.font || defFont,
        track || 0,
      ].join("|");
      if (!T.has(k)) T.set(k, "T" + ++nt);
      return T.get(k);
    };
    const para = (p) => {
      const runs = (p.runs || [])
        .map((r) => {
          if (r.br) return "<text:line-break/>";
          const st = textStyle(r, p.spacing);
          return (
            '<text:span text:style-name="' +
            st +
            '">' +
            escX(r.text) +
            "</text:span>"
          );
        })
        .join("");
      return (
        '<text:p text:style-name="' + paraStyle(p) + '">' + runs + "</text:p>"
      );
    };
    const flow = (list) =>
      (list || [])
        .map((s) => {
          const b = (s.blocks || []).slice();
          if (!b.length) return "";
          if (s.after)
            b[b.length - 1] = Object.assign({}, b[b.length - 1], {
              after: s.after,
            });
          return b.map(para).join("");
        })
        .join("");
    const total = 210 - pg.ml - pg.mr;
    const hGap = pg.headerGap == null ? 6 : +pg.headerGap,
      hSplit = pg.headerSplit == null ? 73 : +pg.headerSplit;
    const hSpace = 2 * hGap + HANDLE_MM,
      hUsable = total - hSpace;
    const colGap = 2 * (pg.gap || 0) + HANDLE_MM,
      usable = total - colGap;
    const lw = (usable * (pg.split || 70)) / 100,
      rw = (usable * (100 - (pg.split || 70))) / 100;
    const headW = [
      (hUsable * hSplit) / 100,
      hSpace,
      (hUsable * (100 - hSplit)) / 100,
    ];
    const bodyW = [lw, colGap, rw];
    const headParas = [m.name, m.headline].filter(Boolean).map(para).join("");
    const photoP =
      '<text:p text:style-name="PhotoP"><draw:frame draw:style-name="PhotoG" draw:name="Photo" text:anchor-type="as-char" svg:width="' +
      cmS(m.photo ? m.photo.w : 28) +
      '" svg:height="' +
      cmS(m.photo ? m.photo.h : 35) +
      '"><draw:image xlink:href="Pictures/photo.jpg" xlink:type="simple" xlink:show="embed" xlink:actuate="onLoad"/></draw:frame></text:p>';
    const mkTable = (prefix, widths, cells) =>
      '<table:table table:name="' +
      prefix +
      '" table:style-name="' +
      prefix +
      '">' +
      widths
        .map(
          (w, i) =>
            '<table:table-column table:style-name="' + prefix + "C" + i + '"/>',
        )
        .join("") +
      "<table:table-row>" +
      cells
        .map(
          (c) =>
            '<table:table-cell table:style-name="' +
            prefix +
            'Cell" office:value-type="string">' +
            (c || '<text:p text:style-name="Tiny"/>') +
            "</table:table-cell>",
        )
        .join("") +
      "</table:table-row></table:table>";
    const tblStyles = (prefix, widths) =>
      '<style:style style:name="' +
      prefix +
      '" style:family="table"><style:table-properties style:width="' +
      cmS(widths.reduce((a, b) => a + b, 0)) +
      '" table:align="margins" fo:margin-left="0cm"/></style:style>' +
      widths
        .map(
          (w, i) =>
            '<style:style style:name="' +
            prefix +
            "C" +
            i +
            '" style:family="table-column"><style:table-column-properties style:column-width="' +
            cmS(w) +
            '"/></style:style>',
        )
        .join("") +
      '<style:style style:name="' +
      prefix +
      'Cell" style:family="table-cell"><style:table-cell-properties fo:padding="0cm" fo:border="none" style:vertical-align="top"/></style:style>';
    const head = img
      ? mkTable("TblH", headW, [headParas, "", photoP])
      : headParas;
    const headGap = m.headerGap ? '<text:p text:style-name="HeadGap"/>' : "";
    const table = mkTable("TblB", bodyW, [
      flow(m.sections.main),
      "",
      flow(m.sections.side),
    ]);
    let pStyles = "",
      tStyles = "";
    P.forEach((name, k) => {
      const [a, before, after, lineH, line] = k.split("|");
      pStyles +=
        '<style:style style:name="' +
        name +
        '" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties' +
        (a && a !== "start"
          ? ' fo:text-align="' +
            ({ center: "center", right: "right", justify: "justify" }[a] ||
              "left") +
            '"'
          : "") +
        ' fo:margin-top="' +
        cmPx(+before) +
        'cm" fo:margin-bottom="' +
        cmPx(+after) +
        'cm"' +
        (+lineH
          ? ' fo:line-height="' + ptS(+lineH) + '"'
          : +line
            ? ' fo:line-height="' + Math.round(+line * 100) + '%"'
            : "") +
        "/></style:style>";
    });
    T.forEach((name, k) => {
      const [b, i, u, color, size, font, track] = k.split("|");
      tStyles +=
        '<style:style style:name="' +
        name +
        '" style:family="text"><style:text-properties' +
        (b === "1" ? ' fo:font-weight="bold"' : "") +
        (i === "1" ? ' fo:font-style="italic"' : "") +
        (u === "1"
          ? ' style:text-underline-style="solid" style:text-underline-width="auto" style:text-underline-color="font-color"'
          : "") +
        (color ? ' fo:color="' + color + '"' : "") +
        (+size ? ' fo:font-size="' + pt(+size) + 'pt"' : "") +
        (+track ? ' fo:letter-spacing="' + ptS(+track) + '"' : "") +
        ' style:font-name="' +
        escX(font) +
        '"/></style:style>';
    });
    const fixed =
      '<style:style style:name="Tiny" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm" fo:line-height="1pt"/><style:text-properties fo:font-size="1pt"/></style:style>' +
      '<style:style style:name="HeadGap" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm" fo:line-height="' +
      cmS(m.headerGap || 0) +
      '"/><style:text-properties fo:font-size="1pt"/></style:style>' +
      '<style:style style:name="PhotoP" style:family="paragraph" style:parent-style-name="Standard"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm" fo:text-align="right" fo:line-height="100%"/></style:style>' +
      '<style:style style:name="PhotoG" style:family="graphic"><style:graphic-properties style:vertical-pos="top" style:vertical-rel="baseline" fo:padding="0cm" fo:border="none"/></style:style>' +
      tblStyles("TblH", headW) +
      tblStyles("TblB", bodyW);
    const faces = [...fonts]
      .map(
        (f) =>
          '<style:font-face style:name="' +
          escX(f) +
          '" svg:font-family="' +
          escX(f) +
          '"/>',
      )
      .join("");
    const content =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0" xmlns:table="urn:oasis:names:tc:opendocument:xmlns:table:1.0" xmlns:draw="urn:oasis:names:tc:opendocument:xmlns:drawing:1.0" xmlns:xlink="http://www.w3.org/1999/xlink" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0" office:version="1.3">' +
      "<office:font-face-decls>" +
      faces +
      "</office:font-face-decls>" +
      "<office:automatic-styles>" +
      pStyles +
      tStyles +
      fixed +
      "</office:automatic-styles>" +
      "<office:body><office:text>" +
      head +
      headGap +
      table +
      "</office:text></office:body></office:document-content>";
    const styles =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<office:document-styles xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0" xmlns:fo="urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0" office:version="1.3">' +
      '<office:font-face-decls><style:font-face style:name="' +
      escX(defFont) +
      '" svg:font-family="' +
      escX(defFont) +
      '" xmlns:svg="urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0"/></office:font-face-decls>' +
      '<office:styles><style:default-style style:family="paragraph"><style:paragraph-properties fo:margin-top="0cm" fo:margin-bottom="0cm" fo:line-height="100%"/><style:text-properties fo:font-size="11pt" fo:font-family="' +
      escX(defFont) +
      '" style:font-name="' +
      escX(defFont) +
      '"/></style:default-style>' +
      '<style:style style:name="Standard" style:family="paragraph" style:class="text"/></office:styles>' +
      '<office:automatic-styles><style:page-layout style:name="pm1"><style:page-layout-properties fo:page-width="21cm" fo:page-height="29.7cm" style:print-orientation="portrait" fo:margin-top="' +
      cmMm(pg.mt) +
      'cm" fo:margin-bottom="' +
      cmMm(pg.mb) +
      'cm" fo:margin-left="' +
      cmMm(pg.ml) +
      'cm" fo:margin-right="' +
      cmMm(pg.mr) +
      'cm"/></style:page-layout></office:automatic-styles>' +
      '<office:master-styles><style:master-page style:name="Standard" style:page-layout-name="pm1"/></office:master-styles></office:document-styles>';
    const manifest =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<manifest:manifest xmlns:manifest="urn:oasis:names:tc:opendocument:xmlns:manifest:1.0" manifest:version="1.3">' +
      '<manifest:file-entry manifest:full-path="/" manifest:version="1.3" manifest:media-type="application/vnd.oasis.opendocument.text"/>' +
      '<manifest:file-entry manifest:full-path="content.xml" manifest:media-type="text/xml"/>' +
      '<manifest:file-entry manifest:full-path="styles.xml" manifest:media-type="text/xml"/>' +
      '<manifest:file-entry manifest:full-path="meta.xml" manifest:media-type="text/xml"/>' +
      (img
        ? '<manifest:file-entry manifest:full-path="Pictures/' +
          img.file +
          '" manifest:media-type="' +
          img.mime +
          '"/>'
        : "") +
      "</manifest:manifest>";
    const meta =
      '<?xml version="1.0" encoding="UTF-8"?>' +
      '<office:document-meta xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:meta="urn:oasis:names:tc:opendocument:xmlns:meta:1.0" office:version="1.3">' +
      "<office:meta><dc:title>" +
      escX(m.title || "CV") +
      "</dc:title><meta:generator>CV Editor</meta:generator></office:meta></office:document-meta>";
    return zip(
      [
        { name: "mimetype", data: "application/vnd.oasis.opendocument.text" },
        { name: "content.xml", data: content },
        { name: "styles.xml", data: styles },
        { name: "meta.xml", data: meta },
        { name: "META-INF/manifest.xml", data: manifest },
      ].concat(img ? [{ name: "Pictures/" + img.file, data: img.bytes }] : []),
    );
  }

  function rtf(m) {
    const pg = m.page,
      defFont = pg.font || "Georgia";
    const img = m.photo && m.photo.src ? imgData(m.photo.src) : null;
    const colors = [],
      fonts = [defFont];
    const fidx = (f) => {
      if (!f) return 0;
      const i = fonts.indexOf(f);
      return i < 0 ? fonts.push(f) - 1 : i;
    };
    const cidx = (c) => {
      const h = hex(c);
      const i = colors.indexOf(h);
      return i < 0 ? colors.push(h) - 1 + 1 : i + 1;
    };
    const esc = (s) =>
      String(s == null ? "" : s)
        .replace(/\\/g, "\\\\")
        .replace(/\{/g, "\\{")
        .replace(/\}/g, "\\}")
        .replace(/[^\x00-\x7F]/g, (ch) => {
          const code = ch.charCodeAt(0);
          return "\\u" + (code > 32767 ? code - 65536 : code) + "?";
        });
    const runStr = (r, track) => {
      if (r.br) return "\\line ";
      const c = ["\\plain"];
      if (r.bold) c.push("\\b");
      if (r.italic) c.push("\\i");
      if (r.underline) c.push("\\ul");
      c.push("\\f" + fidx(r.font));
      if (r.size) c.push("\\fs" + Math.round(pt(r.size) * 2));
      if (track) c.push("\\expndtw" + Math.round(track * 15));
      c.push("\\cf" + cidx(r.color));
      return "{" + c.join("") + " " + esc(r.text) + "}";
    };
    const paraStr = (p, inCell) => {
      const j = { center: "qc", right: "qr", justify: "qj" }[p.align] || "ql";
      let h =
        "\\pard" +
        (inCell ? "\\intbl" : "") +
        "\\plain\\" +
        j +
        "\\sb" +
        Math.round(pt(p.before) * 20) +
        "\\sa" +
        Math.round(pt(p.after) * 20);
      if (p.lineH) h += "\\sl" + Math.round(p.lineH * 15) + "\\slmult0";
      else if (p.line) h += "\\sl" + Math.round(p.line * 240) + "\\slmult1";
      const runs = (p.runs || []).map((r) => runStr(r, p.spacing)).join("");
      return h + " " + runs + "\\par\n";
    };
    const flow = (list) =>
      (list || [])
        .map((s) => {
          const b = (s.blocks || []).slice();
          if (!b.length) return "";
          if (s.after)
            b[b.length - 1] = Object.assign({}, b[b.length - 1], {
              after: s.after,
            });
          return b.map((p) => paraStr(p, true)).join("");
        })
        .join("");
    const totalMm = 210 - pg.ml - pg.mr;
    const hGap = pg.headerGap == null ? 6 : +pg.headerGap,
      hSplit = pg.headerSplit == null ? 73 : +pg.headerSplit;
    const hSpace = TW(2 * hGap + HANDLE_MM),
      hUsable = totalMm - 2 * hGap - HANDLE_MM;
    const idW = TW((hUsable * hSplit) / 100),
      photoW = TW((hUsable * (100 - hSplit)) / 100);
    const colGap = TW(2 * (pg.gap || 0) + HANDLE_MM),
      usable = totalMm - 2 * (pg.gap || 0) - HANDLE_MM;
    const lw = TW((usable * (pg.split || 70)) / 100),
      rw = TW((usable * (100 - (pg.split || 70))) / 100);
    const spacer = "\\pard\\intbl\\plain\\fs2\\sb0\\sa0 \\cell\n";
    const cellBody = (txt) =>
      txt ? txt.replace(/\\par\n$/, "\\cell\n") : spacer;
    const rowProps = (widths) => {
      let x = 0,
        out =
          "\\trowd\\trpaddl0\\trpaddfl3\\trpaddt0\\trpaddft3\\trpaddr0\\trpaddfr3\\trpaddb0\\trpaddfb3" +
          "\\trbrdrt\\brdrnil\\trbrdrl\\brdrnil\\trbrdrb\\brdrnil\\trbrdrr\\brdrnil\\trbrdrh\\brdrnil\\trbrdrv\\brdrnil";
      widths.forEach((w) => {
        x += w;
        out +=
          "\\clpadl0\\clpadfl3\\clpadt0\\clpadft3\\clpadb0\\clpadfb3\\clpadr0\\clpadfr3\\clvertalt\\cellx" +
          x;
      });
      return out + "\n";
    };
    const jpegSize = (b) => {
      let i = 2;
      while (i + 8 < b.length) {
        if (b[i] !== 0xff) {
          i++;
          continue;
        }
        const mk = b[i + 1];
        if (
          mk >= 0xc0 &&
          mk <= 0xcf &&
          mk !== 0xc4 &&
          mk !== 0xc8 &&
          mk !== 0xcc
        )
          return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]];
        if (mk === 0xd8 || mk === 0xd9) {
          i += 2;
          continue;
        }
        i += 2 + ((b[i + 2] << 8) | b[i + 3]);
      }
      return [0, 0];
    };
    const hexBytes = (u8) => {
      let s = "";
      for (let i = 0; i < u8.length; i++)
        s += (u8[i] < 16 ? "0" : "") + u8[i].toString(16);
      return s;
    };
    const headParas = [m.name, m.headline]
      .filter(Boolean)
      .map((p) => paraStr(p, true))
      .join("");
    let head = headParas;
    if (img) {
      const sz = jpegSize(img.bytes);
      const pic =
        "{\\pict\\jpegblip" +
        (sz[0] ? "\\picw" + sz[0] + "\\pich" + sz[1] : "") +
        "\\picwgoal" +
        TW(m.photo.w) +
        "\\pichgoal" +
        TW(m.photo.h) +
        "\n" +
        hexBytes(img.bytes) +
        "}";
      head =
        rowProps([idW, hSpace, photoW]) +
        cellBody(headParas) +
        spacer +
        "\\pard\\intbl\\plain\\qr\\sb0\\sa0 " +
        pic +
        "\\par\n\\cell\n\\row\n";
    }
    const headGap = m.headerGap
      ? "\\pard\\plain\\sb0\\sa0\\fs2\\sl" +
        TW(m.headerGap) +
        "\\slmult0 \\par\n"
      : "";
    const table =
      rowProps([lw, colGap, rw]) +
      cellBody(flow(m.sections.main)) +
      spacer +
      cellBody(flow(m.sections.side)) +
      "\\row\n";
    const fontsXml =
      "{\\fonttbl" +
      fonts.map((f, i) => "{\\f" + i + " " + esc(f) + ";}").join("") +
      "}";
    const colorsXml =
      "{\\colortbl;" +
      colors
        .map(
          (h) =>
            "\\red" +
            parseInt(h.slice(1, 3), 16) +
            "\\green" +
            parseInt(h.slice(3, 5), 16) +
            "\\blue" +
            parseInt(h.slice(5, 7), 16) +
            ";",
        )
        .join("") +
      "}";
    const doc =
      "{\\rtf1\\ansi\\ansicpg1252\\deff0" +
      fontsXml +
      colorsXml +
      "\\paperw11906\\paperh16838\\margl" +
      TW(pg.ml) +
      "\\margr" +
      TW(pg.mr) +
      "\\margt" +
      TW(pg.mt) +
      "\\margb" +
      TW(pg.mb) +
      "\\widowctrl\\viewkind4\\uc1 " +
      head +
      headGap +
      table +
      "}";
    return doc;
  }

  function md(m) {
    const inline = (runs, plain) =>
      (runs || [])
        .map((r) => {
          if (r.br) return "  \n";
          let t = r.text.replace(/\s+/g, " ");
          if (!t.trim()) return t;
          const lead = /^\s/.test(t) ? " " : "",
            tail = /\s$/.test(t) ? " " : "";
          t = t.trim();
          if (plain) {
          } else if (r.bold && r.italic) t = "***" + t + "***";
          else if (r.bold) t = "**" + t + "**";
          else if (r.italic) t = "*" + t + "*";
          return lead + t + tail;
        })
        .join("")
        .replace(/ {2,}/g, " ")
        .trim();
    const out = [];
    if (m.name) out.push("# " + inline(m.name.runs, true), "");
    if (m.headline) out.push("*" + inline(m.headline.runs, true) + "*", "");
    const block = (list) => {
      (list || []).forEach((s) => {
        (s.blocks || []).forEach((p) => {
          const text = inline(p.runs, p.heading);
          if (!text) return;
          out.push(p.heading ? "## " + text : text, "");
        });
      });
    };
    block(m.sections.main);
    block(m.sections.side);
    return (
      out
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim() + "\n"
    );
  }

  function epub(opts) {
    const now = new Date().toISOString().replace(/\.\d+Z$/, "Z");
    const uid =
      "urn:uuid:" +
      "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });
    const title = escX(opts.title || "CV");
    let body = opts.body || "";
    let photo = null;
    if (opts.photo && /^data:image\//.test(opts.photo)) {
      const mime = (/^data:([^;]+)/.exec(opts.photo) || [])[1] || "image/jpeg";
      const ext = /png/.test(mime) ? "png" : "jpg";
      const b64 = opts.photo.split(",")[1] || "";
      const bin = atob(b64),
        u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      photo = {
        name: "OEBPS/photo." + ext,
        data: u8,
        mime,
        id: "photo",
        href: "photo." + ext,
      };
      body = body.replace(
        /(<img\b[^>]*?src=")data:[^"]*(")/g,
        "$1" + photo.href + "$2",
      );
    }
    const page =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en"><head><meta charset="utf-8"/>' +
      "<title>" +
      title +
      '</title><meta name="viewport" content="width=' +
      (opts.w || 794) +
      ",height=" +
      (opts.h || 1123) +
      '"/>' +
      '<link rel="stylesheet" type="text/css" href="style.css"/></head><body>' +
      body +
      "</body></html>";
    const nav =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en"><head><meta charset="utf-8"/><title>' +
      title +
      "</title></head><body>" +
      '<nav epub:type="toc" id="toc"><h1>' +
      title +
      '</h1><ol><li><a href="cv.xhtml">CV</a></li></ol></nav></body></html>';
    const manifestPhoto = photo
      ? '<item id="' +
        photo.id +
        '" href="' +
        photo.href +
        '" media-type="' +
        photo.mime +
        '"/>'
      : "";
    const opf =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">' +
      '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="bookid">' +
      uid +
      "</dc:identifier><dc:title>" +
      title +
      "</dc:title><dc:language>en</dc:language>" +
      '<meta property="dcterms:modified">' +
      now +
      '</meta><meta property="rendition:layout">pre-paginated</meta><meta property="rendition:orientation">portrait</meta><meta property="rendition:spread">none</meta></metadata>' +
      '<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="page" href="cv.xhtml" media-type="application/xhtml+xml"/><item id="css" href="style.css" media-type="text/css"/>' +
      manifestPhoto +
      "</manifest>" +
      '<spine><itemref idref="page"/></spine></package>';
    const container =
      '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';
    const css =
      "html,body{margin:0;padding:0;background:#fff}h1,h2,h3,p,address,article{margin:0}a{color:inherit}img{max-width:100%}";
    const files = [
      { name: "mimetype", data: "application/epub+zip" },
      { name: "META-INF/container.xml", data: container },
      { name: "OEBPS/content.opf", data: opf },
      { name: "OEBPS/nav.xhtml", data: nav },
      { name: "OEBPS/cv.xhtml", data: page },
      { name: "OEBPS/style.css", data: css },
    ];
    if (photo) files.push({ name: photo.name, data: photo.data });
    return zip(files);
  }

  global.CvFormats = { doc, docx, odt, rtf, md, epub, zip };
})(typeof window !== "undefined" ? window : this);
