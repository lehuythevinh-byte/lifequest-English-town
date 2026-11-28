/* LifeQuest V114 · Speaking Lab (11 modes) + Speaking Confidence Mode.
 * Spoken answers are judged on the recognised TEXT. This is not phoneme-level pronunciation scoring, and the UI says so. */
(function () {
  'use strict';
  const L = window.LQE, T = L.Text, I = L.Intent, D = L.Difficulty;
  const MODES = [
    ['free', '🗣 Nói tự do'], ['guided', '🧭 Nói có hướng dẫn'], ['shadow', '🪞 Nói đuổi (shadowing)'], ['repeat', '🔁 Nhắc lại câu'], ['vocab', '🔤 Phát âm từ vựng'], ['listen', '👂 Thử thách nghe'],
    ['roleplay', '🎭 Nhập vai'], ['story', '📖 Kể chuyện'], ['qa', '❓ Hỏi – đáp'], ['group', '👥 Hội thoại nhóm'], ['present', '🎤 Luyện thuyết trình'],
  ];
  const LIMIT = 'Đánh giá dựa trên văn bản mà trình duyệt nhận diện được, không phải chấm phát âm theo âm vị. Nếu máy nghe sai, bấm "Máy nghe sai" để không bị tính.';
  const level = () => (L.Profile?.get ? D.effectiveLevel(L.Profile.get(), 'speaking') : 'A2');
  const conf = () => !!L.setting('confidenceMode');
  const mapCur = () => L.data('curriculum')?.maps?.[L.currentMap().key] || {};
  const scenOnMap = () => L.Scenarios.all().filter((s) => s.map === L.currentMap().key);
  const sentencesOf = (txt) => T.sentences(txt).filter((s) => T.words(s).length >= 3);
  function pool(kind) {
    const lv = level(); const easy = conf() || ['A1', 'A2'].includes(lv);
    let list = [...(mapCur().modelSentences || []), ...scenOnMap().flatMap((s) => sentencesOf(s.support?.L1_model || ''))];
    if (easy) list = list.filter((s) => T.words(s).length <= 10); if (!list.length) list = mapCur().modelSentences || ['Could you help me, please?'];
    return list;
  }
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];
  function portrait(npc) {
    const cv = L.h('canvas', { width: 72, height: 72, class: 'lqe-portrait', 'aria-hidden': 'true' }); const g = cv.getContext('2d');
    g.fillStyle = '#26324a'; g.fillRect(0, 0, 72, 72);
    try { const sc = L.game.scene(); const key = npc && `ch_${npc.id}_down_0`; if (sc?.textures?.exists(key)) { const img = sc.textures.get(key).getSourceImage(); g.imageSmoothingEnabled = false; const s = Math.min(72 / img.width, 72 / img.height); g.drawImage(img, (72 - img.width * s) / 2, (72 - img.height * s) / 2, img.width * s, img.height * s); return cv; } } catch (_) {}
    g.fillStyle = '#f6ce85'; g.font = 'bold 30px monospace'; g.textAlign = 'center'; g.fillText((npc?.name || 'Coach')[0], 36, 48); return cv;
  }
  function say(text, rateMul = 1) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = D.params(level(), { confidenceMode: conf() }).ttsRate * rateMul; speechSynthesis.speak(u); } catch (_) {} }
  async function coach(text, mode, extra = {}) {
    if (!L.Net.aiAvailable()) return { data: L.Validator.fallbackResponse({ studentText: text, inputMode: mode }, 'offline'), offline: true };
    const ctx = { mapKey: L.currentMap().key, mapName: L.currentMap().name, npc: { id: 'coach', name: 'Coach Ara', occupation: 'speaking coach', role: 'friendly speaking coach in the Speaking Lab', personality: 'warm, patient, precise', knowledgeScope: ['English speaking practice', 'pronunciation tips', ...(mapCur().communicative || []).slice(0, 2)] }, quest: { text: extra.task || '', objectives: [] }, difficulty: { level: level(), confidenceMode: conf() }, learningObjectives: (mapCur().grammarFocus || []).map((g) => g.label), recent: extra.recent || [], knownPlaces: L.Context.areaPlaces(L.game.area()) };
    try { const r = await L.Net.post('/api/v114/converse', { text, inputMode: mode, context: ctx }, { timeoutMs: 30000 }); return { data: r.data, res: r }; }
    catch (e) { return { data: L.Validator.fallbackResponse({ studentText: text, inputMode: mode }, 'error'), offline: true, error: e }; }
  }
  function alignView(target, said) {
    const a = T.align(target, said); const wrap = L.h('div', { class: 'lqe-align' });
    for (const t of a.tokens) wrap.append(L.h('span', { class: 'lqe-tok ' + t.status, title: t.status === 'different' ? `nghe thành "${t.said}"` : t.status === 'extra' ? 'từ thêm' : '' }, t.target || `+${t.said}`), ' ');
    return { el: wrap, ratio: a.ratio, matched: a.matched, total: a.total };
  }
  L.page({ id: 'speaking', group: 'learn', icon: '🎙', title: 'Phòng luyện nói', render(root) {
    const h = L.h; let mode = 'shadow'; let target = ''; let mic = null; let lastMode = 'typed'; let raw = ''; const recent = [];
    const tabs = h('div', { class: 'lqe-tabs', role: 'tablist' }, MODES.map(([k, t]) => h('button', { type: 'button', role: 'tab', 'data-k': k, onclick: () => { mode = k; draw(); } }, t)));
    const rate = h('input', { type: 'range', min: 0.6, max: 1.3, step: 0.05, value: 1, 'aria-label': 'Tốc độ giọng đọc' });
    const subs = h('input', { type: 'checkbox', checked: L.setting('subtitles') }); subs.addEventListener('change', () => L.setting('subtitles', subs.checked));
    const confBox = h('input', { type: 'checkbox', checked: conf() }); confBox.addEventListener('change', () => { L.setting('confidenceMode', confBox.checked); draw(); });
    const body = h('div', { class: 'lqe-lab' });
    root.append(h('p', { class: 'lqe-lead' }, LIMIT), h('div', { class: 'lqe-filters' }, h('label', null, '🐢 Tốc độ ', rate), h('label', null, subs, ' Phụ đề'), h('label', null, confBox, ' Chế độ tự tin')), tabs, body);
    const npc = L.game.chat()?.npc || null;
    function shell(line, show = true) {
      const lineEl = h('div', { class: 'lqe-npcline' }, show && L.setting('subtitles') ? line : h('i', { class: 'lqe-muted' }, '(phụ đề đang ẩn)'));
      return h('div', { class: 'lqe-lab-top' }, portrait(npc), h('div', null, h('b', null, npc ? L.Context.firstName(npc) : 'Coach Ara'), lineEl, line ? h('button', { type: 'button', onclick: () => say(line, +rate.value) }, '🔊 Nghe') : null));
    }
    function answerBox(onSubmit, opts = {}) {
      const ta = h('textarea', { rows: opts.rows || 2, placeholder: 'Bấm 🎤 để nói, hoặc gõ chữ…', 'aria-label': 'Câu trả lời' }); ta.addEventListener('keydown', (e) => e.stopPropagation()); ta.addEventListener('keyup', (e) => e.stopPropagation());
      const st = h('span', { class: 'lqe-mic-state' }, L.Mic.STATE_VI.IDLE); const fb = h('div', { class: 'lqe-feedback', 'aria-live': 'polite' });
      let flagged = false; lastMode = 'typed'; raw = '';
      mic?.cancel(); mic = L.Mic.create({ onState: (s) => (st.textContent = L.Mic.STATE_VI[s] || s), onInterim: (t) => (ta.value = opts.append ? (ta.dataset.base || '') + ' ' + t : t), onReview: (t) => { ta.value = opts.append ? ((ta.dataset.base || '') + ' ' + t).trim() : t; ta.dataset.base = ta.value; raw = ta.value; lastMode = 'voice'; L.emit('mic-transcript', { words: T.words(t).length }); }, onError: (c, m) => (fb.textContent = '🎤 ' + m) });
      const box = h('div', { class: 'lqe-answer' }, ta, h('div', { class: 'lqe-actions' }, mic.supported() ? h('button', { type: 'button', onclick: () => mic.start() }, '🎤 Nói') : h('span', { class: 'lqe-muted' }, 'Trình duyệt không hỗ trợ micro; hãy gõ chữ.'), st,
        h('button', { type: 'button', class: 'primary', onclick: () => { const v = ta.value.trim(); if (!v) return; onSubmit(v, { mode: lastMode, edited: lastMode === 'voice' && T.cmp(raw) !== T.cmp(v), flagged }, fb); } }, 'Kiểm tra'),
        h('button', { type: 'button', title: 'Máy nhận diện sai câu tôi nói', onclick: () => { flagged = true; L.Log?.event?.('asr_flag', { code: 'E13', where: 'speaking_lab' }); fb.textContent = '🎤 Đã ghi nhận lỗi nhận diện. Hãy sửa chữ hoặc nói lại; lượt này không bị tính.'; } }, '⚠ Máy nghe sai'),
        h('button', { type: 'button', onclick: () => { ta.value = ''; ta.dataset.base = ''; mic.cancel(); } }, '↻ Làm lại')), fb);
      return box;
    }
    const scoreText = (r) => (L.setting('scoring') && !conf() ? ` (${Math.round(r * 100)}%)` : '');
    const encourage = (matched, total) => (matched === total ? '🌟 Bạn nói đủ tất cả các từ!' : `👍 Bạn đã nói được ${matched}/${total} từ. Thử lại phần còn thiếu nhé.`);
    function outcome(skill, s, meta) { if (meta.flagged) return; L.Profile.outcome(skill, { score: s, difficulty: D.mid(level()) }); L.Log?.event?.('speaking_lab', { mode, score: +s.toFixed(2), inputMode: meta.mode }); }
    function draw() {
      tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.k === mode)));
      body.replaceChildren(); mic?.cancel();
      if (mode === 'shadow' || mode === 'repeat') {
        target = rnd(pool()); const hide = mode === 'repeat';
        const top = shell(target, !hide); body.append(h('p', { class: 'lqe-muted' }, hide ? 'Nghe câu (chữ bị ẩn), rồi nói lại từ trí nhớ.' : 'Nghe NPC nói rồi nói đuổi theo, càng giống càng tốt.'), top, answerBox((v, m, fb) => { const a = alignView(target, v); fb.replaceChildren(h('div', null, encourage(a.matched, a.total) + scoreText(a.ratio)), a.el, hide ? h('div', { class: 'lqe-muted' }, 'Câu gốc: ', target) : null, h('small', { class: 'lqe-muted' }, LIMIT)); outcome('speaking', a.ratio, m); }), h('button', { type: 'button', onclick: draw }, '➡ Câu khác'));
        setTimeout(() => say(target, +rate.value), 300);
      } else if (mode === 'vocab') {
        const words = [...L.Vocab.due(10).map((v) => v.word), ...(mapCur().vocabulary || [])]; target = rnd(words.length ? words : ['library']);
        body.append(shell(target), answerBox((v, m, fb) => { const ok = T.align(target, v).ratio >= 0.99; fb.replaceChildren(h('div', null, ok ? '✓ Máy nhận diện đúng từ này.' : `Máy nghe thành: "${v}". Nghe lại và thử chậm hơn nhé.`), h('small', { class: 'lqe-muted' }, LIMIT)); outcome('speaking', ok ? 1 : 0.4, m); }), h('button', { type: 'button', onclick: draw }, '➡ Từ khác'));
      } else if (mode === 'listen') {
        const items = (L.data('placement_bank')?.items || []).filter((x) => x.type === 'listen_mcq' && (conf() ? ['A1', 'A2'].includes(x.level) : true));
        const it = rnd(items); const fb = h('div', { class: 'lqe-feedback' });
        body.append(shell('', false), h('p', null, it.prompt), h('button', { type: 'button', class: 'primary', onclick: () => say(it.audio, +rate.value) }, '🔊 Nghe'), h('div', { class: 'lqe-options' }, it.options.map((o, i) => h('button', { type: 'button', onclick: () => { const ok = i === it.answer; fb.replaceChildren(h('div', null, ok ? '✓ Chính xác!' : '✗ Chưa đúng.'), h('div', { class: 'lqe-muted' }, 'Lời thoại: ', it.audio), it.explainVi ? h('div', { class: 'lqe-muted' }, it.explainVi) : null); L.Profile.outcome('listening', { correct: ok, difficulty: it.difficulty }); L.Log?.event?.('speaking_lab', { mode, score: ok ? 1 : 0 }); } }, o))), fb, h('button', { type: 'button', onclick: draw }, '➡ Bài khác'));
      } else if (mode === 'guided') {
        const s = rnd(scenOnMap().length ? scenOnMap() : L.Scenarios.all()); const o = s.objectives[0];
        body.append(shell(s.npcOpening), h('div', { class: 'lqe-card' }, h('b', null, s.title), h('div', null, '🎯 ', o.descVi || o.desc), h('div', null, '🔑 ', (s.support?.L2_keywords || []).join(' · ')), h('div', null, '🧩 ', s.support?.L3_structure || '')),
          answerBox(async (v, m, fb) => { const r = I.evaluateObjective(v, o); const g = L.Grammar.check(v, { mode: m.mode }); fb.replaceChildren(h('div', null, r.met ? '✓ Bạn đã hoàn thành ý giao tiếp!' : `Gần được rồi. Còn thiếu ý: ${r.missing.map((i) => (o.intents[i] || [])[0]).join(', ')}`), g.status === 'incorrect' ? h('div', null, '✎ ', g.corrected, h('div', { class: 'lqe-muted' }, g.errors.map((e) => e.explanationVi).join(' · '))) : null); outcome('speaking', r.met ? 1 : 0.4, m); }), h('button', { type: 'button', onclick: draw }, '➡ Tình huống khác'));
      } else if (mode === 'free' || mode === 'qa' || mode === 'story') {
        const cur = mapCur(); const topic = mode === 'story' ? rnd(['Tell a short story about something that happened to you last weekend.', 'Describe what people were doing in the village 70 years ago, using was/were + -ing.', 'Tell what you were doing when the bell rang this morning.']) : mode === 'qa' ? rnd((L.data('placement_bank')?.items || []).filter((x) => x.skill === 'fluency').map((x) => x.prompt)) : `Talk about this: ${rnd(cur.communicative || ['your favourite place in town'])}.`;
        body.append(shell(topic), answerBox(async (v, m, fb) => {
          fb.replaceChildren(h('div', { class: 'lqe-loading' }, 'Đang nhận xét…'));
          const r = await coach(v, m.mode, { task: topic, recent }); recent.push({ role: 'student', text: v }, { role: 'npc', text: r.data.npcReply || '' });
          const d = r.data; const words = T.words(v).length; const sents = T.sentences(v).length;
          const parts = [h('div', null, r.offline ? '📴 Nhận xét ngoại tuyến (bộ quy tắc, không phải AI).' : '💬 ' + d.npcReply)];
          if (mode === 'story') parts.push(h('div', null, `Số câu: ${sents} · Dùng quá khứ: ${I.hasStructure(v, 'past_simple') ? '✓' : '✗'} · Quá khứ tiếp diễn: ${I.hasStructure(v, 'past_continuous') ? '✓' : '—'}`));
          if (d.grammarStatus === 'incorrect' && d.correctedSentence) parts.push(h('div', null, '✎ ', h('b', null, d.correctedSentence), h('div', { class: 'lqe-muted' }, (d.errors || []).map((e) => e.explanationVi).join(' · '))));
          else if (d.grammarStatus === 'correct') parts.push(h('div', null, '✓ Câu đúng ngữ pháp.'));
          parts.push(h('small', { class: 'lqe-muted' }, `${words} từ. ${LIMIT}`));
          fb.replaceChildren(...parts); outcome(mode === 'qa' ? 'fluency' : 'speaking', words >= (mode === 'story' ? 20 : 5) ? 1 : 0.6, m);
        }, { rows: mode === 'story' ? 5 : 3 }), h('button', { type: 'button', onclick: draw }, '➡ Chủ đề khác'));
      } else if (mode === 'present') {
        const topic = rnd([`Present your favourite place in ${L.currentMap().name}.`, 'Present an idea to make the town greener.', 'Present a piece of art you like and say why.']);
        body.append(shell(topic), h('div', { class: 'lqe-card' }, h('b', null, 'Dàn ý gợi ý: '), 'Mở đầu → Ý 1 (First, …) → Ý 2 (Second / Also, …) → Kết luận (In conclusion, …). Bấm 🎤 nhiều lần để nói từng phần; các phần được nối lại.'),
          answerBox(async (v, m, fb) => {
            const words = T.words(v).length; const conn = ['first', 'second', 'then', 'next', 'also', 'finally', 'in conclusion', 'because', 'for example', 'so'].filter((c) => T.phraseIn(v, c));
            fb.replaceChildren(h('div', { class: 'lqe-loading' }, 'Đang nhận xét…'));
            const r = await coach(v, m.mode, { task: 'Give feedback on a short presentation: structure, clarity, one improvement. ' + topic });
            fb.replaceChildren(h('div', null, `Độ dài: ${words} từ · Từ nối: ${conn.join(', ') || 'chưa có'} · Có kết luận: ${conn.includes('in conclusion') || conn.includes('finally') ? '✓' : '✗'}`), h('div', null, r.offline ? '📴 Nhận xét ngoại tuyến.' : '💬 ' + r.data.npcReply), r.data.correctedSentence && r.data.grammarStatus === 'incorrect' ? h('div', null, '✎ ', r.data.correctedSentence) : null, h('small', { class: 'lqe-muted' }, LIMIT));
            outcome('speaking', Math.min(1, words / 60) * (conn.length >= 2 ? 1 : 0.8), m);
          }, { rows: 6, append: true }));
      } else if (mode === 'roleplay') {
        const list = scenOnMap(); body.append(h('p', null, 'Chọn một tình huống trên bản đồ hiện tại, sau đó đến gặp NPC trong game để nhập vai.'), h('div', { class: 'lqe-grid' }, list.map((s) => h('div', { class: 'lqe-card' }, h('b', null, s.title), h('div', { class: 'lqe-muted' }, s.npcRole), h('button', { type: 'button', onclick: () => { L.Scenarios.start(s.id); L.UI.close(); } }, 'Nhập vai')))));
      } else if (mode === 'group') { body.append(h('p', null, 'Hội thoại nhóm với 2–4 NPC.'), h('button', { type: 'button', class: 'primary', onclick: () => L.UI.open('multinpc') }, 'Mở hội thoại nhóm')); }
    }
    draw();
  } });
})();
