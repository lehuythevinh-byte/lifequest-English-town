/* LifeQuest V114 · Student Playtest Mode (research sessions, separate from normal play).
 * Consent of participant, parent and school is recorded (checkboxes + date, no names). Declining never blocks the game.
 * A session can run the V114 pipeline or the V113 path, for a like-for-like comparison. */
(function () {
  'use strict';
  const L = window.LQE;
  let cur = null;
  try { cur = JSON.parse(localStorage.getItem('lqe-research') || 'null'); } catch (_) {}
  const persist = () => { try { localStorage.setItem('lqe-research', JSON.stringify(cur)); } catch (_) {} if (cur) L.Store.put('sessions', { ...cur, t: cur.startedAt || Date.now() }); };
  const CODE_RE = /^[A-Z0-9-]{3,16}$/;
  const R = L.Research = {
    current: () => cur,
    start(cfg) {
      cur = { id: 'S-' + L.code(6), status: 'running', startedAt: Date.now(), pausedMs: 0, studentCode: cfg.studentCode, studyId: cfg.studyId || '', group: cfg.group || '', level: cfg.level, map: cfg.map, taskSet: cfg.taskSet || [], inputMode: cfg.inputMode, arm: cfg.arm, conditions: cfg.conditions || '', consent: cfg.consent, version: L.VERSION, model: L.MODEL };
      persist(); L.Log.event('session_start', { level: cur.level, map: cur.map, inputMode: cur.inputMode, arm: cur.arm, taskSet: cur.taskSet, conditions: cur.conditions }); L.emit('research', cur); return cur;
    },
    pause() { if (cur?.status !== 'running') return; L.Log.event('session_pause', {}); cur.status = 'paused'; cur.pausedAt = Date.now(); persist(); L.emit('research', cur); },
    resume() { if (cur?.status !== 'paused') return; cur.pausedMs += Date.now() - (cur.pausedAt || Date.now()); cur.status = 'running'; persist(); L.Log.event('session_resume', {}); L.emit('research', cur); },
    end(reason = 'completed') { if (!cur) return null; if (cur.status === 'paused') R.resume(); L.Log.event('session_end', { reason, activeSec: Math.round((Date.now() - cur.startedAt - cur.pausedMs) / 1000) }); cur.status = 'ended'; cur.endedAt = Date.now(); cur.endReason = reason; persist(); const ended = cur; cur = null; localStorage.removeItem('lqe-research'); L.emit('research', null); return ended; },
    withdraw() { if (!cur) return; const id = cur.id; R.end('withdrawn'); L.Store.all('events', { index: 'sessionId', value: id }).then((rows) => Promise.all(rows.map((r) => L.Store.del('events', r.id)))).then(() => L.toast('Đã rút khỏi nghiên cứu và xoá dữ liệu của phiên này.', 'ok')); },
  };
  if (cur && cur.status === 'running') setTimeout(() => L.toast(`🔬 Phiên thử nghiệm ${cur.id} vẫn đang chạy (khôi phục sau khi tải lại trang).`, 'info', 6000), 4000);
  L.page({ id: 'playtest', group: 'research', icon: '🔬', title: 'Trung tâm thử nghiệm học sinh', render(root) {
    const h = L.h; const maps = L.data('curriculum')?.maps || {};
    root.append(h('p', { class: 'lqe-lead' }, 'Chế độ thử nghiệm nghiên cứu, tách biệt với chơi thường. Chỉ ghi dữ liệu khi có đồng ý. Không tham gia vẫn chơi bình thường. Không nhập họ tên học sinh: dùng mã ẩn danh.'));
    if (cur) {
      const el = h('div', { class: 'lqe-card lqe-active' }, h('b', null, `Phiên ${cur.id} · ${cur.status === 'running' ? '▶ đang chạy' : '⏸ tạm dừng'}`), h('div', null, `Mã học sinh: ${cur.studentCode} · Phiên bản: ${cur.arm === 'V113' ? 'V113 (đối chứng)' : 'V114'} · Bản đồ: ${maps[cur.map]?.name || cur.map} · Nhập liệu: ${cur.inputMode}`), h('div', { class: 'lqe-muted' }, `Bắt đầu ${L.fmtTime(cur.startedAt)} · Đồng ý lưu văn bản: ${cur.consent.text ? 'có' : 'không'}`),
        h('div', { class: 'lqe-actions' }, cur.status === 'running' ? h('button', { type: 'button', onclick: () => { R.pause(); L.UI.refresh(); } }, '⏸ Tạm dừng') : h('button', { type: 'button', onclick: () => { R.resume(); L.UI.refresh(); } }, '▶ Tiếp tục'), h('button', { type: 'button', class: 'primary', onclick: () => { const s = R.end('completed'); L.Survey.open(s); } }, '■ Kết thúc & khảo sát'), h('button', { type: 'button', onclick: () => { if (confirm('Học sinh rút khỏi nghiên cứu? Dữ liệu của phiên này sẽ bị xoá.')) { R.withdraw(); L.UI.refresh(); } } }, 'Rút khỏi nghiên cứu')));
      root.append(el); return;
    }
    const f = {};
    const inp = (k, attrs) => { const i = h('input', attrs); i.addEventListener('keydown', (e) => e.stopPropagation()); f[k] = i; return i; };
    const sel = (k, opts) => { const s = h('select', null, opts.map(([v, t]) => h('option', { value: v }, t))); f[k] = s; return s; };
    const chk = (k, label) => { const c = h('input', { type: 'checkbox' }); f[k] = c; return h('label', { class: 'lqe-check' }, c, ' ', label); };
    const scen = h('select', { multiple: true, size: 5, 'aria-label': 'Bộ nhiệm vụ' }); f.tasks = scen;
    const fillScen = () => { scen.replaceChildren(...L.Scenarios.all().filter((s) => s.map === f.map.value).map((s) => h('option', { value: s.id }, `${s.level} · ${s.title}`))); };
    root.append(h('div', { class: 'lqe-form' },
      h('h3', null, '1. Đồng ý tham gia'), chk('cP', 'Học sinh đồng ý tham gia (đã giải thích bằng lời dễ hiểu).'), chk('cG', 'Phụ huynh/người giám hộ đã đồng ý (phiếu giấy hoặc xác nhận của trường).'), chk('cS', 'Nhà trường/giáo viên phụ trách đã cho phép tổ chức thử nghiệm.'), chk('cT', 'Đồng ý lưu câu chữ hội thoại (đã ẩn thông tin cá nhân) để phân tích. Bỏ chọn: chỉ lưu số liệu.'),
      h('h3', null, '2. Cấu hình phiên'),
      h('label', { class: 'lqe-field' }, h('span', null, 'Mã học sinh ẩn danh'), inp('code', { type: 'text', value: 'HS-' + L.code(4), maxlength: 16 }), h('small', null, 'Chỉ chữ in hoa, số, dấu gạch. Không dùng tên thật.')),
      h('label', { class: 'lqe-field' }, h('span', null, 'Mã nghiên cứu / nhóm (tuỳ chọn)'), inp('study', { type: 'text', maxlength: 24, placeholder: 'VD: STUDY-8A' }), sel('group', [['', 'Không chia nhóm'], ['experimental', 'Nhóm thực nghiệm'], ['control', 'Nhóm đối chứng']])),
      h('label', { class: 'lqe-field' }, h('span', null, 'Trình độ'), sel('level', ['A1', 'A2', 'B1', 'B2', 'C1'].map((x) => [x, x]))),
      h('label', { class: 'lqe-field' }, h('span', null, 'Bản đồ'), sel('map', Object.entries(maps).map(([k, m]) => [k, m.name]))),
      h('label', { class: 'lqe-field' }, h('span', null, 'Bộ nhiệm vụ'), scen),
      h('label', { class: 'lqe-field' }, h('span', null, 'Phương thức nhập liệu'), sel('mode', [['both', 'Gõ chữ và micro'], ['typed', 'Chỉ gõ chữ'], ['voice', 'Ưu tiên micro']])),
      h('label', { class: 'lqe-field' }, h('span', null, 'Phiên bản so sánh'), sel('arm', [['V114', 'V114 (pipeline mới)'], ['V113', 'V113 (đối chứng: đường AI cũ)']])),
      h('label', { class: 'lqe-field' }, h('span', null, 'Điều kiện thử nghiệm'), inp('cond', { type: 'text', maxlength: 160, placeholder: 'Thiết bị, tai nghe, độ ồn phòng, thời lượng…' })),
      h('div', { class: 'lqe-actions' }, h('button', { type: 'button', class: 'primary', onclick: () => {
        const code = f.code.value.trim().toUpperCase();
        if (!f.cP.checked || !f.cG.checked || !f.cS.checked) { L.toast('Cần đủ 3 xác nhận đồng ý (học sinh, phụ huynh, nhà trường) trước khi thu thập dữ liệu.', 'warn', 5000); return; }
        if (!CODE_RE.test(code)) { L.toast('Mã học sinh không hợp lệ (chỉ A–Z, 0–9, "-", 3–16 ký tự).', 'warn'); return; }
        R.start({ studentCode: code, studyId: f.study.value.trim().toUpperCase(), group: f.group.value, level: f.level.value, map: f.map.value, taskSet: [...scen.selectedOptions].map((o) => o.value), inputMode: f.mode.value, arm: f.arm.value, conditions: f.cond.value.trim(), consent: { research: true, participant: true, parent: true, school: true, text: f.cT.checked, recordedAt: new Date().toISOString() } });
        if (f.level.value) L.setting('fixedLevel', f.level.value);
        const first = [...scen.selectedOptions][0]; if (first) L.Scenarios.start(first.value, { reason: 'playtest' });
        L.UI.refresh();
      } }, '▶ Bắt đầu phiên'), h('button', { type: 'button', onclick: () => { L.toast('Đã ghi nhận: không tham gia nghiên cứu. Bạn vẫn chơi bình thường.', 'ok'); L.UI.close(); } }, 'Không tham gia'))));
    f.map.addEventListener('change', fillScen); f.map.value = L.currentMap().key; fillScen();
  } });
})();
