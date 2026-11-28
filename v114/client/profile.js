/* LifeQuest V114 · Student Skill DNA profile, Adaptive Difficulty integration, Adaptive Learning Settings. */
(function () {
  'use strict';
  const L = window.LQE, D = L.Difficulty, T = L.Text;
  let prof = D.newProfile();
  L.Store.kv.load('profile', () => D.newProfile()).then((v) => { prof = { ...D.newProfile(), ...v, skills: { ...D.newProfile().skills, ...(v?.skills || {}) } }; syncMode(); L.emit('profile', prof); });
  const save = L.debounce(() => L.Store.kv.set('profile', prof), 300);
  function syncMode() { prof.mode = L.setting('adaptiveMode'); prof.fixedLevel = L.setting('fixedLevel'); prof.confidenceMode = !!L.setting('confidenceMode'); }
  L.on('settings', (e) => { if (['adaptiveMode', 'fixedLevel', 'confidenceMode'].includes(e.key)) { syncMode(); save(); } });
  const P = L.Profile = {
    get: () => prof,
    levelOf: (skill) => prof.skills[skill]?.level || 'A2',
    outcome(skill, o) {
      const sk = prof.skills[skill]; if (!sk) return null;
      const r = D.update(sk, o);
      if (r.changed) { L.toast(`📈 Độ khó "${D.SKILL_VI[skill]}": ${r.from} → ${r.to} (${r.reason.replace('success', 'tỉ lệ đúng').replace('over', 'trong').replace('turns', 'lượt')})`, 'info', 5000); L.Log?.event?.('difficulty_change', { skill, from: r.from, to: r.to, reason: r.reason }); }
      save(); L.emit('profile', prof); return r;
    },
    recordTurn({ text, mode, data, asr, hintLevel, level }) {
      if (!data) return;
      const b = D.mid(level || 'A2'); const hint = hintLevel || 0; const words = T.words(text).length;
      const online = data.source !== 'offline' && data.correctionSource !== 'withheld';
      const nonAsr = (data.errors || []).filter((e) => e.type !== 'asr');
      const flagged = !!asr?.flagged;
      if (online && !flagged && ['correct', 'incorrect'].includes(data.grammarStatus)) {
        if (data.grammarStatus === 'correct' || nonAsr.length) P.outcome('grammar', { score: data.grammarStatus === 'correct' ? 1 : Math.max(0, 1 - 0.34 * nonAsr.length), difficulty: b, hintLevel: hint });
        const prevType = prof.lastCorrection?.types || [];
        if (prof.lastCorrection && Date.now() - prof.lastCorrection.t < 10 * 60000) P.outcome('selfcorrection', { score: nonAsr.some((e) => prevType.includes(e.type)) ? 0.3 : 1, difficulty: b, hintLevel: hint });
        prof.lastCorrection = nonAsr.length ? { types: nonAsr.map((e) => e.type), t: Date.now() } : null;
      }
      if (online && data.contextStatus && data.contextStatus !== 'inappropriate' && !(mode === 'voice' && data.contextStatus === 'unclear')) P.outcome('context', { score: { on_topic: 1, topic_shift: 0.9, smalltalk: 0.8, off_topic: 0.2, unclear: 0.3 }[data.contextStatus] ?? 0.5, difficulty: b, hintLevel: hint });
      if (mode === 'voice' && !flagged) P.outcome('speaking', { score: words >= 3 && ['on_topic', 'topic_shift', 'smalltalk'].includes(data.contextStatus) ? 1 : words >= 3 ? 0.6 : 0.4, difficulty: b, hintLevel: hint, asrUnconfirmed: data.grammarStatus === 'unclear' });
      if (words >= 1) P.outcome('fluency', { score: words >= 3 ? 1 : 0.5, difficulty: b, hintLevel: hint });
      prof.turns = (prof.turns || 0) + 1; prof.hintTurns = (prof.hintTurns || 0) + (hint ? 1 : 0); save();
    },
    weakSkills() { const known = D.SKILLS.filter((k) => prof.skills[k].n >= 3); if (known.length < 2) return []; return known.sort((a, b) => prof.skills[a].theta - prof.skills[b].theta).slice(0, 2).map((k) => D.SKILL_VI[k]); },
    applyPlacement(result) { for (const k of D.SKILLS) { const r = result.skills[k]; if (r && r.n) { const sk = prof.skills[k]; sk.theta = r.theta; sk.level = D.levelFromTheta(r.theta); sk.sinceChange = 0; } } prof.placement = [...(prof.placement || []), { t: Date.now(), overall: result.overall, skills: Object.fromEntries(Object.entries(result.skills).map(([k, v]) => [k, { theta: +v.theta.toFixed(2), level: v.level, n: v.n }])), items: result.items, kind: result.kind || 'pre' }]; save(); L.emit('profile', prof); },
    reset() { prof = D.newProfile(); syncMode(); L.Store.kv.set('profile', prof); L.emit('profile', prof); },
  };
  const score100 = (theta) => Math.round(Math.max(0, Math.min(100, (theta + 2.5) / 5 * 100)));
  L.page({ id: 'profile', group: 'learn', icon: '🧬', title: 'Hồ sơ năng lực (Skill DNA)', render(root) {
    const h = L.h; const C = L.Charts;
    const overall = D.overallLevel(prof);
    root.append(h('p', { class: 'lqe-lead' }, 'Hồ sơ cập nhật theo minh chứng thật từ hội thoại, luyện nói và bài đánh giá. Kỹ năng chưa đủ dữ liệu sẽ không hiển thị điểm. Mức tham chiếu CEFR chỉ để học tập, không phải chứng chỉ.'));
    root.append(h('div', { class: 'lqe-kpis' }, h('div', { class: 'lqe-kpi' }, h('b', null, overall || '—'), h('span', null, overall ? 'Mức tham chiếu chung' : 'Chưa đủ dữ liệu')), h('div', { class: 'lqe-kpi' }, h('b', null, prof.turns || 0), h('span', null, 'Lượt hội thoại đã đánh giá')), h('div', { class: 'lqe-kpi' }, h('b', null, prof.turns ? L.pct(prof.hintTurns || 0, prof.turns) : '—'), h('span', null, 'Lượt có dùng gợi ý')), h('div', { class: 'lqe-kpi' }, h('b', null, L.Scenarios.completedIds().length), h('span', null, 'Tình huống hoàn thành'))));
    const cv = h('canvas', { width: 360, height: 300, class: 'lqe-radar', role: 'img', 'aria-label': 'Biểu đồ radar 8 kỹ năng' });
    const axes = D.SKILLS.map((k) => { const s = prof.skills[k]; const c = D.confidence(s); return { label: D.SKILL_VI[k], value: c.show ? score100(s.theta) : null }; });
    const tbl = h('table', { class: 'lqe-table' }, h('tr', null, ['Kỹ năng', 'Điểm (0–100)', 'Mức', 'Minh chứng', 'Độ tin cậy', 'Xu hướng'].map((x) => h('th', null, x))),
      D.SKILLS.map((k) => { const s = prof.skills[k]; const c = D.confidence(s); const hist = s.history || []; const trend = hist.length >= 6 ? hist[hist.length - 1].theta - hist[Math.max(0, hist.length - 6)].theta : null; return h('tr', null, h('td', null, D.SKILL_VI[k]), h('td', null, c.show ? score100(s.theta) : '—'), h('td', null, c.show ? s.level : '—'), h('td', null, s.n), h('td', null, c.vi), h('td', null, trend === null ? '—' : trend > 0.1 ? '↗ tiến bộ' : trend < -0.1 ? '↘ cần luyện' : '→ ổn định')); }));
    root.append(h('div', { class: 'lqe-two' }, h('div', null, cv), tbl));
    C.radar(cv, axes);
    const pick = h('select', { 'aria-label': 'Chọn kỹ năng' }, D.SKILLS.map((k) => h('option', { value: k }, D.SKILL_VI[k])));
    const line = h('canvas', { width: 640, height: 200, class: 'lqe-line', role: 'img', 'aria-label': 'Biểu đồ tiến trình' });
    root.append(h('h3', null, 'Tiến trình theo thời gian'), pick, line);
    const drawLine = () => { const hs = prof.skills[pick.value].history || []; C.line(line, hs.map((x) => ({ x: x.t, y: score100(x.theta) })), { yMin: 0, yMax: 100, empty: 'Chưa có dữ liệu cho kỹ năng này.' }); };
    pick.addEventListener('change', drawLine); drawLine();
    const weak = L.Mistakes.weak(5); const vs = L.Vocab.stats();
    root.append(h('div', { class: 'lqe-two' },
      h('div', { class: 'lqe-card' }, h('b', null, 'Nhóm lỗi thường gặp (30 ngày)'), weak.length ? h('ul', null, weak.map((w) => h('li', null, `${w.key}: ${w.count} lần`))) : h('div', { class: 'lqe-muted' }, 'Chưa có dữ liệu.'), h('b', null, 'Cấu trúc cần cải thiện'), h('div', { class: 'lqe-muted' }, [...new Set(L.Mistakes.all().filter((m) => m.status !== 'understood').map((m) => m.rule).filter(Boolean))].slice(0, 6).join(' · ') || '—')),
      h('div', { class: 'lqe-card' }, h('b', null, 'Từ vựng'), h('div', null, `Thành thạo: ${vs.mastered} · Đang học: ${vs.learning} · Mới: ${vs.fresh} · Cần ôn: ${vs.due}`), h('b', null, 'Bài đánh giá đầu vào'), (prof.placement || []).length ? h('ul', null, prof.placement.slice(-3).map((p) => h('li', null, `${new Date(p.t).toLocaleDateString('vi-VN')}: ${p.overall || '—'} (${p.items} câu, ${p.kind === 'post' ? 'đầu ra' : 'đầu vào'})`))) : h('div', { class: 'lqe-muted' }, 'Chưa làm. Mở "Thử thách Hội Pháp sư" để bắt đầu.'))));
  } });
  L.page({ id: 'settings', group: 'learn', icon: '⚙', title: 'Cài đặt học tập', render(root) {
    const h = L.h;
    const row = (label, input, note) => h('label', { class: 'lqe-field' }, h('span', null, label), input, note ? h('small', null, note) : null);
    const sel = (key, opts) => { const s = h('select', null, opts.map(([v, t]) => h('option', { value: v, selected: String(L.setting(key)) === String(v) }, t))); s.addEventListener('change', () => L.setting(key, s.value)); return s; };
    const chk = (key) => { const c = h('input', { type: 'checkbox', checked: !!L.setting(key) }); c.addEventListener('change', () => L.setting(key, c.checked)); return c; };
    root.append(h('p', { class: 'lqe-lead' }, 'Bạn có thể chọn dễ hơn, khó hơn hoặc tắt điều chỉnh tự động bất cứ lúc nào. Hệ thống chỉ đổi độ khó sau nhiều lượt (ít nhất 6), không đổi vì một câu trả lời.'));
    root.append(row('Điều chỉnh độ khó', sel('adaptiveMode', [['auto', 'Tự động (khuyến nghị)'], ['easier', 'Dễ hơn một mức'], ['harder', 'Khó hơn một mức'], ['off', 'Tắt – dùng mức cố định']])),
      row('Mức cố định (khi tắt tự động)', sel('fixedLevel', D.LEVELS.map((x) => [x, x]))),
      row('Mức hỗ trợ trong tình huống', sel('supportLevel', [['auto', 'Tự động theo trình độ'], ...[1, 2, 3, 4, 5].map((x) => [x, L.Scenarios.SUPPORT_VI[x]])])),
      row('Chế độ tự tin khi nói', chk('confidenceMode'), 'Thêm thời gian suy nghĩ, câu ngắn hơn, giọng chậm hơn, thử lại không giới hạn.'),
      row('Hiện điểm số', chk('scoring'), 'Tắt nếu bạn chỉ muốn luyện tập không chấm điểm.'),
      row('Lưu hội thoại trên máy này', chk('storeConversations'), 'Chỉ lưu trên trình duyệt này (dùng cho trang Đánh giá lỗi AI); xoá bằng nút ở cuối trang này.'),
      row('Cho NPC nhớ nội dung học tập', chk('npcMemory'), 'NPC nhớ bạn đang luyện gì; không dùng để tạo quan hệ cá nhân.'),
      row('Cho NPC gọi biệt danh', chk('shareNickname')),
      row('Mã truy cập lớp học (nếu giáo viên cấp)', (() => { const i = h('input', { type: 'password', value: L.setting('accessCode'), autocomplete: 'off' }); i.addEventListener('keydown', (e) => e.stopPropagation()); i.addEventListener('change', () => { L.setting('accessCode', i.value.trim()); L.Net.probe(); }); return i; })()));
    const preview = D.params(D.effectiveLevel(prof, 'speaking'), { confidenceMode: L.setting('confidenceMode') });
    root.append(h('div', { class: 'lqe-card' }, h('b', null, `Thông số đang dùng (mức ${preview.level})`), h('ul', null, [['Độ dài câu NPC tối đa', `${preview.sentenceMaxWords} từ`], ['Ngữ pháp', preview.grammar], ['Từ mới mỗi lượt', preview.newWordsPerTurn], ['Tốc độ giọng đọc', '×' + preview.ttsRate], ['Số lượt mỗi nhiệm vụ', preview.turnsPerTask], ['Mức trừu tượng', preview.abstraction], ['Thành ngữ', preview.idioms], ['Mức suy luận', preview.inference], ['Thời gian suy nghĩ', preview.thinkTimeSec + ' giây']].map(([k, v]) => h('li', null, `${k}: ${v}`)))));
    root.append(h('div', { class: 'lqe-actions' }, h('button', { type: 'button', onclick: () => { if (confirm('Đặt lại toàn bộ hồ sơ năng lực? Không thể hoàn tác.')) { P.reset(); L.UI.refresh(); } } }, 'Đặt lại hồ sơ năng lực'),
      h('button', { type: 'button', onclick: async () => L.Export.studentPackage() }, '📤 Xuất gói dữ liệu học tập (gửi giáo viên)'),
      h('button', { type: 'button', class: 'danger', onclick: async () => { if (!confirm('Xoá toàn bộ dữ liệu V114 trên máy này (hồ sơ, từ vựng, sổ lỗi, hội thoại đã lưu, nhật ký)? Không thể khôi phục. Tiến trình trong game gốc không bị ảnh hưởng.')) return; await L.Store.deleteAll(); ['lqe-research', 'lqe-mq-last'].forEach((k) => localStorage.removeItem(k)); L.toast('Đã xoá dữ liệu V114 trên máy này.', 'ok'); setTimeout(() => location.reload(), 800); } }, '🗑 Xoá dữ liệu V114 của tôi')));
  } });
})();
