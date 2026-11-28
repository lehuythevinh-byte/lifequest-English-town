/* LifeQuest V114 · Teacher access (PIN), AI Teacher Dashboard (aggregated, no public ranking), Teacher Review Queue,
 * import of anonymised exports from student devices, and "My data" (view / export / delete) for the learner. */
(function () {
  'use strict';
  const L = window.LQE, D = L.Difficulty;
  const UNTIL = 'lqe-teacher-until';
  const Tch = L.Teacher = {
    unlocked: () => +sessionStorage.getItem(UNTIL) > Date.now(),
    lock() { sessionStorage.removeItem(UNTIL); },
    async check(pin) { const h = await L.sha256((L.setting('teacherSalt') || '') + ':' + pin); return h === L.setting('teacherPinHash'); },
    async setPin(pin) { const salt = L.code(12); L.setting('teacherSalt', salt); L.setting('teacherPinHash', await L.sha256(salt + ':' + pin)); },
    gate(root, then) {
      const h = L.h; const has = !!L.setting('teacherPinHash');
      const pin = h('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: 12, 'aria-label': 'Mã PIN giáo viên' }); pin.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); });
      const pin2 = h('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: 12, 'aria-label': 'Nhập lại PIN' }); pin2.addEventListener('keydown', (e) => e.stopPropagation());
      const msg = h('div', { class: 'lqe-note', 'aria-live': 'polite' });
      async function go() {
        const v = pin.value.trim(); if (!/^\d{4,12}$/.test(v)) { msg.textContent = 'PIN gồm 4–12 chữ số.'; return; }
        if (!has) { if (v !== pin2.value.trim()) { msg.textContent = 'Hai lần nhập PIN chưa khớp.'; return; } await Tch.setPin(v); }
        else if (!(await Tch.check(v))) { msg.textContent = 'PIN không đúng.'; pin.value = ''; return; }
        sessionStorage.setItem(UNTIL, String(Date.now() + 30 * 60000)); root.replaceChildren(); then();
      }
      root.append(h('div', { class: 'lqe-card lqe-gate' }, h('h3', null, '🔒 Khu vực giáo viên / người đánh giá'), h('p', null, has ? 'Nhập PIN giáo viên để xem dữ liệu đã ẩn danh của lớp.' : 'Tạo PIN giáo viên lần đầu (lưu dạng băm trên máy này). Học sinh không biết PIN sẽ không xem được dữ liệu của người khác.'),
        h('label', { class: 'lqe-field' }, h('span', null, 'PIN'), pin), has ? null : h('label', { class: 'lqe-field' }, h('span', null, 'Nhập lại PIN'), pin2), h('button', { type: 'button', class: 'primary', onclick: go }, has ? 'Mở khoá (30 phút)' : 'Tạo PIN'), msg,
        h('small', { class: 'lqe-muted' }, 'Lưu ý: PIN bảo vệ trên một máy dùng chung, không thay thế tài khoản có máy chủ xác thực.')));
      setTimeout(() => pin.focus(), 50);
    },
  };
  async function students() {
    const imported = await L.Store.all('imported').catch(() => []);
    const me = { id: 'local', anonId: L.anonId(), source: 'Máy này', profile: L.Profile.get(), scenarios: L.Scenarios.history(), mistakes: L.Mistakes.all(), vocab: L.Vocab.stats(), lastActive: Date.now() };
    return [me, ...imported.map((x) => ({ id: x.id, anonId: x.anonId, source: 'Tệp nhập ' + new Date(x.exportedAt || x.t).toLocaleDateString('vi-VN'), profile: x.profile, scenarios: x.scenarios || [], mistakes: x.mistakes || [], vocab: x.vocab || {}, lastActive: x.exportedAt ? new Date(x.exportedAt).getTime() : x.t }))];
  }
  L.page({ id: 'teacher', group: 'teacher', icon: '🧑‍🏫', title: 'Dashboard giáo viên', locked: true, render(root) {
    const h = L.h;
    root.append(h('p', { class: 'lqe-lead' }, 'Tổng hợp tiến độ theo mã ẩn danh. Ưu tiên số liệu tổng hợp; không có bảng xếp hạng công khai. Nhập tệp "Gói dữ liệu học tập" do học sinh xuất từ máy của các em.'));
    const file = h('input', { type: 'file', accept: '.json,application/json', multiple: true, 'aria-label': 'Nhập tệp JSON' });
    file.addEventListener('change', async () => { let n = 0; for (const f of file.files) { try { const j = JSON.parse(await f.text()); if (j.app !== 'LifeQuest' || !j.anonId) throw new Error('Không phải gói LifeQuest'); await L.Store.putNow('imported', { id: j.anonId + ':' + j.exportedAt, t: Date.now(), ...j }); n++; } catch (e) { L.toast(`${f.name}: ${e.message}`, 'error'); } } if (n) { L.toast(`Đã nhập ${n} tệp.`, 'ok'); L.UI.refresh(); } });
    root.append(h('div', { class: 'lqe-filters' }, h('label', null, '📥 Nhập gói dữ liệu học sinh: ', file), h('button', { type: 'button', onclick: () => { Tch.lock(); L.UI.refresh(); } }, '🔒 Khoá')));
    const out = h('div'); root.append(out);
    (async () => {
      const list = await students(); const errAgg = {}; const skillAgg = Object.fromEntries(D.SKILLS.map((k) => [k, []])); let done = 0, started = 0;
      for (const s of list) {
        for (const m of s.mistakes || []) errAgg[m.type] = (errAgg[m.type] || 0) + (m.count || 1);
        for (const k of D.SKILLS) { const sk = s.profile?.skills?.[k]; if (sk && sk.n >= 3) skillAgg[k].push(sk.theta); }
        done += (s.scenarios || []).filter((x) => /^completed/.test(x.result)).length; started += (s.scenarios || []).length;
      }
      const C = L.Charts;
      const bars = h('canvas', { width: 520, height: 220, role: 'img', 'aria-label': 'Lỗi phổ biến của lớp' });
      const sk = h('canvas', { width: 520, height: 220, role: 'img', 'aria-label': 'Kỹ năng trung bình của lớp' });
      out.append(h('div', { class: 'lqe-kpis' }, h('div', { class: 'lqe-kpi' }, h('b', null, list.length), h('span', null, 'Hồ sơ (mã ẩn danh)')), h('div', { class: 'lqe-kpi' }, h('b', null, `${done}/${started}`), h('span', null, 'Tình huống hoàn thành / đã ghi nhận'))),
        h('div', { class: 'lqe-two' }, h('div', null, h('h3', null, 'Lỗi phổ biến (tổng hợp)'), bars), h('div', null, h('h3', null, 'Kỹ năng cần hỗ trợ (trung bình, chỉ hồ sơ đủ dữ liệu)'), sk)));
      C.bars(bars, Object.entries(errAgg).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ label: L.Grammar.TYPE_VI[k] || k, value: v })), { empty: 'Chưa có dữ liệu lỗi.' });
      C.bars(sk, D.SKILLS.map((k) => ({ label: D.SKILL_VI[k], value: skillAgg[k].length ? Math.round((skillAgg[k].reduce((a, b) => a + b, 0) / skillAgg[k].length + 2.5) * 20) : null, n: skillAgg[k].length })), { max: 100, empty: 'Chưa có hồ sơ đủ dữ liệu.' });
      out.append(h('h3', null, 'Theo học sinh (sắp xếp theo mã, không theo điểm)'), h('table', { class: 'lqe-table' }, h('tr', null, ['Mã', 'Nguồn', 'Mức chung', 'Cần hỗ trợ', 'Nhiệm vụ hoàn thành', 'Lỗi hay gặp', 'Từ đã thành thạo'].map((x) => h('th', null, x))),
        list.sort((a, b) => String(a.anonId).localeCompare(String(b.anonId))).map((s) => { const p = s.profile; const known = p ? D.SKILLS.filter((k) => p.skills?.[k]?.n >= 3) : []; const weak = known.sort((a, b) => p.skills[a].theta - p.skills[b].theta).slice(0, 2).map((k) => D.SKILL_VI[k]).join(', ');
          const top = Object.entries((s.mistakes || []).reduce((a, m) => ((a[m.type] = (a[m.type] || 0) + (m.count || 1)), a), {})).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => L.Grammar.TYPE_VI[k] || k).join(', ');
          return h('tr', null, h('td', null, s.anonId), h('td', null, s.source), h('td', null, p ? D.overallLevel(p) || '—' : '—'), h('td', null, weak || '—'), h('td', null, (s.scenarios || []).filter((x) => /^completed/.test(x.result)).length), h('td', null, top || '—'), h('td', null, s.vocab?.mastered ?? '—')); })));
    })();
  } });
  L.page({ id: 'queue', group: 'teacher', icon: '🗂', title: 'Hàng đợi xem xét', locked: true, render(root) {
    const h = L.h; const E = L.Errors;
    root.append(h('p', { class: 'lqe-lead' }, 'Sự cố an toàn (không lưu nguyên văn nội dung nhạy cảm) và báo cáo lỗi AI của học sinh, đã ẩn danh. Phân loại, ghi chú và xác nhận xử lý.'));
    const fStatus = h('select', null, [['open', 'Chưa xử lý xong'], ['all', 'Tất cả']].map(([v, t]) => h('option', { value: v }, t)));
    const list = h('div'); root.append(h('div', { class: 'lqe-filters' }, fStatus), list);
    const draw = async () => {
      list.replaceChildren(); const rows = (await L.Store.all('reports')).sort((a, b) => b.t - a.t);
      const open = (r) => !['resolved', 'not_an_error', 'retest_pass'].includes(r.status);
      const items = rows.filter((r) => fStatus.value === 'all' || open(r));
      if (!items.length) { list.append(h('div', { class: 'lqe-empty' }, 'Không có mục nào cần xem xét.')); return; }
      for (const r of items) {
        const statuses = r.type === 'safety' ? [['pending', 'Chờ đánh giá'], ['reviewing', 'Đang xem xét'], ['resolved', 'Đã xử lý']] : E.STATUS.map((s) => [s, E.STATUS_VI[s]]);
        const st = h('select', null, statuses.map(([v, t]) => h('option', { value: v, selected: r.status === v }, t)));
        const cls = h('select', null, h('option', { value: '' }, 'Phân loại…'), Object.entries(E.CODES).map(([k, v]) => h('option', { value: k, selected: (r.classification || r.code) === k }, `${k} · ${v.vi}`)));
        const note = h('input', { type: 'text', value: r.reviewerNote || '', placeholder: 'Ghi chú xử lý / kết quả kiểm thử lại' }); note.addEventListener('keydown', (e) => e.stopPropagation());
        const saveBtn = h('button', { type: 'button', onclick: async () => { await L.Log.updateReport(r.id, { status: st.value, classification: cls.value, reviewerNote: note.value, handledAt: Date.now() }); L.toast('Đã lưu.', 'ok'); draw(); } }, 'Lưu');
        list.append(h('div', { class: 'lqe-card' }, h('div', null, h('b', null, r.type === 'safety' ? `🛡 ${r.code}` : `⚑ ${r.code || 'Báo cáo'} · ${E.REPORT_REASONS.find((x) => x.id === r.reason)?.vi || r.reason}`), ` · ${L.fmtTime(r.t)} · ${r.version}`),
          r.type === 'safety' ? h('div', { class: 'lqe-muted' }, `Hướng: ${r.direction === 'input' ? 'đầu vào học sinh' : 'đầu ra AI'} · Mức: ${r.level} · Loại: ${(r.categories || []).join(', ')} · Nội dung không được lưu.`) : h('div', null, r.evidence?.stored === false ? h('i', { class: 'lqe-muted' }, 'Không lưu văn bản (không có đồng ý).') : [h('div', null, 'HS: ', h('i', null, r.evidence?.studentText || '—')), h('div', null, 'AI: ', r.evidence?.npcReply || '—'), r.evidence?.corrected ? h('div', null, 'Sửa: ', r.evidence.corrected) : null, r.note ? h('div', null, 'Ghi chú HS: ', r.note) : null, r.revised ? h('div', { class: 'lqe-muted' }, `Xem xét lại (chưa xác minh): ${r.revised.verdict}${r.revised.revisedCorrection ? ' → ' + r.revised.revisedCorrection : ''}`) : null]),
          h('div', { class: 'lqe-filters' }, st, cls, note, saveBtn)));
      }
    };
    fStatus.addEventListener('change', draw); draw();
  } });
})();
