/* LifeQuest V114 · AI Mistake Notebook + Mistake-Based Quest Generator.
 * Speech-recognition slips (type asr) are never recorded as the learner's mistakes. */
(function () {
  'use strict';
  const L = window.LQE, T = L.Text, DAY = 86400000;
  let list = [];
  L.Store.kv.load('mistakes', []).then((v) => { list = Array.isArray(v) ? v : []; });
  const save = () => L.Store.kv.set('mistakes', list);
  // error type / rule → scenario category that practises it
  const PRACTICE = { tense: ['culture', 'presentation', 'describe_place'], preposition_time: ['appointment'], preposition: ['directions', 'tourist_help'], countable: ['shopping', 'ordering_food'], uncountable_plural: ['shopping'], subject_verb_agreement: ['introduce_self', 'club'], aux_base_form: ['introduce_self', 'ordering_food'], modal_to: ['appointment', 'explain_problem'], collocation: ['teamwork', 'share_ideas'], word_order: ['tourist_help', 'directions'], vocabulary: ['describe_place', 'share_ideas'], register: ['email', 'appointment'], word_form: ['describe_place', 'discussion'], article_an: ['shopping'], article_job: ['introduce_self'] };
  const M = L.Mistakes = {
    all: () => list,
    record(original, data, meta = {}) {
      for (const e of (data.errors || []).filter((x) => x.type !== 'asr')) {
        const key = `${e.type}|${T.norm(e.wrong)}→${T.norm(e.right)}`;
        let m = list.find((x) => x.key === key);
        if (m) { m.count++; m.last = Date.now(); m.examples = [...m.examples, { original: L.Safety.redact(original).text, corrected: data.correctedSentence, t: Date.now() }].slice(-5); if (m.status === 'understood') m.status = 'review'; }
        else { m = { id: L.uid('mk-'), key, type: e.type, sub: e.sub || '', wrong: e.wrong, right: e.right, explanationVi: e.explanationVi, rule: e.rule, first: Date.now(), last: Date.now(), count: 1, status: 'new', mapKey: meta.mapKey || '', examples: [{ original: L.Safety.redact(original).text, corrected: data.correctedSentence, t: Date.now() }] }; list.push(m); }
      }
      if (list.length > 600) list = list.sort((a, b) => b.last - a.last).slice(0, 600);
      save(); L.emit('mistakes', list);
    },
    setStatus(id, status) { const m = list.find((x) => x.id === id); if (m) { m.status = status; m.statusAt = Date.now(); save(); } },
    remove(id) { list = list.filter((x) => x.id !== id); save(); },
    // Most frequent recent problem areas (last 30 days, not yet understood)
    weak(n = 3) {
      const since = Date.now() - 30 * DAY; const by = {};
      for (const m of list) if (m.last >= since && m.status !== 'understood') { const k = m.sub || m.type; by[k] = (by[k] || 0) + m.count; }
      return Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, c]) => ({ key: k, count: c }));
    },
    // Pick a review scenario for a frequent mistake; the same area is not suggested twice within a day.
    suggestQuest() {
      const last = JSON.parse(localStorage.getItem('lqe-mq-last') || '{}');
      const all = L.data('scenarios')?.scenarios || [];
      for (const w of M.weak(5)) {
        if (last.key === w.key && Date.now() - last.t < DAY) continue;
        const cats = PRACTICE[w.key] || PRACTICE[(list.find((m) => (m.sub || m.type) === w.key) || {}).type] || [];
        const done = new Set(L.Scenarios?.completedIds?.() || []);
        const cand = all.filter((s) => cats.includes(s.category) && !done.has(s.id));
        if (cand.length) { const s = cand[Math.floor(Math.random() * cand.length)]; return { scenario: s, reason: w, why: `Bạn hay gặp lỗi "${w.key}" (${w.count} lần trong 30 ngày).` }; }
      }
      return null;
    },
    markSuggested(key) { localStorage.setItem('lqe-mq-last', JSON.stringify({ key, t: Date.now() })); },
  };
  L.page({ id: 'mistakes', group: 'learn', icon: '📒', title: 'Sổ tay lỗi', render(root) {
    const h = L.h; const TYPE_VI = L.Grammar.TYPE_VI;
    root.append(h('p', { class: 'lqe-lead' }, 'Sổ tay tự ghi lại lỗi tiếng Anh bạn từng mắc (không gồm lỗi do máy nhận diện giọng nói). Đánh dấu "Đã hiểu" khi bạn nắm được, hoặc "Ôn lại".'));
    const sug = M.suggestQuest();
    if (sug) root.append(h('div', { class: 'lqe-card lqe-suggest' }, h('b', null, '🎯 Nhiệm vụ ôn tập theo lỗi: '), sug.scenario.title, h('div', { class: 'lqe-muted' }, sug.why), h('button', { type: 'button', onclick: () => { M.markSuggested(sug.reason.key); L.Scenarios.start(sug.scenario.id, { reason: 'mistake_review' }); L.UI.close(); } }, 'Bắt đầu nhiệm vụ')));
    if (!list.length) { root.append(h('div', { class: 'lqe-empty' }, 'Chưa có lỗi nào được ghi lại. Hãy trò chuyện với NPC (bật ✎ Teacher) để nhận góp ý.')); return; }
    const sel = h('select', { 'aria-label': 'Nhóm theo' }, ['type', 'freq', 'date'].map((v) => h('option', { value: v }, { type: 'Theo loại lỗi', freq: 'Theo tần suất', date: 'Theo thời gian' }[v])));
    const body = h('div'); root.append(h('label', null, 'Sắp xếp: ', sel), body);
    const draw = () => {
      body.replaceChildren(); const items = list.slice();
      if (sel.value === 'freq') items.sort((a, b) => b.count - a.count); else if (sel.value === 'date') items.sort((a, b) => b.last - a.last); else items.sort((a, b) => a.type.localeCompare(b.type) || b.count - a.count);
      let group = '';
      for (const m of items) {
        if (sel.value === 'type' && m.type !== group) { group = m.type; body.append(h('h3', null, TYPE_VI[m.type] || m.type)); }
        body.append(h('div', { class: 'lqe-card lqe-mk lqe-st-' + m.status }, h('div', null, h('s', null, m.wrong), ' → ', h('b', null, m.right), h('span', { class: 'lqe-chip' }, `${m.count} lần`), h('span', { class: 'lqe-chip' }, { new: 'Mới', review: 'Ôn lại', understood: 'Đã hiểu' }[m.status])), h('div', { class: 'lqe-muted' }, m.explanationVi || m.rule), m.examples?.[0] ? h('div', null, h('i', null, m.examples[m.examples.length - 1].original), ' → ', m.examples[m.examples.length - 1].corrected) : null,
          h('div', { class: 'lqe-actions' }, h('button', { type: 'button', onclick: () => { M.setStatus(m.id, 'understood'); draw(); } }, '✓ Đã hiểu'), h('button', { type: 'button', onclick: () => { M.setStatus(m.id, 'review'); draw(); } }, '↻ Ôn lại'), h('button', { type: 'button', onclick: () => { M.remove(m.id); draw(); } }, '🗑 Xoá'))));
      }
    };
    sel.addEventListener('change', draw); draw();
  } });
})();
