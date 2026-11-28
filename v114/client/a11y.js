/* LifeQuest V114 · Accessible Learning Mode: text size, subtitles for every NPC voice, speech rate, contrast,
 * reduced motion, keyboard control, typed/voice preference, clear Vietnamese guidance, flexible response time. */
(function () {
  'use strict';
  const L = window.LQE;
  const html = document.documentElement;
  let sub = null, subTimer = 0;
  function apply() {
    const s = L.settings();
    html.style.setProperty('--lqe-font', String(s.fontScale || 1));
    html.classList.toggle('lqe-big-text', (s.fontScale || 1) > 1.05);
    html.classList.toggle('lqe-contrast', !!s.contrast);
    html.classList.toggle('lqe-reduce-motion', !!s.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches);
    window.LQEarly?.setRate(s.ttsRate || 1);
  }
  // Subtitles: every browser voice line (NPC, word helper, lab) is shown as text at the bottom of the screen.
  window.LQEarly?.on((type, d) => {
    if (type !== 'tts' || !L.setting('subtitles')) return;
    if (!sub) { sub = L.h('div', { id: 'lqe-subtitle', role: 'status', 'aria-live': 'polite' }); document.body.append(sub); }
    if (d.speaking && d.text) { clearTimeout(subTimer); sub.textContent = '🔊 ' + d.text; sub.hidden = false; }
    else subTimer = setTimeout(() => { if (sub) sub.hidden = true; }, 1500);
  });
  L.on('settings', (e) => { if (['fontScale', 'contrast', 'reduceMotion', 'ttsRate'].includes(e.key)) apply(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else apply();
  L.A11y = { apply };
  L.page({ id: 'a11y', group: 'learn', icon: '♿', title: 'Hỗ trợ tiếp cận', render(root) {
    const h = L.h;
    const range = (key, min, max, step, label, fmt) => { const v = h('span', null, fmt(L.setting(key))); const r = h('input', { type: 'range', min, max, step, value: L.setting(key), 'aria-label': label }); r.addEventListener('input', () => { L.setting(key, +r.value); v.textContent = fmt(+r.value); }); return h('label', { class: 'lqe-field' }, h('span', null, label), r, v); };
    const chk = (key, label, note) => { const c = h('input', { type: 'checkbox', checked: !!L.setting(key) }); c.addEventListener('change', () => L.setting(key, c.checked)); return h('label', { class: 'lqe-field' }, h('span', null, label), c, note ? h('small', null, note) : null); };
    const sel = (key, label, opts) => { const s = h('select', { 'aria-label': label }, opts.map(([v, t]) => h('option', { value: v, selected: String(L.setting(key)) === String(v) }, t))); s.addEventListener('change', () => L.setting(key, s.value)); return h('label', { class: 'lqe-field' }, h('span', null, label), s); };
    root.append(h('p', { class: 'lqe-lead' }, 'Các tuỳ chọn áp dụng cho các bảng V114, thẻ sửa lỗi và giọng đọc của NPC. Bản đồ và đồ hoạ game không thay đổi.'),
      range('fontScale', 0.9, 1.6, 0.05, 'Cỡ chữ', (x) => Math.round(x * 100) + '%'),
      range('ttsRate', 0.6, 1.3, 0.05, 'Tốc độ giọng đọc NPC', (x) => '×' + (+x).toFixed(2)),
      chk('subtitles', 'Phụ đề cho mọi lời nói của NPC'), chk('contrast', 'Tương phản cao'), chk('reduceMotion', 'Giảm hiệu ứng chuyển động'),
      sel('inputPref', 'Cách nhập ưu tiên', [['both', 'Gõ chữ và micro'], ['typed', 'Chủ yếu gõ chữ'], ['voice', 'Chủ yếu micro']]),
      range('silenceSec', 1.5, 6, 0.5, 'Thời gian chờ khi ngừng nói (micro)', (x) => x + ' giây'),
      range('maxListenSec', 8, 45, 1, 'Thời gian nghe tối đa mỗi lượt', (x) => x + ' giây'),
      chk('autoListenAfterNpc', 'Tự bật micro sau khi NPC nói xong', 'Chỉ khi bạn bật tuỳ chọn này. Mặc định tắt.'),
      chk('recordAudioForReview', 'Ghi âm tạm để nghe lại trước khi gửi', 'Chỉ giữ trong bộ nhớ, xoá ngay sau khi gửi/huỷ. Không lưu lại.'),
      chk('guidanceVi', 'Hiện hướng dẫn tiếng Việt'),
      h('div', { class: 'lqe-card' }, h('b', null, 'Phím tắt'), h('ul', null, h('li', null, 'Y: mở/đóng trung tâm học tập V114 (khi không gõ chữ); hoặc Menu (G) → 🧠 V114 Học tập'), h('li', null, 'Esc: đóng bảng'), h('li', null, 'Tab / Shift+Tab: di chuyển giữa các nút; Enter/Space: chọn'), h('li', null, 'Alt+M trong hội thoại: bật/tắt micro'), h('li', null, 'Nhấp đúp một từ trong lời NPC: tra nghĩa theo ngữ cảnh'))));
  } });
})();
