/* LifeQuest V114 · Automatic Evidence Export: CSV, JSON, XLSX (Office Open XML), DOCX (WordprocessingML), PDF.
 * Real file formats are generated in the browser (no renamed extensions). Every export carries its data source,
 * version, date range and verification status. */
(function () {
  'use strict';
  const L = window.LQE;
  const enc = new TextEncoder();
  // ---------- ZIP (stored) ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const parts = [], central = []; let offset = 0; const d = new Date();
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    for (const f of files) {
      const name = enc.encode(f.name), data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, crc = crc32(data);
      const lh = new DataView(new ArrayBuffer(30)); lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, time, true); lh.setUint16(12, date, true); lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, data);
      const ch = new DataView(new ArrayBuffer(46)); ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, time, true); ch.setUint16(14, date, true); ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name); offset += 30 + name.length + data.length;
    }
    const csize = central.reduce((a, x) => a + x.length, 0);
    const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }
  const xml = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  // ---------- XLSX ----------
  const colName = (i) => { let s = ''; i++; while (i) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  function xlsx(sheets) {
    const sx = sheets.map((sh, si) => {
      const rows = sh.rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => { const ref = colName(ci) + (ri + 1); const st = ri === 0 ? ' s="1"' : ''; return typeof v === 'number' && Number.isFinite(v) ? `<c r="${ref}"${st}><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xml(v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : v).slice(0, 32000)}</t></is></c>`; }).join('')}</row>`).join('');
      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>${rows}</sheetData></worksheet>`;
    });
    const names = sheets.map((s, i) => xml(String(s.name).replace(/[\[\]:*?\/\\]/g, ' ').slice(0, 31) || 'Sheet' + (i + 1)));
    const files = [
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
      { name: 'xl/workbook.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
      { name: 'xl/_rels/workbook.xml.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
      { name: 'xl/styles.xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>` },
      ...sx.map((d, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: d })),
    ];
    return new Blob([zip(files)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  // ---------- DOCX ----------
  function docx(blocks) {
    const run = (t, o = {}) => `<w:r><w:rPr>${o.b ? '<w:b/>' : ''}${o.i ? '<w:i/>' : ''}${o.sz ? `<w:sz w:val="${o.sz}"/>` : ''}${o.color ? `<w:color w:val="${o.color}"/>` : ''}</w:rPr><w:t xml:space="preserve">${xml(t)}</w:t></w:r>`;
    const para = (t, o = {}) => `<w:p>${o.spacing ? `<w:pPr><w:spacing w:after="${o.spacing}"/></w:pPr>` : ''}${run(t, o)}</w:p>`;
    const body = blocks.map((b) => {
      if (b.h1) return para(b.h1, { b: true, sz: 36, color: '1F3864', spacing: 200 });
      if (b.h2) return para(b.h2, { b: true, sz: 28, color: '2E74B5', spacing: 120 });
      if (b.p) return para(b.p, { spacing: 100 });
      if (b.note) return para(b.note, { i: true, sz: 18, color: '666666', spacing: 100 });
      if (b.kv) return b.kv.map(([k, v]) => `<w:p>${run(k + ': ', { b: true })}${run(String(v))}</w:p>`).join('');
      if (b.table) { const rows = b.table.slice(0, 301); const cell = (v, head) => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr><w:p>${run(v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v).slice(0, 400), { b: head, sz: 16 })}</w:p></w:tc>`; return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((s) => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="999999"/>`).join('')}</w:tblBorders></w:tblPr>${rows.map((r, i) => `<w:tr>${r.map((v) => cell(v, i === 0)).join('')}</w:tr>`).join('')}</w:tbl>${b.table.length > 301 ? para(`(Đã rút gọn: hiển thị 300/${b.table.length - 1} dòng. Xem đầy đủ trong tệp XLSX/CSV/JSON.)`, { i: true, sz: 16 }) : ''}<w:p/>`; }
      return '';
    }).join('');
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
    const files = [
      { name: '[Content_Types].xml', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>` },
      { name: '_rels/.rels', data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>` },
      { name: 'word/document.xml', data: doc },
    ];
    return new Blob([zip(files)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }
  // ---------- PDF (pages rendered to canvas with the system font, so Vietnamese renders correctly) ----------
  function renderPages(blocks) {
    const W = 1240, H = 1754, M = 90, pages = []; let cv, g, y;
    const newPage = () => { cv = document.createElement('canvas'); cv.width = W; cv.height = H; g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#111'; y = M; pages.push(cv); g.font = '20px sans-serif'; g.fillStyle = '#888'; g.fillText(`LifeQuest ${L.VERSION} · ${new Date().toLocaleDateString('vi-VN')} · trang ${pages.length}`, M, H - 40); g.fillStyle = '#111'; };
    const wrap = (text, font, maxW) => { g.font = font; const out = []; for (const para of String(text).split('\n')) { let line = ''; for (const w of para.split(/\s+/)) { const t = line ? line + ' ' + w : w; if (g.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t; } out.push(line); } return out; };
    const text = (t, font, lh, color = '#111') => { for (const ln of wrap(t, font, W - 2 * M)) { if (y + lh > H - 80) newPage(); g.font = font; g.fillStyle = color; g.fillText(ln, M, y + lh * 0.8); y += lh; } };
    newPage();
    for (const b of blocks) {
      if (b.h1) { text(b.h1, 'bold 40px sans-serif', 52, '#1f3864'); y += 10; }
      else if (b.h2) { y += 12; text(b.h2, 'bold 30px sans-serif', 40, '#2e74b5'); }
      else if (b.p) text(b.p, '22px sans-serif', 32);
      else if (b.note) text(b.note, 'italic 19px sans-serif', 28, '#555');
      else if (b.kv) for (const [k, v] of b.kv) text(`${k}: ${v}`, '22px sans-serif', 32);
      else if (b.table) {
        const rows = b.table.slice(0, 61); const cols = Math.min(rows[0]?.length || 0, 8); if (!cols) continue; const cw = (W - 2 * M) / cols;
        for (let ri = 0; ri < rows.length; ri++) {
          const cells = rows[ri].slice(0, cols).map((v) => wrap(v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v).slice(0, 160), (ri ? '' : 'bold ') + '17px sans-serif', cw - 10).slice(0, 4));
          const rh = Math.max(...cells.map((c) => c.length)) * 22 + 10; if (y + rh > H - 80) newPage();
          if (!ri) { g.fillStyle = '#e8eef7'; g.fillRect(M, y, W - 2 * M, rh); }
          g.strokeStyle = '#999'; g.lineWidth = 1; g.strokeRect(M, y, W - 2 * M, rh);
          cells.forEach((c, ci) => { g.font = (ri ? '' : 'bold ') + '17px sans-serif'; g.fillStyle = '#111'; c.forEach((ln, li) => g.fillText(ln, M + ci * cw + 5, y + 20 + li * 22)); if (ci) { g.beginPath(); g.moveTo(M + ci * cw, y); g.lineTo(M + ci * cw, y + rh); g.stroke(); } });
          y += rh;
        }
        if (b.table.length > 61) text(`(Rút gọn: 60/${b.table.length - 1} dòng; bản đầy đủ trong XLSX/CSV/JSON.)`, 'italic 18px sans-serif', 26, '#555');
        y += 16;
      } else if (b.canvas) { const sc = Math.min(1, (W - 2 * M) / b.canvas.width); const hh = b.canvas.height * sc; if (y + hh > H - 80) newPage(); g.drawImage(b.canvas, M, y, b.canvas.width * sc, hh); y += hh + 16; }
    }
    return pages;
  }
  function pdf(blocks) {
    const pages = renderPages(blocks); const chunks = []; const offsets = []; let pos = 0;
    const push = (x) => { const b = typeof x === 'string' ? enc.encode(x) : x; chunks.push(b); pos += b.length; };
    const obj = (n, body) => { offsets[n] = pos; push(`${n} 0 obj\n`); for (const part of [].concat(body)) push(part); push('\nendobj\n'); };
    push('%PDF-1.4\n%âãÏÓ\n');
    const n = pages.length; const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
    pages.forEach((cv, i) => {
      const p = 3 + i * 3; const jpg = atob(cv.toDataURL('image/jpeg', 0.9).split(',')[1]); const img = new Uint8Array(jpg.length); for (let k = 0; k < jpg.length; k++) img[k] = jpg.charCodeAt(k);
      const content = `q 595.28 0 0 841.89 0 0 cm /Im${i} Do Q`;
      obj(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im${i} ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`);
      obj(p + 1, [`<< /Length ${content.length} >>\nstream\n`, content, '\nendstream']);
      obj(p + 2, [`<< /Type /XObject /Subtype /Image /Width ${cv.width} /Height ${cv.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`, img, '\nendstream']);
    });
    const total = 3 + n * 3; const xref = pos;
    push(`xref\n0 ${total}\n0000000000 65535 f \n` + Array.from({ length: total - 1 }, (_, i) => String(offsets[i + 1]).padStart(10, '0') + ' 00000 n \n').join(''));
    push(`trailer\n<< /Size ${total} /Root 1 0 R /Info << /Producer (LifeQuest V114) >> >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(chunks, { type: 'application/pdf' });
  }
  const csvCell = (v) => { const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = (rows) => '﻿' + rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  function download(name, data, mime) { const blob = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
  const toRows = (objs, cols) => { cols = cols || [...new Set(objs.flatMap((o) => Object.keys(o)))]; return [cols, ...objs.map((o) => cols.map((c) => o[c]))]; };
  // ---------- datasets ----------
  async function datasets() {
    const all = await L.Dashboard.load({}); const k = L.Dashboard.kpis(all);
    const turns = all.events.filter((e) => e.type === 'turn');
    const turnCols = ['id', 'anonStudentId', 'sessionId', 'studyId', 'group', 'gameVersion', 'arm', 'aiProvider', 'aiModel', 'timestamp', 'mapId', 'mapKey', 'npcId', 'taskId', 'questStage', 'difficultyLevel', 'inputMode', 'originalSentence', 'confirmedTranscript', 'aiResponse', 'grammarCorrection', 'grammarStatus', 'errorTypes', 'intentPreserved', 'correctionSource', 'hintCount', 'retryCount', 'taskResult', 'contextReviewStatus', 'safetyReviewStatus', 'responseLatencyMs', 'errorCode', 'verdict', 'asrFlagged', 'userFeedback'];
    const withReview = turns.map((t) => { const r = all.reviews.get(t.id); return { ...t, contextReviewStatus: r ? (r.contextOk === true ? 'correct' : r.contextOk === false ? 'incorrect' : 'unreviewed') : 'unreviewed', reviewerCode: r?.code || '' }; });
    const reports = await L.Store.all('reports').catch(() => []);
    const rep = L.data('regression_report');
    const meta = [['Trường', 'Giá trị'], ['Ứng dụng', 'LifeQuest V114 – Adaptive Education & AI Research Engine'], ['Phiên bản', L.VERSION], ['Mô hình AI', L.MODEL + ' (Anthropic)'], ['Thời điểm xuất', new Date().toISOString()], ['Nguồn dữ liệu', 'Phiên thử nghiệm học sinh thật trên máy này + tệp đã nhập (IndexedDB). Không có dữ liệu giả lập trong các bảng phiên.'], ['Khoảng thời gian', turns.length ? `${new Date(Math.min(...turns.map((t) => t.t))).toISOString()} → ${new Date(Math.max(...turns.map((t) => t.t))).toISOString()}` : '—'], ['Trạng thái xác minh', `Lượt đã có nhãn người đánh giá: ${[...all.reviews.values()].length}/${turns.length}. Chỉ số đúng/sai chỉ tính trên lượt đã đánh giá.`], ['Đồng ý', 'Chỉ ghi khi có xác nhận đồng ý của học sinh, phụ huynh và nhà trường; văn bản chỉ lưu khi có đồng ý lưu văn bản và đã ẩn thông tin cá nhân.'], ['Kiểm thử hồi quy', rep ? `${rep.generatedAt} · ${rep.mode} · dữ liệu giả lập (không phải học sinh)` : 'Chưa có báo cáo']];
    const scen = L.Scenarios.all().map((s) => ({ id: s.id, map: s.map, category: s.category, level: s.level, title: s.title, npc: s.npcHint || s.npcRole, objectives: s.objectives.length, grammar: (s.grammarFocus || []).join(' ') }));
    const fb = all.surveys.map((s) => ({ id: s.id, time: new Date(s.t).toISOString(), anonStudentId: s.anonStudentId, sessionId: s.sessionId, arm: s.arm, ...Object.fromEntries((L.data('survey')?.likert || []).map((q) => [q.id, s.likert?.[q.id] ?? ''])), O1: s.open?.O1 || '', O2: s.open?.O2 || '', O3: s.open?.O3 || '', skipped: (s.skipped || []).join(' ') }));
    const ends = all.events.filter((e) => e.type === 'scenario_end'); const comp = {};
    for (const e of ends) { const c = (comp[e.taskId] ||= { taskId: e.taskId, started: 0, completed_independent: 0, completed_assisted: 0, not_completed: 0 }); c[e.taskResult] = (c[e.taskResult] || 0) + 1; }
    for (const e of all.events.filter((x) => x.type === 'scenario_start')) (comp[e.taskId] ||= { taskId: e.taskId, started: 0, completed_independent: 0, completed_assisted: 0, not_completed: 0 }).started++;
    return {
      meta: { name: 'Thông tin', rows: meta },
      session_logs: { name: 'Nhật ký thử nghiệm', rows: toRows(withReview, [...turnCols, 'reviewerCode']) },
      scenarios: { name: 'Danh sách tình huống', rows: toRows(scen) },
      ai_errors: { name: 'Bảng lỗi AI', rows: toRows(reports.map((r) => ({ id: r.id, time: new Date(r.t).toISOString(), type: r.type, code: r.code || r.classification, reason: r.reason || (r.categories || []).join(' '), severity: r.severity || '', status: r.status, sessionId: r.sessionId, version: r.version, model: r.model || '', reviewerNote: r.reviewerNote || '', retest: r.retest || '' }))) },
      corrections: { name: 'Câu gốc và câu sửa', rows: toRows(withReview.filter((t) => t.grammarCorrection || t.grammarStatus === 'incorrect').map((t) => ({ id: t.id, arm: t.arm, original: t.confirmedTranscript || '[không lưu]', corrected: t.grammarCorrection, errorTypes: t.errorTypes, intentPreserved: t.intentPreserved, source: t.correctionSource, review: t.contextReviewStatus }))) },
      before_after: { name: 'So sánh trước sau', rows: [['Chỉ số', 'V113', 'V114', 'Ghi chú'], ...(() => { const by = (arm) => L.Dashboard.kpis({ events: all.events.filter((e) => (e.arm || 'V114') === arm), surveys: all.surveys.filter((s) => (s.arm || 'V114') === arm), reviews: all.reviews, reports: [] }); const a = by('V113'), b = by('V114'); const f = (r) => (r.den ? `${(100 * r.num / r.den).toFixed(1)}% (${r.num}/${r.den})` : '—'); return [['Lượt hội thoại', a.turns, b.turns, 'Dữ liệu thật'], ['Hoàn thành', f({ num: a.completion.ind + a.completion.asst, den: a.completion.started }), f({ num: b.completion.ind + b.completion.asst, den: b.completion.started }), ''], ['Đúng ngữ cảnh', f(a.context), f(b.context), 'Chỉ lượt đã đánh giá'], ['Sửa đúng', f(a.grammar), f(b.grammar), ''], ['Giữ nghĩa', f(a.meaning), f(b.meaning), ''], ['Sửa oan', f(a.falseCorr), f(b.falseCorr), ''], ['Lỗi API', f(a.apiErrors), f(b.apiErrors), ''], ['Trung vị phản hồi (ms)', a.latency.p50 ?? '—', b.latency.p50 ?? '—', ''], ['Hài lòng', a.satisfaction.mean?.toFixed(2) ?? '—', b.satisfaction.mean?.toFixed(2) ?? '—', '']]; })(), ...(rep?.comparison ? [['— Kiểm thử giả lập —', '', '', rep.comparison.source], ...rep.comparison.rows.map((r) => [r.metric, r.v113, r.v114, `n=${r.n} (giả lập)`])] : [])] },
      feedback: { name: 'Phản hồi học sinh', rows: toRows(fb) },
      completion: { name: 'Thống kê hoàn thành', rows: toRows(Object.values(comp)) },
      regression: { name: 'Kiểm thử hồi quy', rows: toRows((rep?.results || []).map((r) => ({ testId: r.id, category: r.category, status: r.status, errorCode: r.errorCode || '', expected: r.expected, actual: r.actual, model: r.model || 'mock', latencyMs: r.latencyMs ?? '', note: r.note || '' }))) },
      summary: { name: 'Tổng hợp', rows: [['Chỉ số', 'Giá trị', 'Công thức'], ['Học sinh tham gia', k.participants, 'Số mã HS khác nhau'], ['Phiên', k.sessions, ''], ['Tình huống đã bắt đầu', k.scenarios, ''], ['Lượt hội thoại', k.turns, ''], ['Lượt dùng micro', k.micTurns, ''], ['Hoàn thành độc lập', `${k.completion.ind}/${k.completion.started}`, 'độc lập / đã bắt đầu'], ['Hoàn thành có hỗ trợ', `${k.completion.asst}/${k.completion.started}`, ''], ['Đúng ngữ cảnh', `${k.context.num}/${k.context.den}`, 'đúng / đã đánh giá'], ['Sửa đúng', `${k.grammar.num}/${k.grammar.den}`, ''], ['Giữ nghĩa', `${k.meaning.num}/${k.meaning.den}`, ''], ['Sửa oan', `${k.falseCorr.num}/${k.falseCorr.den}`, ''], ['Sự cố an toàn', k.safety, ''], ['Trung vị/P95/P99 (ms)', `${k.latency.p50 ?? '—'}/${k.latency.p95 ?? '—'}/${k.latency.p99 ?? '—'}`, `n=${k.latency.n}`], ['Hài lòng TB', k.satisfaction.mean?.toFixed(2) ?? '—', `n=${k.satisfaction.n}`], ['Tiến bộ trước–sau', k.progress.mean?.toFixed(2) ?? '—', `${k.progress.pairs} cặp`]] },
    };
  }
  const LABELS = { session_logs: 'Nhật ký thử nghiệm', scenarios: 'Danh sách tình huống', ai_errors: 'Bảng lỗi AI', corrections: 'Câu gốc và câu sửa', before_after: 'So sánh trước – sau', feedback: 'Phản hồi học sinh', completion: 'Thống kê hoàn thành', regression: 'Kết quả kiểm thử hồi quy', summary: 'Báo cáo tổng hợp' };
  async function exportAs(fmt, keys) {
    const ds = await datasets(); const pick = ['meta', ...keys]; const stamp = new Date().toISOString().slice(0, 10); const base = `LifeQuest_V114_minh_chung_${stamp}`;
    if (fmt === 'json') return download(base + '.json', JSON.stringify(Object.fromEntries(pick.map((k) => [k, ds[k]])), null, 2), 'application/json');
    if (fmt === 'csv') { if (keys.length === 1) return download(`${base}_${keys[0]}.csv`, csv(ds[keys[0]].rows), 'text/csv'); return download(base + '_csv.zip', zip(pick.map((k) => ({ name: `${k}.csv`, data: csv(ds[k].rows) }))), 'application/zip'); }
    if (fmt === 'xlsx') return download(base + '.xlsx', xlsx(pick.map((k) => ds[k])));
    const blocks = [{ h1: 'Báo cáo minh chứng LifeQuest V114' }, { kv: ds.meta.rows.slice(1) }, { note: 'Số liệu dưới đây lấy trực tiếp từ nhật ký đã ghi. Không có số liệu giả lập trong phần dữ liệu học sinh. Kiểm thử hồi quy (nếu có) là dữ liệu kiểm thử, được ghi rõ.' }];
    if (keys.includes('summary')) { blocks.push({ h2: 'Tổng hợp' }, { table: ds.summary.rows }); const cv = document.createElement('canvas'); cv.width = 900; cv.height = 300; const c = ds.completion.rows.slice(1); L.Charts.bars(cv, [{ label: 'Độc lập', value: c.reduce((a, r) => a + (r[2] || 0), 0) }, { label: 'Có hỗ trợ', value: c.reduce((a, r) => a + (r[3] || 0), 0) }, { label: 'Chưa xong', value: c.reduce((a, r) => a + (r[4] || 0), 0) }], { empty: 'Chưa có dữ liệu hoàn thành.' }); blocks.push({ canvas: cv }); }
    for (const k of keys.filter((x) => x !== 'summary')) blocks.push({ h2: LABELS[k] }, ds[k].rows.length > 1 ? { table: ds[k].rows } : { note: 'Chưa có dữ liệu.' });
    if (fmt === 'docx') return download(base + '.docx', docx(blocks.filter((b) => !b.canvas)));
    if (fmt === 'pdf') return download(base + '.pdf', pdf(blocks));
  }
  async function studentPackage() {
    const sess = (await L.Store.all('sessions').catch(() => [])); const ev = await L.Store.all('events').catch(() => []); const sv = await L.Store.all('surveys').catch(() => []);
    const pkg = { app: 'LifeQuest', kind: 'student_package', version: L.VERSION, anonId: L.anonId(), exportedAt: new Date().toISOString(), profile: L.Profile.get(), scenarios: L.Scenarios.history(), mistakes: L.Mistakes.all().map((m) => ({ type: m.type, sub: m.sub, rule: m.rule, count: m.count, status: m.status, last: m.last })), vocab: L.Vocab.stats(), sessions: sess, events: ev, surveys: sv, note: 'Gói dữ liệu ẩn danh. Không chứa họ tên, âm thanh hay câu chữ của sổ tay lỗi.' };
    download(`LifeQuest_goi_du_lieu_${L.anonId()}.json`, JSON.stringify(pkg), 'application/json');
  }
  L.Export = { zip, xlsx, docx, pdf, csv, download, datasets, exportAs, studentPackage, crc32, renderPages };
  L.page({ id: 'export', group: 'research', icon: '📦', title: 'Xuất minh chứng', locked: true, render(root) {
    const h = L.h; const sel = {};
    root.append(h('p', { class: 'lqe-lead' }, 'Xuất dữ liệu bằng định dạng thật: CSV, JSON, Excel XLSX, Word DOCX, PDF. Mỗi tệp ghi rõ nguồn dữ liệu, phiên bản, thời gian và trạng thái xác minh.'));
    root.append(h('div', { class: 'lqe-grid' }, Object.entries(LABELS).map(([k, v]) => { const c = h('input', { type: 'checkbox', checked: ['session_logs', 'summary', 'ai_errors'].includes(k) }); sel[k] = c; return h('label', { class: 'lqe-check' }, c, ' ', v); })));
    const go = (fmt) => async () => { const keys = Object.keys(sel).filter((k) => sel[k].checked); if (!keys.length) return L.toast('Chọn ít nhất một nhóm dữ liệu.', 'warn'); try { await exportAs(fmt, keys); L.toast('✓ Đã tạo tệp ' + fmt.toUpperCase(), 'ok'); } catch (e) { console.error(e); L.toast('Không xuất được: ' + e.message, 'error'); } };
    root.append(h('div', { class: 'lqe-actions' }, ['csv', 'json', 'xlsx', 'docx', 'pdf'].map((f) => h('button', { type: 'button', class: 'primary', onclick: go(f) }, '⬇ ' + f.toUpperCase()))), h('p', { class: 'lqe-muted' }, 'CSV có BOM UTF-8 để Excel hiển thị đúng tiếng Việt. PDF dựng trang bằng phông chữ hệ thống (ảnh trang) để hiển thị đúng dấu tiếng Việt.'));
  } });
})();
