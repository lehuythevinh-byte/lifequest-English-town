/* LifeQuest V114 · Multi-NPC Conversation (2–4 real NPCs of the current map, separate roles, validated turns). */
(function () {
  'use strict';
  const L = window.LQE, T = L.Text, D = L.Difficulty;
  function castOptions() {
    const area = L.game.area(); const ids = new Set(area?.npcs || []); const defs = L.game.npcDefs();
    let list = defs.filter((d) => ids.has(d.id)); if (list.length < 2) list = defs.filter((d) => { try { return L.mapKeyOf(L.game.hooks()?.areaOf(d.id)) === L.currentMap().key; } catch (_) { return false; } });
    return list.slice(0, 20);
  }
  L.page({ id: 'multinpc', group: 'learn', icon: '👥', title: 'Hội thoại nhóm', render(root) {
    const h = L.h; const opts = castOptions(); const cur = L.data('curriculum')?.maps?.[L.currentMap().key] || {};
    root.append(h('p', { class: 'lqe-lead' }, 'Trò chuyện cùng lúc với 2–4 NPC của bản đồ hiện tại. Mỗi NPC giữ vai trò, kiến thức và lượt nói riêng; hệ thống chặn câu nói nhầm danh tính hoặc lặp lại.'));
    if (opts.length < 2) { root.append(h('div', { class: 'lqe-empty' }, 'Bản đồ hiện tại có ít hơn 2 NPC có thể trò chuyện. Hãy đến English Town, Minerals Town hoặc Art District.')); return; }
    const boxes = opts.map((d, i) => { const c = h('input', { type: 'checkbox', value: d.id, checked: i < 3 }); return h('label', { class: 'lqe-chip' }, c, ' ', d.name); });
    const topic = h('select', { 'aria-label': 'Chủ đề' }, [...(cur.communicative || []), 'Plan a small event together', 'Help a visitor find their way'].map((t) => h('option', { value: t }, t)));
    const log = h('div', { class: 'lqe-groupchat', 'aria-live': 'polite' }); const recent = [];
    const ta = h('textarea', { rows: 2, placeholder: 'Nói với cả nhóm (gõ hoặc dùng micro)…' }); ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }); ta.addEventListener('keyup', (e) => e.stopPropagation());
    let mode = 'typed'; const st = h('span', { class: 'lqe-mic-state' }, L.Mic.STATE_VI.IDLE);
    const mic = L.Mic.create({ onState: (s) => (st.textContent = L.Mic.STATE_VI[s]), onInterim: (t) => (ta.value = t), onReview: (t) => { ta.value = t; mode = 'voice'; }, onError: (c, m) => line('system', '🎤 ' + m) });
    const colors = ['#f6ce85', '#8fd6c8', '#c9a7ff', '#ff9f9f'];
    function line(who, text, cls = '') { const sp = opts.find((d) => d.id === who); const idx = [...root.querySelectorAll('input[type=checkbox]:checked')].findIndex((c) => c.value === who); log.append(h('div', { class: 'lqe-gline ' + cls }, h('b', { style: { color: colors[idx] || '#ddd' } }, who === 'student' ? 'Bạn' : who === 'system' ? 'ℹ' : (sp ? L.Context.firstName(sp) : who)), ': ', text)); log.scrollTop = log.scrollHeight; }
    async function send() {
      const text = ta.value.trim(); if (!text) return; ta.value = '';
      const cast = [...root.querySelectorAll('input[type=checkbox]:checked')].map((c) => opts.find((d) => d.id === c.value)).filter(Boolean).slice(0, 4);
      if (cast.length < 2) { line('system', 'Hãy chọn ít nhất 2 NPC.'); return; }
      line('student', text); recent.push({ speaker: 'student', text });
      const scr = L.Safety.screenInput(text); if (scr.level === 'block') { L.Log.safety('input', scr, { where: 'multinpc' }); line('system', L.Safety.recovery(scr.categories).vi || 'Nội dung không phù hợp.'); return; }
      if (!L.Net.aiAvailable()) {
        cast.slice(0, 2).forEach((d) => { const g = L.game.npcInfo(d.id)?.lines?.greet || [d.greeting || 'Hello!']; const t = String(Array.isArray(g) ? g[0] : g).replace(/\{p\}/g, 'friend'); line(d.id, t + ' (📴 câu soạn sẵn)', 'offline'); });
        return;
      }
      const wait = h('div', { class: 'lqe-loading' }, 'Các NPC đang suy nghĩ…'); log.append(wait);
      try {
        const lv = L.Profile?.get ? D.effectiveLevel(L.Profile.get(), 'speaking') : 'A2';
        const r = await L.Net.post('/api/v114/multi', { text: scr.redacted, inputMode: mode, topic: topic.value, recent: recent.slice(-10), cast: cast.map((d) => ({ id: d.id, name: d.name, role: L.Context.occupationOf(d), personality: L.game.npcInfo(d.id)?.traits || '', goal: topic.value, knowledgeScope: [L.Context.occupationOf(d)] })), context: { mapKey: L.currentMap().key, mapName: L.currentMap().name, knownPlaces: L.Context.areaPlaces(L.game.area()), difficulty: { level: lv, confidenceMode: L.setting('confidenceMode') } } });
        wait.remove();
        for (const t of r.data.turns) { line(t.speaker, t.line); recent.push({ speaker: t.speaker, text: t.line }); }
        if (r.data.grammarStatus === 'incorrect' && r.data.correctedSentence) line('system', `✎ Sửa tối thiểu: ${r.data.correctedSentence} ${r.data.explanation ? '· ' + r.data.explanation : ''}`, 'fix');
        if (r.codes?.length) line('system', `Bộ kiểm định đã loại bỏ câu không hợp lệ (${r.codes.join(', ')}).`, 'muted');
        L.Log?.event?.('multi_npc', { cast: cast.length, codes: r.codes, latencyMs: r.clientLatencyMs, inputMode: mode });
        mode = 'typed';
      } catch (e) { wait.remove(); line('system', `${e.messageVi || 'Lỗi AI'} (${e.code || 'E14'})`); }
    }
    root.append(h('div', { class: 'lqe-filters' }, boxes), h('label', null, 'Chủ đề: ', topic), log, ta, h('div', { class: 'lqe-actions' }, mic.supported() ? h('button', { type: 'button', onclick: () => mic.start() }, '🎤 Nói') : null, st, h('button', { type: 'button', class: 'primary', onclick: send }, 'Gửi')));
  } });
})();
