/* LifeQuest V114 · Adaptive Hint System (5 levels: goal → keywords → grammar frame → partial sentence → full model).
 * Support only rises when the learner asks (or says "I don't know"); hint use is logged to separate independent
 * from assisted completion. */
(function () {
  'use strict';
  const L = window.LQE;
  const levels = new Map(); // npcId → current hint level shown
  const LABEL = ['', 'Mục tiêu', 'Từ khoá', 'Ngữ pháp', 'Một phần câu', 'Câu mẫu đầy đủ'];
  function hintFor(chat, npc, level) {
    const scen = L.Scenarios?.boundTo?.(npc, L.currentMap().key);
    if (scen) {
      const s = scen.scenario, sup = s.support || {}; const next = s.objectives.find((o) => !scen.progress.done.includes(o.id)) || s.objectives[0];
      const model = String(sup.L1_model || '');
      return [null, `🎯 ${next.descVi || next.desc}`, `🔑 ${(sup.L2_keywords || s.vocab || []).join(' · ')}`, `🧩 ${sup.L3_structure || (s.grammarFocus || []).join(', ')}`, `✏ ${model.split(/\s+/).slice(0, Math.max(3, Math.ceil(model.split(/\s+/).length / 2))).join(' ')} …`, `📣 ${model}`][level];
    }
    const g = npc?.goal || {}; const map = L.data('curriculum')?.maps?.[L.currentMap().key] || {};
    const kw = (g.text || '').match(/\b[a-z]{4,}\b/gi)?.slice(0, 5) || [];
    const frame = map.grammarFocus?.[0]?.example || 'Could you tell me …?';
    const model = map.modelSentences?.[0] || frame;
    return [null, `🎯 ${g.text || 'Trò chuyện tự nhiên với NPC.'}`, `🔑 ${kw.join(' · ') || (map.vocabulary || []).slice(0, 5).join(' · ')}`, `🧩 ${map.grammarFocus?.map((x) => x.label).join(', ') || ''} — ví dụ: ${frame}`, `✏ ${model.split(/\s+/).slice(0, 4).join(' ')} …`, `📣 ${model}`][level];
  }
  const H = L.Hints = {
    LABEL,
    levelFor: (npcId) => levels.get(npcId) || 0,
    reset: (npcId) => levels.delete(npcId),
    escalate(npcId, meta) { const chat = L.game.chat(); if (!chat?.npc || chat.npc.id !== npcId) return; H.show(chat, Math.min(5, H.levelFor(npcId) + 1)); },
    show(chat, level) {
      const npc = chat.npc; if (!npc) return; levels.set(npc.id, level);
      const text = hintFor(chat, npc, level); if (!text) return;
      chat.logEl.append(L.h('div', { class: 'lqe-hint', role: 'note' }, h2(`💡 Gợi ý ${level}/5 · ${LABEL[level]}`), text));
      chat.logEl.scrollTop = chat.logEl.scrollHeight;
      L.Scenarios?.noteHint?.(npc, level); L.Log?.event?.('hint', { level, npcId: npc.id }); H.refresh(chat);
    },
    attach(chat, npc) {
      levels.set(npc.id, 0);
      let btn = chat.root.querySelector('#lqe-hint-btn');
      if (!btn) {
        btn = L.h('button', { type: 'button', id: 'lqe-hint-btn', class: 'lqe-hint-btn', title: 'Xin gợi ý (tăng dần 5 mức)' }, '💡 Gợi ý');
        btn.addEventListener('click', (e) => { e.stopPropagation(); const c = L.game.chat(); if (c?.npc) H.show(c, Math.min(5, H.levelFor(c.npc.id) + 1)); c?.input?.focus(); });
        const host = chat.root.querySelector('#npc-suggest')?.parentElement || chat.root.querySelector('.lq771-mission') || chat.root;
        host.append(btn);
      }
      H.refresh(chat);
    },
    refresh(chat) { const b = chat?.root?.querySelector('#lqe-hint-btn'); if (b && chat.npc) { const l = H.levelFor(chat.npc.id); b.textContent = l ? `💡 Gợi ý (${l}/5)` : '💡 Gợi ý'; b.disabled = l >= 5; } },
  };
  function h2(t) { return L.h('b', null, t, ' '); }
})();
