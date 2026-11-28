/* LifeQuest V114 · Learning hub UI: one entry button + the game's Menu (G), key Y, grouped navigation, lazy page
 * rendering (pages are built only when opened), charts, and loading / empty / error / offline states. */
(function () {
  'use strict';
  const L = window.LQE, h = L.h;
  const GROUPS = { learn: '🎓 Học tập', research: '🔬 Nghiên cứu', teacher: '🧑‍🏫 Giáo viên' };
  const ORDER = ['path', 'profile', 'placement', 'speaking', 'scenarios', 'multinpc', 'wordhelper', 'vocab', 'mistakes', 'settings', 'a11y', 'playtest', 'survey', 'dashboard', 'review', 'compare', 'export', 'teacher', 'queue', 'scengen'];
  let root = null, current = 'path', lastFocus = null;
  // ---------- charts (canvas, no library) ----------
  const COL = { text: '#e8eef7', muted: '#8fa3bd', grid: 'rgba(160,190,230,.25)', fill: 'rgba(246,206,133,.35)', line: '#f6ce85', bar: '#7fc8b8', gray: '#5d6b80' };
  const Charts = L.Charts = {
    radar(cv, axes) {
      const g = cv.getContext('2d'); const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2 + 6, R = Math.min(W, H) / 2 - 46; const n = axes.length;
      g.clearRect(0, 0, W, H); g.font = '11px system-ui,sans-serif'; g.textAlign = 'center';
      for (let ring = 1; ring <= 4; ring++) { g.beginPath(); for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i % n) * 2 * Math.PI / n; const r = R * ring / 4; g[i ? 'lineTo' : 'moveTo'](cx + r * Math.cos(a), cy + r * Math.sin(a)); } g.strokeStyle = COL.grid; g.stroke(); }
      const pts = [];
      axes.forEach((ax, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + R * Math.cos(a), cy + R * Math.sin(a)); g.strokeStyle = COL.grid; g.stroke(); g.fillStyle = ax.value === null ? COL.muted : COL.text; g.fillText(ax.label + (ax.value === null ? ' (—)' : ` ${ax.value}`), cx + (R + 26) * Math.cos(a), cy + (R + 18) * Math.sin(a) + 4); if (ax.value !== null) pts.push([cx + R * ax.value / 100 * Math.cos(a), cy + R * ax.value / 100 * Math.sin(a)]); });
      if (pts.length >= 3) { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fillStyle = COL.fill; g.fill(); g.strokeStyle = COL.line; g.lineWidth = 2; g.stroke(); g.lineWidth = 1; }
      pts.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fillStyle = COL.line; g.fill(); });
      if (pts.length < 3) { g.fillStyle = COL.muted; g.fillText('Cần ít nhất 3 kỹ năng đủ dữ liệu để vẽ hồ sơ', cx, cy); }
    },
    line(cv, pts, o = {}) {
      const g = cv.getContext('2d'); const W = cv.width, H = cv.height, P = 34; g.clearRect(0, 0, W, H); g.font = '11px system-ui,sans-serif';
      if (!pts.length) { g.fillStyle = COL.muted; g.textAlign = 'center'; g.fillText(o.empty || 'Chưa có dữ liệu', W / 2, H / 2); return; }
      const xs = pts.map((p) => p.x), x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1; const y0 = o.yMin ?? Math.min(...pts.map((p) => p.y)), y1 = o.yMax ?? Math.max(...pts.map((p) => p.y));
      const X = (x) => P + (W - 2 * P) * (x1 === x0 ? 0.5 : (x - x0) / (x1 - x0)), Y = (y) => H - P - (H - 2 * P) * ((y - y0) / ((y1 - y0) || 1));
      g.strokeStyle = COL.grid; for (let i = 0; i <= 4; i++) { const y = y0 + (y1 - y0) * i / 4; g.beginPath(); g.moveTo(P, Y(y)); g.lineTo(W - P, Y(y)); g.stroke(); g.fillStyle = COL.muted; g.textAlign = 'right'; g.fillText(Math.round(y), P - 4, Y(y) + 4); }
      g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p.x), Y(p.y))); g.strokeStyle = COL.line; g.lineWidth = 2; g.stroke(); g.lineWidth = 1;
      g.fillStyle = COL.muted; g.textAlign = 'left'; g.fillText(new Date(x0).toLocaleDateString('vi-VN'), P, H - 8); g.textAlign = 'right'; g.fillText(new Date(x1).toLocaleDateString('vi-VN'), W - P, H - 8);
    },
    bars(cv, items, o = {}) {
      const g = cv.getContext('2d'); const W = cv.width, H = cv.height, P = 30; g.clearRect(0, 0, W, H); g.font = '11px system-ui,sans-serif'; g.textAlign = 'center';
      const vals = items.filter((i) => i.value !== null && i.value !== undefined);
      if (!vals.length) { g.fillStyle = COL.muted; g.fillText(o.empty || 'Chưa có dữ liệu', W / 2, H / 2); return; }
      const max = o.max || Math.max(...vals.map((i) => i.value), 1); const bw = (W - 2 * P) / items.length;
      items.forEach((it, i) => { const x = P + i * bw + bw * 0.15, w = bw * 0.7; if (it.value === null || it.value === undefined) { g.fillStyle = COL.gray; g.fillText('—', x + w / 2, H - P - 6); } else { const hh = (H - 2 * P - 10) * it.value / max; g.fillStyle = COL.bar; g.fillRect(x, H - P - hh, w, hh); g.fillStyle = COL.text; g.fillText(String(it.value), x + w / 2, H - P - hh - 4); } g.fillStyle = COL.muted; g.fillText(String(it.label).slice(0, 12), x + w / 2, H - 10); });
    },
  };
  // ---------- Word Helper 2.0 page (the in-game H panel and double-click also use it) ----------
  L.page({ id: 'wordhelper', group: 'learn', icon: '📖', title: 'Word Helper 2.0', render(r) {
    const w = h('input', { type: 'text', placeholder: 'Từ hoặc cụm từ, VD: bank', maxlength: 60 }), s = h('input', { type: 'text', placeholder: 'Câu chứa từ đó (để chọn đúng nghĩa)', maxlength: 300 });
    for (const x of [w, s]) { x.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); }); x.addEventListener('keyup', (e) => e.stopPropagation()); }
    const out = h('div');
    async function go() { if (!w.value.trim()) return; out.replaceChildren(h('div', { class: 'lqe-loading' }, 'Đang tra…')); const res = await L.WordHelper.lookup(w.value.trim(), s.value.trim()); out.replaceChildren(L.WordHelper.card({ term: res.headword || w.value, meaning: res.contextMeaningEn, vi: res.contextMeaningVi, example: res.example, notes: res.whyThisSense, __v114: res })); }
    r.append(h('p', { class: 'lqe-lead' }, 'Nghĩa phù hợp với câu được hiển thị trước, sau đó mới đến các nghĩa khác. Mẹo: trong hội thoại, nhấp đúp vào một từ của NPC để tra ngay. Khi mất kết nối AI, Word Helper dùng từ điển ngoại tuyến và ghi rõ điều đó.'), h('label', { class: 'lqe-field' }, h('span', null, 'Từ'), w), h('label', { class: 'lqe-field' }, h('span', null, 'Ngữ cảnh'), s), h('button', { type: 'button', class: 'primary', onclick: go }, 'Tra nghĩa'), out);
  } });
  // ---------- hub ----------
  function build() {
    root = h('div', { id: 'lqe-hub', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Trung tâm học tập LifeQuest V114', hidden: true });
    const nav = h('nav', { class: 'lqe-nav', 'aria-label': 'Mục' });
    const pages = ORDER.map((id) => L.pages.find((p) => p.id === id)).filter(Boolean).concat(L.pages.filter((p) => !ORDER.includes(p.id)));
    for (const [g, label] of Object.entries(GROUPS)) { nav.append(h('div', { class: 'lqe-navgroup' }, label)); for (const p of pages.filter((x) => x.group === g)) nav.append(h('button', { type: 'button', 'data-page': p.id, onclick: () => show(p.id) }, `${p.icon} ${p.title}`, p.locked ? h('span', { class: 'lqe-lock', title: 'Cần PIN giáo viên' }, ' 🔒') : null)); }
    const status = h('span', { class: 'lqe-status', id: 'lqe-ai-status' });
    const research = h('span', { class: 'lqe-research', id: 'lqe-research-flag' });
    const main = h('main', { class: 'lqe-main', tabindex: '-1' });
    root.append(h('div', { class: 'lqe-panel' }, h('header', null, h('div', null, h('h2', null, '🧠 LifeQuest V114 · Trung tâm học tập'), h('small', null, 'Adaptive Education & AI Research Engine · Claude Haiku 4.5')), status, research, h('button', { type: 'button', class: 'lqe-x', 'aria-label': 'Đóng (Esc)', onclick: close }, '✕')), h('div', { class: 'lqe-body' }, nav, main)));
    root.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); close(); } if (e.key === 'Tab') trap(e); });
    root.addEventListener('keyup', (e) => e.stopPropagation());
    root.addEventListener('click', (e) => { if (e.target === root) close(); });
    document.body.append(root); updateStatus();
  }
  function trap(e) { const f = [...root.querySelectorAll('button,input,select,textarea,a[href],[tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent); if (!f.length) return; const first = f[0], last = f[f.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
  function show(id) {
    const p = L.pages.find((x) => x.id === id) || L.pages[0]; current = p.id;
    root.querySelectorAll('.lqe-nav button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.page === p.id)));
    const main = root.querySelector('.lqe-main'); main.replaceChildren(h('h2', { class: 'lqe-title' }, `${p.icon} ${p.title}`));
    const body = h('div', { class: 'lqe-page' }); main.append(body);
    const render = () => { try { p.render(body); } catch (e) { console.error(e); body.append(h('div', { class: 'lqe-error' }, 'Không hiển thị được trang này: ' + e.message)); } };
    if (p.locked && !L.Teacher.unlocked()) L.Teacher.gate(body, render); else render();
    main.scrollTop = 0; main.focus({ preventScroll: true });
  }
  function open(id) { if (!root) build(); lastFocus = document.activeElement; root.hidden = false; document.body.classList.add('lqe-open'); show(id || current); L.emit('hub', { open: true }); }
  function close() { if (!root || root.hidden) return; root.hidden = true; document.body.classList.remove('lqe-open'); try { lastFocus?.focus?.(); } catch (_) {} L.emit('hub', { open: false }); }
  function updateStatus() {
    const s = document.getElementById('lqe-ai-status'); if (s) { s.textContent = L.Net.label(); s.dataset.state = L.Net.state; }
    const r = document.getElementById('lqe-research-flag'); const c = L.Research?.current?.(); if (r) { r.textContent = c ? `🔬 ${c.id} · ${c.studentCode}${c.status === 'paused' ? ' ⏸' : ''}` : ''; r.hidden = !c; }
    const b = document.getElementById('lqe-hud-btn'); if (b) { b.dataset.state = L.Net.state; b.title = `Trung tâm học tập V114 (phím Y) · ${L.Net.label()}${c ? ' · đang thử nghiệm' : ''}`; b.classList.toggle('lqe-rec', !!c && c.status === 'running'); }
  }
  L.on('net', updateStatus); L.on('research', updateStatus);
  L.UI = { open, close, show, refresh: () => root && !root.hidden && show(current), get isOpen() { return !!root && !root.hidden; } };
  function hud() {
    if (document.getElementById('lqe-hud-btn')) return;
    const b = h('button', { type: 'button', id: 'lqe-hud-btn', 'aria-label': 'Mở trung tâm học tập V114 (phím Y)', onclick: () => (L.UI.isOpen ? close() : open()) }, '🧠');
    document.body.append(b); updateStatus();
    // entry inside the existing hub menu (G)
    const addNav = () => { const nav = document.getElementById('l11-nav'); if (!nav || nav.querySelector('[data-lqe]')) return; nav.append(h('button', { type: 'button', 'data-lqe': '1', onclick: () => { document.getElementById('l11-close')?.click(); setTimeout(() => open(), 60); } }, '🧠 V114 Học tập')); };
    addNav(); setTimeout(addNav, 4000);
  }
  window.addEventListener('keydown', (e) => {
    if ((e.key === 'y' || e.key === 'Y') && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '') && !e.target?.isContentEditable) { e.preventDefault(); e.stopPropagation(); L.UI.isOpen ? close() : open(); }
  }, true);
  const boot = () => { hud(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
