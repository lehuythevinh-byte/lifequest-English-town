/* LifeQuest V114 · Personalized Learning Path: recomputed from the Skill DNA, the mistake notebook, the vocabulary
 * queue and completed scenarios every time it is opened (it changes with real results). */
(function () {
  'use strict';
  const L = window.LQE, D = L.Difficulty;
  const SKILL_TO_CAT = { grammar: ['introduce_self', 'ordering_food', 'shopping'], vocabulary: ['describe_place', 'shopping'], reading: ['culture', 'presentation'], listening: ['directions', 'tourist_help'], speaking: ['club', 'discussion', 'share_ideas'], context: ['misunderstanding', 'appointment', 'email'], fluency: ['introduce_self', 'club'], selfcorrection: ['explain_problem', 'misunderstanding'] };
  function plan() {
    const prof = L.Profile.get(); const out = []; const done = new Set(L.Scenarios.completedIds()); const all = L.Scenarios.all();
    const level = D.effectiveLevel(prof, 'speaking'); const li = D.LEVELS.indexOf(level);
    const fits = (s) => Math.abs(D.LEVELS.indexOf(s.level) - li) <= 1;
    if (!(prof.placement || []).length) out.push({ kind: 'placement', title: 'Làm thử thách đánh giá đầu vào', why: 'Chưa có mức khởi điểm; giúp chọn bài vừa sức.', go: () => L.UI.open('placement') });
    const vs = L.Vocab.stats(); if (vs.due) out.push({ kind: 'vocab', title: `Ôn ${vs.due} từ đến hạn`, why: 'Lặp lại ngắt quãng giúp nhớ lâu.', go: () => L.UI.open('vocab') });
    const mq = L.Mistakes.suggestQuest(); if (mq && fits(mq.scenario)) out.push({ kind: 'mistake', title: `Ôn lỗi qua tình huống: ${mq.scenario.title}`, why: mq.why, go: () => { L.Mistakes.markSuggested(mq.reason.key); L.Scenarios.start(mq.scenario.id, { reason: 'learning_path' }); L.UI.close(); } });
    const known = D.SKILLS.filter((k) => prof.skills[k].n >= 3).sort((a, b) => prof.skills[a].theta - prof.skills[b].theta);
    for (const k of known.slice(0, 2)) {
      const cats = SKILL_TO_CAT[k] || []; const s = all.find((x) => cats.includes(x.category) && fits(x) && !done.has(x.id) && x.map === L.currentMap().key) || all.find((x) => cats.includes(x.category) && fits(x) && !done.has(x.id));
      if (s) out.push({ kind: 'skill', title: `Luyện ${D.SKILL_VI[k]}: ${s.title}`, why: `Kỹ năng ${D.SKILL_VI[k]} đang thấp nhất trong hồ sơ (${prof.skills[k].level}). Diễn ra ở ${L.mapName(s.map)}.`, go: () => { L.Scenarios.start(s.id, { reason: 'learning_path' }); L.UI.close(); } });
      if (k === 'speaking' || k === 'fluency') out.push({ kind: 'lab', title: 'Phòng luyện nói: nói đuổi 5 câu', why: 'Tăng phản xạ nói với câu mẫu ngắn.', go: () => L.UI.open('speaking') });
    }
    const cur = L.data('curriculum')?.maps?.[L.currentMap().key];
    const here = all.filter((s) => s.map === L.currentMap().key && fits(s) && !done.has(s.id));
    if (here[0]) out.push({ kind: 'map', title: `Tại ${cur?.name || 'bản đồ này'}: ${here[0].title}`, why: `Mục tiêu bản đồ: ${(cur?.grammarFocus || []).map((g) => g.label).join(', ')}.`, go: () => { L.Scenarios.start(here[0].id, { reason: 'learning_path' }); L.UI.close(); } });
    if (!out.length) out.push({ kind: 'explore', title: 'Trò chuyện tự do với NPC gần bạn', why: 'Hồ sơ cần thêm minh chứng để đề xuất chính xác hơn.', go: () => L.UI.close() });
    return out.slice(0, 6);
  }
  L.Path = { plan };
  L.page({ id: 'path', group: 'learn', icon: '🧭', title: 'Lộ trình của tôi', render(root) {
    const h = L.h; const items = plan();
    root.append(h('p', { class: 'lqe-lead' }, 'Lộ trình được tính lại mỗi lần mở, dựa trên hồ sơ năng lực, sổ tay lỗi, từ vựng cần ôn và tình huống đã hoàn thành.'));
    items.forEach((it, i) => root.append(h('div', { class: 'lqe-card lqe-step' }, h('b', null, `${i + 1}. ${it.title}`), h('div', { class: 'lqe-muted' }, it.why), h('button', { type: 'button', onclick: it.go }, 'Bắt đầu'))));
  } });
})();
