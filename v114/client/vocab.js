/* LifeQuest V114 · Smart Vocabulary Memory (SM-2 spaced repetition) linked to Word Helper and NPC talk. */
(function () {
  'use strict';
  const L = window.LQE, T = L.Text, DAY = 86400000;
  let items = [];
  L.Store.kv.load('vocab', []).then((v) => { items = Array.isArray(v) ? v : []; L.emit('vocab', items); });
  const save = () => { L.Store.kv.set('vocab', items); L.emit('vocab', items); };
  const find = (w) => items.find((x) => T.norm(x.word) === T.norm(w));
  function mastery(it) { if (!it.reps) return 0; if (it.interval >= 21 && it.ease >= 2.3) return 3; if (it.interval >= 6) return 2; return 1; }
  const MASTERY_VI = ['Mới', 'Đang học', 'Khá nhớ', 'Thành thạo'];
  // SM-2: grade 0–5 (we use 1 forgot · 3 hard · 4 good · 5 easy)
  function grade(it, q, now = Date.now()) {
    q = Math.max(0, Math.min(5, q));
    if (q < 3) { it.reps = 0; it.interval = 1; it.lapses = (it.lapses || 0) + 1; }
    else { it.reps = (it.reps || 0) + 1; it.interval = it.reps === 1 ? 1 : it.reps === 2 ? 6 : Math.round((it.interval || 1) * (it.ease || 2.5)); }
    it.ease = Math.max(1.3, (it.ease || 2.5) + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    it.due = now + it.interval * DAY; it.history = [...(it.history || []), { t: now, q }].slice(-30); it.mastery = mastery(it);
    return it;
  }
  const V = L.Vocab = {
    all: () => items, MASTERY_VI, mastery, grade,
    add(w) {
      if (!w?.word) return null; let it = find(w.word);
      if (it) { Object.assign(it, Object.fromEntries(Object.entries(w).filter(([, v]) => v && (!Array.isArray(v) || v.length)))); it.contexts = [...new Set([...(it.contexts || []), w.contextSentence].filter(Boolean))].slice(-5); }
      else { it = { id: L.uid('w-'), word: String(w.word).slice(0, 40), vi: w.vi || '', en: w.en || '', pos: w.pos || '', example: w.example || '', collocations: w.collocations || [], mistakes: w.mistakes || [], related: w.related || [], senseKey: w.senseKey || '', contexts: [w.contextSentence].filter(Boolean), mapKey: w.mapKey || '', source: w.source || '', addedAt: Date.now(), reps: 0, interval: 0, ease: 2.5, due: Date.now(), lapses: 0, history: [], mastery: 0, usedInChat: 0 }; items.push(it); }
      save(); L.toast(`💾 Đã lưu "${it.word}" vào ôn tập`, 'ok'); L.Log?.event?.('vocab_saved', { word: it.word }); return it;
    },
    remove(id) { items = items.filter((x) => x.id !== id); save(); },
    due(n = 10, now = Date.now()) { return items.filter((x) => (x.due || 0) <= now).sort((a, b) => a.due - b.due).slice(0, n); },
    review(id, q) { const it = items.find((x) => x.id === id); if (!it) return; grade(it, q); save(); L.Profile?.outcome?.('vocabulary', { correct: q >= 3, score: q / 5, difficulty: L.Difficulty.mid(L.Profile.levelOf('vocabulary')) }); L.Log?.event?.('vocab_review', { q }); },
    // A saved word used correctly in a real sentence counts as a natural review.
    noticeUse(text, data) {
      if (!items.length) return; const ws = T.words(text).map(T.stem); const clean = data?.grammarStatus !== 'incorrect';
      for (const it of items) { const s = T.words(it.word).map(T.stem); if (!s.length) continue; const hit = ws.some((w, i) => s.every((x, j) => ws[i + j] === x)); if (hit) { it.usedInChat = (it.usedInChat || 0) + 1; if (clean && (it.due || 0) <= Date.now() + DAY) grade(it, 4); L.toast(`🌟 Bạn đã dùng từ "${it.word}" trong hội thoại!`, 'ok'); } }
      save();
    },
    stats() { const now = Date.now(); return { total: items.length, due: items.filter((x) => x.due <= now).length, mastered: items.filter((x) => mastery(x) === 3).length, learning: items.filter((x) => mastery(x) > 0 && mastery(x) < 3).length, fresh: items.filter((x) => !x.reps).length }; },
  };
  L.page({ id: 'vocab', group: 'learn', icon: '🗂', title: 'Ôn tập từ vựng', render(root) {
    const h = L.h; const st = V.stats();
    root.append(h('p', { class: 'lqe-lead' }, 'Lặp lại ngắt quãng (SM-2): từ bạn lưu từ Word Helper sẽ quay lại đúng lúc sắp quên. Dùng từ trong hội thoại với NPC cũng được tính là ôn tập.'));
    root.append(h('div', { class: 'lqe-kpis' }, [['Tổng số từ', st.total], ['Cần ôn hôm nay', st.due], ['Đang học', st.learning], ['Thành thạo', st.mastered]].map(([k, v]) => h('div', { class: 'lqe-kpi' }, h('b', null, v), h('span', null, k)))));
    if (!st.total) { root.append(h('div', { class: 'lqe-empty' }, 'Chưa có từ nào. Nhấp đúp vào một từ trong lời NPC hoặc dùng Word Helper (phím H), rồi bấm "💾 Lưu để ôn tập".')); return; }
    const due = V.due(20); const area = h('div', { class: 'lqe-flash' }); root.append(area);
    let i = 0;
    const show = () => {
      area.replaceChildren();
      if (i >= due.length) { area.append(h('div', { class: 'lqe-success' }, due.length ? '🎉 Xong lượt ôn hôm nay!' : 'Hôm nay chưa có từ cần ôn. Hẹn bạn lần sau!')); return; }
      const it = due[i]; const back = h('div', { class: 'lqe-back', hidden: true }, h('div', null, '🇻🇳 ', h('b', null, it.vi || '—')), it.en ? h('div', null, it.en) : null, it.example ? h('div', null, h('i', null, it.example)) : null, it.contexts?.[0] ? h('div', { class: 'lqe-muted' }, 'Gặp trong: ', it.contexts[0]) : null);
      area.append(h('div', { class: 'lqe-card' }, h('div', { class: 'lqe-word' }, it.word, it.pos ? h('small', null, ' · ' + it.pos) : null), h('small', null, `${i + 1}/${due.length} · ${MASTERY_VI[mastery(it)]}`), back,
        h('div', { class: 'lqe-actions' }, h('button', { type: 'button', onclick: () => { back.hidden = false; grades.hidden = false; } }, 'Xem nghĩa'), h('button', { type: 'button', onclick: () => { const u = new SpeechSynthesisUtterance(it.word); u.lang = 'en-US'; speechSynthesis.speak(u); } }, '🔊')),
        (grades = h('div', { class: 'lqe-actions', hidden: true }, [[1, 'Quên'], [3, 'Khó'], [4, 'Nhớ'], [5, 'Dễ']].map(([q, t]) => h('button', { type: 'button', onclick: () => { V.review(it.id, q); i++; show(); } }, t))))));
    }; let grades; show();
    root.append(h('h3', null, 'Tất cả từ đã lưu'), h('table', { class: 'lqe-table' }, h('tr', null, ['Từ', 'Nghĩa', 'Mức', 'Ôn lần tới', ''].map((x) => h('th', null, x))), V.all().slice().sort((a, b) => a.due - b.due).map((it) => h('tr', null, h('td', null, it.word), h('td', null, it.vi), h('td', null, MASTERY_VI[mastery(it)]), h('td', null, new Date(it.due).toLocaleDateString('vi-VN')), h('td', null, h('button', { type: 'button', class: 'lqe-mini', onclick: (ev) => { V.remove(it.id); ev.target.closest('tr').remove(); } }, 'Xoá'))))));
  } });
})();
