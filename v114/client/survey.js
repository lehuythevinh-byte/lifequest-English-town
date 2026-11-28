/* LifeQuest V114 · Integrated Student Feedback Survey (Likert 1–5 + open questions). Every item can be skipped;
 * nothing in the game depends on the answers. Open answers are stored with personal data removed. */
(function () {
  'use strict';
  const L = window.LQE;
  let pending = null;
  const S = L.Survey = {
    open(session) { pending = session || null; L.UI.open('survey'); },
    async save(answers, session) {
      const rec = { id: L.uid('sv-'), t: Date.now(), sessionId: session?.id || null, anonStudentId: session?.studentCode || L.anonId(), studyId: session?.studyId || '', group: session?.group || '', arm: session?.arm || 'V114', version: L.VERSION, likert: answers.likert, open: Object.fromEntries(Object.entries(answers.open).map(([k, v]) => [k, L.Safety.forLog(v)])), skipped: answers.skipped };
      await L.Store.putNow('surveys', rec); L.emit('survey', rec); return rec;
    },
  };
  L.page({ id: 'survey', group: 'research', icon: '📝', title: 'Phiếu khảo sát cuối phiên', render(root) {
    const h = L.h; const sv = L.data('survey'); const session = pending; pending = null;
    if (!sv) { root.append(h('div', { class: 'lqe-empty' }, 'Thiếu dữ liệu khảo sát.')); return; }
    root.append(h('p', { class: 'lqe-lead' }, sv.instructions), session ? h('div', { class: 'lqe-muted' }, `Phiên ${session.id} · ${session.studentCode}`) : h('div', { class: 'lqe-muted' }, 'Khảo sát ngoài phiên thử nghiệm (ẩn danh).'));
    const likert = {}; const open = {};
    const form = h('div', { class: 'lqe-form' });
    for (const q of sv.likert) {
      const name = 'lk-' + q.id;
      form.append(h('fieldset', { class: 'lqe-likert' }, h('legend', null, `${q.id}. ${q.text}`), sv.scale.map((lab, i) => { const r = h('input', { type: 'radio', name, value: i + 1 }); r.addEventListener('change', () => (likert[q.id] = i + 1)); return h('label', null, r, ' ', lab); }), h('label', null, (() => { const r = h('input', { type: 'radio', name, value: '' }); r.addEventListener('change', () => delete likert[q.id]); return r; })(), ' Bỏ qua')));
    }
    for (const q of sv.open) { const ta = h('textarea', { rows: 2, maxlength: 500, 'aria-label': q.text }); ta.addEventListener('keydown', (e) => e.stopPropagation()); ta.addEventListener('input', () => (open[q.id] = ta.value.trim())); form.append(h('label', { class: 'lqe-field' }, h('span', null, `${q.id}. ${q.text} (không bắt buộc)`), ta)); }
    form.append(h('div', { class: 'lqe-actions' }, h('button', { type: 'button', class: 'primary', onclick: async () => {
      const skipped = sv.likert.filter((q) => !likert[q.id]).map((q) => q.id);
      await S.save({ likert, open, skipped }, session); root.replaceChildren(h('div', { class: 'lqe-success' }, '✓ Cảm ơn em đã chia sẻ! Câu trả lời đã được lưu ẩn danh.'));
    } }, 'Gửi khảo sát'), h('button', { type: 'button', onclick: () => L.UI.close() }, 'Bỏ qua toàn bộ')));
    root.append(form);
  } });
})();
