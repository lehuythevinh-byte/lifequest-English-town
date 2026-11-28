/* LifeQuest V114 · Contextual Word Helper 2.0. Meaning that fits the sentence first, then other senses.
 * Online: Claude via /api/v114/word. Offline: the local dictionary with cue-based sense selection, clearly labelled. */
(function () {
  'use strict';
  const L = window.LQE, T = L.Text;
  const dict = () => L.data('dictionary')?.entries || {};
  function findEntry(word) {
    const d = dict(); const w = T.norm(word).replace(/[^a-z' -]/g, '').trim(); if (!w) return null;
    if (d[w]) return { key: w, e: d[w] };
    const f = L.Lexicon.form.get(w); if (f && d[f.base]) return { key: f.base, e: d[f.base] };
    const s = T.stem(w); if (d[s]) return { key: s, e: d[s] };
    for (const k of Object.keys(d)) if (T.stem(k) === s) return { key: k, e: d[k] };
    return null;
  }
  // Offline sense choice: cue words near the target count double; ties keep dictionary order.
  const chooseSense = (entry, word, sentence) => L.WordSense.choose(entry, word, sentence);
  function offlineLookup(word, sentence) {
    const f = findEntry(word);
    if (!f) return { found: false, headword: word, source: 'offline' };
    const { sense, score, ranked } = chooseSense(f.e, word, sentence);
    return { found: true, source: 'offline', headword: f.key, pos: sense.pos, senseKey: sense.key, contextMeaningVi: sense.vi, contextMeaningEn: sense.en, whyThisSense: score ? 'Chọn theo các từ gợi ý xuất hiện trong câu (từ điển ngoại tuyến).' : (f.e.senses.length > 1 ? 'Không có từ gợi ý rõ ràng; đây là nghĩa phổ biến nhất. Hãy kiểm tra các nghĩa khác bên dưới.' : ''), otherSenses: ranked.filter((s) => s !== sense).slice(0, 3).map((s) => ({ pos: s.pos, vi: s.vi, en: s.en })), example: sense.example, collocations: f.e.collocations || [], register: sense.register || 'neutral', nuance: '', commonMistakes: f.e.mistakes || [], related: f.e.related || [], confidence: score ? 0.7 : 0.4, level: f.e.level };
  }
  function pickTarget(text) {
    const ws = T.words(text); if (ws.length <= 4) return { word: text.trim(), sentence: '' };
    const d = dict(); const multi = ws.find((w) => d[w]?.senses?.length > 1);
    const longest = [...ws].filter((w) => !T.STOP.has(w)).sort((a, b) => b.length - a.length)[0];
    return { word: multi || longest || ws[0], sentence: text };
  }
  function contextFromChat(word) {
    const chat = L.game.chat(); const h = chat?.history || []; const s = T.stem(T.words(word)[0] || '');
    for (let i = h.length - 1; i >= 0; i--) if (T.words(h[i].text).some((x) => T.stem(x) === s)) return h[i].text;
    return '';
  }
  async function lookup(word, sentence) {
    const t0 = performance.now(); const cur = L.currentMap();
    if (L.Net.aiAvailable()) {
      try {
        const r = await L.Net.post('/api/v114/word', { word, sentence, level: L.Profile?.get ? L.Difficulty.effectiveLevel(L.Profile.get(), 'vocabulary') : 'A2', mapName: cur.name }, { timeoutMs: 20000 });
        return { ...r.data, source: 'claude', checks: r.checks, latencyMs: Math.round(performance.now() - t0), sentence };
      } catch (e) { const off = offlineLookup(word, sentence); off.notice = `${e.messageVi || 'AI lỗi'} (mã ${e.code || 'E14'}) → dùng từ điển ngoại tuyến.`; off.sentence = sentence; return off; }
    }
    const off = offlineLookup(word, sentence); off.sentence = sentence; off.notice = L.Net.state === 'disabled' ? 'AI chưa bật trên máy chủ → từ điển ngoại tuyến.' : 'Đang ngoại tuyến → từ điển ngoại tuyến.'; return off;
  }
  // Called by the game's word helper (chat "?word" and the H panel). Returns the game's card shape + V114 data.
  async function legacyExplain(_provider, text) {
    let { word, sentence } = pickTarget(String(text || ''));
    if (!sentence) sentence = contextFromChat(word);
    const r = await lookup(word, sentence);
    L.emit('word-lookup', { word, source: r.source });
    L.Log?.event?.('word_lookup', { source: r.source, found: r.found !== false });
    if (r.found === false) return { term: word, meaning: 'Chưa có trong từ điển ngoại tuyến.', vi: '', example: '', notes: 'Khi AI kết nối lại, bạn có thể tra từ này với Claude.', __v114: r };
    return { term: r.headword || word, meaning: r.contextMeaningEn, vi: r.contextMeaningVi, example: r.example, notes: r.whyThisSense || '', __v114: r };
  }
  function card(e) {
    const r = e.__v114; const h = L.h;
    const box = h('div', { class: 'wcard lqe-wcard' });
    const speak = h('button', { type: 'button', class: 'speaker-btn', title: 'Nghe phát âm (giọng đọc của trình duyệt)', onclick: (ev) => { ev.stopPropagation(); try { L.game.hooks()?.speech?.speak(r.headword || e.term); } catch (_) { const u = new SpeechSynthesisUtterance(r.headword || e.term); u.lang = 'en-US'; speechSynthesis.speak(u); } } }, '🔊');
    box.append(h('div', { class: 'wterm' }, r.headword || e.term, r.pos ? h('span', { class: 'lqe-pos' }, ` · ${r.pos}`) : null, speak, h('span', { class: 'lqe-badge ' + (r.source === 'claude' ? 'lqe-claude' : 'lqe-offline') }, r.source === 'claude' ? 'Claude Haiku 4.5' : '📴 Từ điển ngoại tuyến')));
    if (r.notice) box.append(h('div', { class: 'lqe-note' }, r.notice));
    if (r.found === false) { box.append(h('div', { class: 'wmean' }, e.meaning), h('div', { class: 'wnote' }, e.notes)); return box; }
    if (r.sentence) box.append(h('div', { class: 'lqe-ctx' }, 'Trong câu: ', h('i', null, r.sentence)));
    box.append(h('div', { class: 'wvi' }, '🇻🇳 ', h('b', null, r.contextMeaningVi || '')), h('div', { class: 'wmean' }, r.contextMeaningEn || ''));
    if (r.whyThisSense) box.append(h('div', { class: 'wnote' }, '🔎 ', r.whyThisSense));
    if (r.otherSenses?.length) box.append(h('details', { class: 'lqe-senses' }, h('summary', null, `Nghĩa khác (${r.otherSenses.length})`), r.otherSenses.map((s) => h('div', null, `${s.pos ? s.pos + ' · ' : ''}${s.vi} — ${s.en}`))));
    if (r.example) box.append(h('div', { class: 'wex' }, 'e.g. ', r.example));
    if (r.collocations?.length) box.append(h('div', { class: 'wnote' }, 'Kết hợp từ: ', r.collocations.join(' · ')));
    if (r.register && r.register !== 'neutral') box.append(h('div', { class: 'wnote' }, 'Sắc thái: ', r.register === 'formal' ? 'trang trọng' : 'thân mật'));
    if (r.nuance) box.append(h('div', { class: 'wnote' }, '💬 ', r.nuance));
    if (r.commonMistakes?.length) box.append(h('div', { class: 'wnote' }, '⚠ Lỗi hay gặp: ', r.commonMistakes.join(' · ')));
    if (r.related?.length) box.append(h('div', { class: 'wnote' }, 'Từ liên quan: ', r.related.join(', ')));
    const save = h('button', { type: 'button', class: 'lqe-mini' }, '💾 Lưu để ôn tập');
    save.addEventListener('click', (ev) => { ev.stopPropagation(); L.Vocab?.add?.({ word: r.headword || e.term, vi: r.contextMeaningVi, en: r.contextMeaningEn, pos: r.pos, example: r.example, collocations: r.collocations, mistakes: r.commonMistakes, related: r.related, contextSentence: r.sentence, senseKey: r.senseKey || '', mapKey: L.currentMap().key, source: r.source }); save.disabled = true; save.textContent = '✓ Đã lưu vào ôn tập'; });
    const bad = h('button', { type: 'button', class: 'lqe-mini', title: 'Báo nghĩa sai (E15)' }, '⚑ Nghĩa sai?');
    bad.addEventListener('click', (ev) => { ev.stopPropagation(); L.Log.report({ reason: 'wrong_knowledge', code: 'E15', note: `word=${r.headword}`, studentText: r.sentence, npcReply: `${r.contextMeaningVi} / ${r.contextMeaningEn}`, source: r.source }); bad.disabled = true; bad.textContent = '✓ Đã báo'; });
    box.append(h('div', { class: 'lqe-actions' }, save, bad));
    return box;
  }
  // Double-click any word in an NPC line to look it up in context.
  document.addEventListener('dblclick', async (ev) => {
    const msg = ev.target?.closest?.('#chat .log .npc'); if (!msg) return;
    const sel = String(window.getSelection?.() || '').trim(); if (!sel || sel.split(/\s+/).length > 3 || !/[a-z]/i.test(sel)) return;
    const sentence = msg.querySelector('span:not(.lqe-badge):not(.lq77-mood)')?.textContent || msg.textContent;
    const wait = L.h('div', { class: 'npc lq771-thinking' }, `📖 Đang tra "${sel}"…`); msg.after(wait);
    const r = await lookup(sel, sentence);
    const e = { term: r.headword || sel, meaning: r.contextMeaningEn, vi: r.contextMeaningVi, example: r.example, notes: r.whyThisSense, __v114: r };
    wait.replaceWith(card(e));
  });
  L.WordHelper = { legacyExplain, lookup, offlineLookup, chooseSense, card, findEntry };
})();
