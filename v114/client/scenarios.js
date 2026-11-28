/* LifeQuest V114 · Real-life English Simulator (55 scenario groups on the existing maps), Dynamic Learning Missions,
 * Multi-Level Quests (support L1–L5) and Dynamic Branching (intent-based objectives: many correct wordings accepted). */
(function () {
  'use strict';
  const L = window.LQE, I = L.Intent;
  let st = { active: null, history: [], generated: [] };
  L.Store.kv.load('scenarios', () => ({ active: null, history: [], generated: [] })).then((v) => { st = { active: null, history: [], generated: [], ...v }; });
  const save = () => L.Store.kv.set('scenarios', st);
  const all = () => [...(L.data('scenarios')?.scenarios || []), ...(st.generated || [])];
  const byId = (id) => all().find((s) => s.id === id);
  const SUPPORT_VI = { 1: 'L1 · Câu mẫu', 2: 'L2 · Từ khoá', 3: 'L3 · Khung câu', 4: 'L4 · Tự giao tiếp', 5: 'L5 · Thử thách' };
  const CAT_VI = { directions: 'Hỏi đường', introduce_self: 'Giới thiệu bản thân', shopping: 'Mua sắm', ordering_food: 'Gọi món', culture: 'Văn hoá', club: 'Câu lạc bộ', teamwork: 'Làm việc nhóm', appointment: 'Đặt lịch hẹn', explain_problem: 'Giải thích vấn đề', discussion: 'Thảo luận', presentation: 'Thuyết trình', email: 'Viết email', tourist_help: 'Hỗ trợ du khách', describe_place: 'Miêu tả địa điểm', share_ideas: 'Trao đổi ý tưởng', misunderstanding: 'Giải quyết hiểu lầm' };
  function autoSupport(s) { const lv = L.Profile?.get ? L.Difficulty.effectiveLevel(L.Profile.get(), 'speaking') : 'A2'; const d = L.Difficulty.LEVELS.indexOf(lv) - L.Difficulty.LEVELS.indexOf(s.level); return Math.max(1, Math.min(5, 3 + d + (L.setting('confidenceMode') ? -1 : 0))); }
  const S = L.Scenarios = {
    all, byId, SUPPORT_VI, CAT_VI,
    active: () => st.active ? { scenario: byId(st.active.id), progress: st.active } : null,
    completedIds: () => st.history.filter((h) => /^completed/.test(h.result)).map((h) => h.id),
    history: () => st.history,
    start(id, opts = {}) {
      const s = byId(id); if (!s) return null;
      if (st.active) S.abandon('switched');
      const level = opts.supportLevel || (L.setting('supportLevel') === 'auto' ? autoSupport(s) : +L.setting('supportLevel') || 4);
      st.active = { id, startedAt: Date.now(), supportLevel: level, done: [], hints: 0, maxHint: 0, attempts: 0, retries: 0, reason: opts.reason || 'student_choice', difficulty: opts.difficulty || null };
      save(); L.Log?.event?.('scenario_start', { taskId: id, supportLevel: level, map: s.map, category: s.category, level: s.level });
      const where = s.npcHint ? (L.game.npcDefs().find((n) => n.id === s.npcHint)?.name || s.npcRole) : s.npcRole;
      L.toast(`🎯 ${s.title}: hãy gặp ${where} ở ${L.mapName(s.map)}.`, 'info', 6000);
      if (L.currentMap().key !== s.map) L.toast(`🧭 Tình huống này diễn ra ở ${L.mapName(s.map)}. Mở Menu (G) → Maps để di chuyển.`, 'warn', 7000);
      L.emit('scenario', st.active); return st.active;
    },
    abandon(reason = 'abandoned') { if (!st.active) return; const a = st.active; st.history.push({ id: a.id, startedAt: a.startedAt, endedAt: Date.now(), result: 'not_completed', reason, supportLevel: a.supportLevel, hints: a.hints, attempts: a.attempts, done: a.done.length }); L.Log?.event?.('scenario_end', { taskId: a.id, taskResult: 'not_completed', reason }); st.active = null; save(); L.emit('scenario', null); },
    boundTo(npc, mapKey) {
      if (!st.active || !npc) return null; const s = byId(st.active.id); if (!s || s.map !== mapKey) return null;
      if (s.npcHint && s.npcHint !== npc.id) return null;
      return { scenario: s, progress: st.active };
    },
    noteHint(npc, level) { if (!st.active) return; st.active.hints++; st.active.maxHint = Math.max(st.active.maxHint, level); save(); },
    // Authoritative local check of the objectives (Claude's suggestion is advisory only).
    evaluate(bound, text, res) {
      if (!bound || !st.active || bound.scenario.id !== st.active.id) return null;
      const a = st.active; a.attempts++;
      const newly = [];
      for (const o of bound.scenario.objectives) { if (a.done.includes(o.id)) continue; const r = I.evaluateObjective(text, o); if (r.met) { a.done.push(o.id); newly.push(o.id); } }
      if (!newly.length) a.retries++;
      let taskResult = 'in_progress', completed = false;
      if (a.done.length >= bound.scenario.objectives.length) {
        completed = true; const independent = a.maxHint <= 1 && a.supportLevel >= 4;
        taskResult = independent ? 'completed_independent' : 'completed_assisted';
        st.history.push({ id: a.id, startedAt: a.startedAt, endedAt: Date.now(), result: taskResult, supportLevel: a.supportLevel, hints: a.hints, maxHint: a.maxHint, attempts: a.attempts, done: a.done.length });
        L.Log?.event?.('scenario_end', { taskId: a.id, taskResult, supportLevel: a.supportLevel, hintCount: a.hints, attempts: a.attempts, durationSec: Math.round((Date.now() - a.startedAt) / 1000) });
        L.Profile?.outcome?.('context', { correct: true, score: independent ? 1 : 0.7, difficulty: L.Difficulty.mid(bound.scenario.level) });
        st.active = null;
      } else if (newly.length) L.Log?.event?.('objective_met', { taskId: a.id, objectives: newly });
      save(); L.emit('scenario', st.active);
      return { newly, done: completed ? bound.scenario.objectives.map((o) => o.id) : a.done.slice(), completed, taskResult, scenario: bound.scenario };
    },
    announce(chat, r) {
      for (const id of r.newly) { const o = r.scenario.objectives.find((x) => x.id === id); chat.append('quest', `✓ ${o?.descVi || o?.desc || id}`); }
      if (r.completed) chat.append('quest', r.taskResult === 'completed_independent' ? `★ Hoàn thành "${r.scenario.title}" một cách độc lập!` : `★ Hoàn thành "${r.scenario.title}" (có hỗ trợ). Lần sau thử với ít gợi ý hơn nhé!`);
    },
    onChatOpen(chat, npc) {
      const b = S.boundTo(npc, L.currentMap().key); if (!b) return;
      const s = b.scenario, sup = s.support || {}, lv = b.progress.supportLevel;
      const help = lv === 1 ? `Câu mẫu: ${sup.L1_model}` : lv === 2 ? `Từ khoá: ${(sup.L2_keywords || []).join(' · ')}` : lv === 3 ? `Khung câu: ${sup.L3_structure}` : lv === 5 ? `Thử thách: ${sup.L5_challenge}` : (sup.L4_free || 'Tự giao tiếp bằng lời của bạn.');
      setTimeout(() => { chat.logEl?.append(L.h('div', { class: 'lqe-scen-banner' }, L.h('b', null, `🎯 ${s.title}`), ` · ${SUPPORT_VI[lv]}`, L.h('div', null, s.goalVi || s.goal), L.h('div', { class: 'lqe-muted' }, help), L.h('div', { class: 'lqe-muted' }, `Mục tiêu: ${b.progress.done.length}/${s.objectives.length}`))); }, 50);
    },
    setGenerated(list) { st.generated = list; save(); },
    addGenerated(s) { st.generated = [...(st.generated || []).filter((x) => x.id !== s.id), s]; save(); },
  };
  L.page({ id: 'scenarios', group: 'learn', icon: '🌍', title: 'Tình huống thực tế', render(root) {
    const h = L.h; const cur = L.currentMap().key;
    const done = new Set(S.completedIds());
    root.append(h('p', { class: 'lqe-lead' }, `${all().length} tình huống giao tiếp gắn với các bản đồ hiện có. Mỗi tình huống có 5 mức hỗ trợ; nhiều cách nói đúng đều được công nhận.`));
    const act = S.active(); if (act?.scenario) root.append(h('div', { class: 'lqe-card lqe-active' }, h('b', null, '▶ Đang làm: ', act.scenario.title), ` · ${SUPPORT_VI[act.progress.supportLevel]} · ${act.progress.done.length}/${act.scenario.objectives.length} mục tiêu`, h('div', { class: 'lqe-actions' }, h('button', { type: 'button', onclick: () => { S.abandon(); L.UI.refresh(); } }, 'Dừng tình huống'))));
    const fMap = h('select', { 'aria-label': 'Bản đồ' }, h('option', { value: '' }, 'Tất cả bản đồ'), Object.entries(L.data('curriculum')?.maps || {}).map(([k, m]) => h('option', { value: k, selected: k === cur }, m.name)));
    const fCat = h('select', { 'aria-label': 'Chủ đề' }, h('option', { value: '' }, 'Tất cả chủ đề'), Object.entries(CAT_VI).map(([k, v]) => h('option', { value: k }, v)));
    const fLv = h('select', { 'aria-label': 'Trình độ' }, h('option', { value: '' }, 'Mọi trình độ'), ['A1', 'A2', 'B1', 'B2'].map((x) => h('option', { value: x }, x)));
    const fSup = h('select', { 'aria-label': 'Mức hỗ trợ' }, h('option', { value: 'auto' }, 'Hỗ trợ: tự động'), [1, 2, 3, 4, 5].map((x) => h('option', { value: x }, SUPPORT_VI[x])));
    const list = h('div', { class: 'lqe-grid' });
    root.append(h('div', { class: 'lqe-filters' }, fMap, fCat, fLv, fSup), list);
    const draw = () => {
      list.replaceChildren();
      const items = all().filter((s) => (!fMap.value || s.map === fMap.value) && (!fCat.value || s.category === fCat.value) && (!fLv.value || s.level === fLv.value));
      if (!items.length) list.append(h('div', { class: 'lqe-empty' }, 'Không có tình huống phù hợp bộ lọc.'));
      for (const s of items) list.append(h('div', { class: 'lqe-card lqe-scen' + (done.has(s.id) ? ' done' : '') }, h('div', { class: 'lqe-scen-top' }, h('span', { class: 'lqe-chip' }, s.level), h('span', { class: 'lqe-chip' }, CAT_VI[s.category] || s.category), s.generated ? h('span', { class: 'lqe-chip' }, 'Sinh tự động') : null, done.has(s.id) ? h('span', { class: 'lqe-chip good' }, '✓ Đã hoàn thành') : null),
        h('b', null, s.title), h('div', { class: 'lqe-muted' }, s.titleVi || ''), h('div', null, s.goalVi || s.goal), h('div', { class: 'lqe-muted' }, `${L.mapName(s.map)} · ${s.npcRole} · ${s.objectives.length} mục tiêu`),
        h('button', { type: 'button', onclick: () => { S.start(s.id, { supportLevel: fSup.value === 'auto' ? null : +fSup.value }); L.UI.close(); } }, 'Bắt đầu')));
    };
    for (const f of [fMap, fCat, fLv]) f.addEventListener('change', draw); draw();
  } });
})();
