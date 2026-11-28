/* LifeQuest V114 · Intelligent Placement Test as an RPG quest ("The Guild Trial").
 * 160-item bank, 8 skills, 12–20 adaptive items; difficulty rises after correct answers and falls after mistakes.
 * Slow answers are never penalised; a misrecognised spoken answer can be flagged and is then excluded.
 * The result is a CEFR-referenced learning level, not an official CEFR certificate. */
(function () {
  'use strict';
  const L = window.LQE, D = L.Difficulty, T = L.Text, I = L.Intent;
  const bank = () => L.data('placement_bank')?.items || [];
  function newState(kind) { return { kind, startedAt: Date.now(), asked: [], skills: Object.fromEntries(D.SKILLS.map((k) => [k, D.newSkill(D.mid('A2'))])), global: D.mid('A2'), gn: 0 }; }
  function pick(st) {
    const asked = new Set(st.asked.map((a) => a.id)); const counts = {}; for (const a of st.asked) counts[a.skill] = (counts[a.skill] || 0) + 1;
    const min = Math.min(...D.SKILLS.map((k) => counts[k] || 0)); const pool = D.SKILLS.filter((k) => (counts[k] || 0) === min);
    const skill = pool[(st.asked.length * 7) % pool.length]; const sk = st.skills[skill];
    const target = sk.n ? 0.5 * sk.theta + 0.5 * st.global : st.global;
    const c = bank().filter((it) => it.skill === skill && !asked.has(it.id)).sort((a, b) => Math.abs(a.difficulty - target) - Math.abs(b.difficulty - target));
    return c[0] || bank().find((it) => !asked.has(it.id)) || null;
  }
  const done = (st) => { const n = st.asked.filter((a) => !a.excluded).length; if (n >= 20 || st.asked.length >= 24) return true; if (n < 12) return false; const recent = st.asked.slice(-4).filter((a) => !a.excluded); return n >= 16 || (recent.length === 4 && recent.every((a) => a.score >= 0.8) && st.global > 1.2) || (recent.length === 4 && recent.every((a) => a.score <= 0.2) && st.global < -1.4); };
  function score(it, answer, meta = {}) {
    if (it.type === 'mcq' || it.type === 'listen_mcq') return answer === it.answer ? 1 : 0;
    if (it.type === 'fix' || it.type === 'order') { const a = T.cmp(answer); const ok = (it.accept?.exact || []).map(T.cmp); if (ok.includes(a)) return 1; if (it.type === 'fix' && ok.some((x) => T.lev(T.words(x), T.words(a)) <= 1)) return 0.5; return 0; }
    if (it.type === 'speak') {
      const groups = it.accept?.all || []; const m = I.matchGroups(answer, groups); const r = groups.length ? m.matched.length / groups.length : 1;
      const words = T.words(answer).length; let s = r * (words >= (it.accept?.minWords || 3) ? 1 : 0.7);
      if (meta.mode !== 'voice' || meta.edited) { const g = L.Grammar.check(answer); s -= Math.min(0.3, 0.15 * g.errors.filter((e) => e.confidence >= 0.9 && e.type !== 'punctuation').length); }
      return Math.max(0, Math.min(1, +s.toFixed(2)));
    }
    return 0;
  }
  function record(st, it, s, extra) {
    const entry = { id: it.id, skill: it.skill, level: it.level, difficulty: it.difficulty, score: s, ...extra }; st.asked.push(entry);
    if (entry.excluded) return entry;
    D.update(st.skills[it.skill], { score: s, difficulty: it.difficulty, hintLevel: entry.hint ? 2 : 0 });
    const K = 0.5 / Math.sqrt(1 + st.gn / 8); const p = D.prob(st.global, it.difficulty); const credit = D.credit({ score: s, hintLevel: entry.hint ? 2 : 0 });
    st.global = Math.max(-2.8, Math.min(2.8, st.global + K * (credit - p))); st.gn++;
    return entry;
  }
  function result(st) {
    const skills = {}; let wsum = 0, tsum = 0;
    for (const k of D.SKILLS) { const s = st.skills[k]; skills[k] = { theta: s.theta, level: D.levelFromTheta(s.theta), n: s.n, confidence: s.n >= 3 ? 'medium' : s.n >= 1 ? 'low' : 'none' }; if (s.n) { wsum += s.n; tsum += s.theta * s.n; } }
    const theta = wsum ? 0.5 * (tsum / wsum) + 0.5 * st.global : st.global;
    return { kind: st.kind, overall: D.levelFromTheta(theta), theta, skills, items: st.asked.filter((a) => !a.excluded).length, excluded: st.asked.filter((a) => a.excluded).length, durationSec: Math.round((Date.now() - st.startedAt) / 1000) };
  }
  function speakText(text, level) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'en-US'; u.rate = { A1: 0.8, A2: 0.88, B1: 0.95, B2: 1, C1: 1.05 }[level] || 0.95; speechSynthesis.speak(u); } catch (_) {} }
  L.Placement = { pick, score, record, result, newState, done };
  L.page({ id: 'placement', group: 'learn', icon: '⚔', title: 'Thử thách Hội (đánh giá đầu vào)', render(root) {
    const h = L.h; let st = null; let it = null; let t0 = 0; let hinted = false; let mic = null;
    const stage = h('div', { class: 'lqe-trial' }); root.append(stage);
    const vi = () => L.setting('guidanceVi');
    function intro() {
      stage.replaceChildren(h('div', { class: 'lqe-card lqe-quest' }, h('h3', null, '⚔ The Guild Trial'), h('p', null, 'Guildmaster Ara mời bạn vượt qua vài thử thách nhỏ trên khắp thế giới LifeQuest: nghe, đọc, nói, chọn cách đáp lời phù hợp và tự sửa lỗi.'),
        h('ul', null, h('li', null, 'Khoảng 12–20 thử thách, độ khó tự điều chỉnh theo câu trả lời của bạn.'), h('li', null, 'Không tính thời gian. Nói chậm hay gõ chậm đều không bị trừ điểm.'), h('li', null, 'Nếu micro nghe sai, bấm "Máy nghe sai": câu đó sẽ không được tính.'), h('li', null, 'Kết quả là mức tham chiếu CEFR (A1–B2, C1 tuỳ chọn) để chọn bài phù hợp, không phải chứng chỉ chính thức.')),
        h('div', { class: 'lqe-actions' }, h('button', { type: 'button', class: 'primary', onclick: () => begin('pre') }, 'Bắt đầu (đầu vào)'), h('button', { type: 'button', onclick: () => begin('post') }, 'Làm bài đầu ra (sau thử nghiệm)'))));
    }
    function begin(kind) { st = newState(kind); L.Log?.event?.('placement_start', { kind }); next(); }
    function next() {
      mic?.cancel(); mic = null;
      if (done(st) || !(it = pick(st))) return finish();
      hinted = false; t0 = performance.now();
      const n = st.asked.filter((a) => !a.excluded).length + 1;
      const box = h('div', { class: 'lqe-card lqe-quest' }, h('div', { class: 'lqe-muted' }, `Thử thách ${n} · ${D.SKILL_VI[it.skill]}`), h('div', { class: 'lqe-npcline' }, h('b', null, it.npc + ': '), it.scene), vi() && it.sceneVi ? h('div', { class: 'lqe-muted' }, it.sceneVi) : null, h('p', { class: 'lqe-prompt' }, it.prompt), vi() && it.promptVi ? h('div', { class: 'lqe-muted' }, it.promptVi) : null);
      const fb = h('div', { class: 'lqe-feedback', 'aria-live': 'polite' });
      const submit = (answer, meta = {}) => { const s = meta.excluded ? 0 : score(it, answer, meta); const e = record(st, it, s, { timeMs: Math.round(performance.now() - t0), hint: hinted, excluded: !!meta.excluded, mode: meta.mode || 'typed' }); showFeedback(fb, e, answer); };
      if (it.passage) box.append(h('blockquote', { class: 'lqe-passage' }, it.passage));
      if (it.type === 'listen_mcq') { let plays = 0; const b = h('button', { type: 'button', class: 'primary', onclick: () => { if (plays++ < 3) speakText(it.audio, it.level); b.textContent = `🔊 Nghe lại (${Math.max(0, 3 - plays)} lần)`; } }, '🔊 Nghe'); box.append(b); }
      if (it.type === 'mcq' || it.type === 'listen_mcq') box.append(h('div', { class: 'lqe-options' }, it.options.map((o, i) => h('button', { type: 'button', onclick: (ev) => { box.querySelectorAll('.lqe-options button').forEach((x) => (x.disabled = true)); ev.target.classList.add('chosen'); submit(i); } }, o))));
      if (it.type === 'fix') { const inp = h('input', { type: 'text', value: it.sentence, 'aria-label': 'Câu đã sửa' }); stopKeys(inp); box.append(h('div', { class: 'lqe-muted' }, 'Sửa câu sau:'), h('div', null, h('i', null, it.sentence)), inp, h('button', { type: 'button', class: 'primary', onclick: () => submit(inp.value) }, 'Xong')); }
      if (it.type === 'order') { const out = []; const line = h('div', { class: 'lqe-orderline' }, '…'); const tok = h('div', { class: 'lqe-options' }, it.tokens.map((w) => h('button', { type: 'button', onclick: (ev) => { out.push(w); ev.target.disabled = true; line.textContent = out.join(' '); } }, w))); box.append(line, tok, h('div', { class: 'lqe-actions' }, h('button', { type: 'button', onclick: () => { out.length = 0; line.textContent = '…'; tok.querySelectorAll('button').forEach((x) => (x.disabled = false)); } }, 'Làm lại'), h('button', { type: 'button', class: 'primary', onclick: () => submit(out.join(' ')) }, 'Xong'))); }
      if (it.type === 'speak') {
        const ta = h('textarea', { rows: 3, placeholder: 'Nói (micro) hoặc gõ câu trả lời bằng tiếng Anh…', 'aria-label': 'Câu trả lời' }); stopKeys(ta);
        let mode = 'typed', raw = '';
        const state = h('span', { class: 'lqe-mic-state' }, L.Mic.STATE_VI.IDLE);
        mic = L.Mic.create({ onState: (s) => (state.textContent = L.Mic.STATE_VI[s] || s), onInterim: (t) => (ta.value = t), onReview: (t) => { ta.value = t; raw = t; mode = 'voice'; }, onError: (c, m) => (fb.textContent = '🎤 ' + m) });
        box.append(ta, h('div', { class: 'lqe-actions' }, mic.supported() ? h('button', { type: 'button', onclick: () => mic.start() }, '🎤 Nói') : null, state, h('button', { type: 'button', class: 'primary', onclick: () => { if (!ta.value.trim()) return; submit(ta.value, { mode, edited: mode === 'voice' && T.cmp(raw) !== T.cmp(ta.value) }); } }, 'Gửi'), mic.supported() ? h('button', { type: 'button', title: 'Máy nhận diện sai: câu này không được tính', onclick: () => submit('', { excluded: true }) }, '⚠ Máy nghe sai') : null), h('small', { class: 'lqe-muted' }, 'Không tính thời gian. Gõ chữ cũng được.'));
      }
      box.append(h('div', { class: 'lqe-actions' }, h('button', { type: 'button', onclick: (ev) => { hinted = true; ev.target.replaceWith(h('div', { class: 'lqe-hint' }, '💡 ', it.hint)); } }, '💡 Gợi ý'), h('button', { type: 'button', onclick: () => submit('', {}) }, 'Bỏ qua')), fb);
      stage.replaceChildren(box);
    }
    function showFeedback(fb, e, answer) {
      const good = e.excluded ? null : e.score >= 0.8;
      fb.replaceChildren(e.excluded ? h('div', null, '🎤 Đã bỏ qua câu này (lỗi nhận diện, không tính).') : h('div', { class: good ? 'lqe-success' : 'lqe-note' }, good ? '✓ Tuyệt!' : e.score > 0 ? '◐ Gần đúng!' : '✗ Chưa đúng — không sao, tiếp tục nhé!'),
        !e.excluded && it.model ? h('div', null, 'Mẫu: ', h('i', null, it.model)) : null, !e.excluded && it.explainVi ? h('div', { class: 'lqe-muted' }, it.explainVi) : null,
        h('button', { type: 'button', class: 'primary', onclick: next }, 'Tiếp tục ▶'));
      fb.querySelector('button.primary')?.focus();
    }
    function finish() {
      const r = result(st); const sc = L.setting('scoring');
      L.Log?.event?.('placement_end', { kind: r.kind, overall: r.overall, items: r.items, excluded: r.excluded, durationSec: r.durationSec, skills: Object.fromEntries(Object.entries(r.skills).map(([k, v]) => [k, v.level])) });
      stage.replaceChildren(h('div', { class: 'lqe-card lqe-quest' }, h('h3', null, '🏅 Kết quả thử thách'),
        h('p', null, 'Mức học tập đề xuất (tham chiếu CEFR, không phải chứng chỉ): ', h('b', null, r.overall === 'C1' ? 'C1 (nâng cao, tuỳ chọn)' : r.overall)),
        h('table', { class: 'lqe-table' }, h('tr', null, ['Kỹ năng', 'Mức ước tính', 'Số câu', 'Độ tin cậy'].map((x) => h('th', null, x))), D.SKILLS.map((k) => { const s = r.skills[k]; return h('tr', null, h('td', null, D.SKILL_VI[k]), h('td', null, s.n && sc ? s.level : s.n ? '✓' : '—'), h('td', null, s.n), h('td', null, { medium: 'Trung bình', low: 'Thấp (cần thêm minh chứng)', none: 'Chưa có' }[s.confidence])); })),
        h('p', { class: 'lqe-muted' }, `${r.items} câu được tính${r.excluded ? `, ${r.excluded} câu bỏ qua do lỗi nhận diện` : ''}. Ước tính sẽ chính xác dần khi bạn chơi tiếp.`),
        h('div', { class: 'lqe-actions' }, h('button', { type: 'button', class: 'primary', onclick: () => { L.Profile.applyPlacement(r); L.toast('✓ Đã áp dụng làm mức học tập', 'ok'); L.UI.open('profile'); } }, 'Áp dụng làm mức học tập'), h('button', { type: 'button', onclick: intro }, 'Làm lại'))));
    }
    const stopKeys = (el) => { el.addEventListener('keydown', (e) => e.stopPropagation()); el.addEventListener('keyup', (e) => e.stopPropagation()); };
    intro();
  } });
})();
