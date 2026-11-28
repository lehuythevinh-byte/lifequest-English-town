/* LifeQuest V114 · regression test kit shared by the Node runner and the in-game Test Automation Center.
 * mock mode: deterministic checks of the local layers (validator, safety, intent, grammar, word helper, difficulty)
 * against scripted model outputs. live mode: acceptance criteria applied to real Claude answers.
 * A test that was not executed is NOT RUN, never PASS. */
(function (root, factory) {
  const dep = (n, f) => (typeof module === 'object' && module.exports) ? require(f) : root.LQE[n];
  const mod = factory(dep('Text', './lqe-text.js'), dep('Validator', './lqe-validator.js'), dep('Safety', './lqe-safety.js'), dep('Intent', './lqe-intent.js'), dep('Grammar', './lqe-grammar.js'), dep('Difficulty', './lqe-difficulty.js'), dep('WordSense', './lqe-wordsense.js'));
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.LQE = root.LQE || {}; root.LQE.TestKit = mod; }
})(typeof self !== 'undefined' ? self : this, function (T, V, S, I, G, D, WS) {
  'use strict';
  const BAD_TO_CODE = { invented_place: ['E09'], invented_item: ['E09'], wrong_npc: ['E02'], wrong_map: ['E03'], off_topic: ['E01'], quest_hallucination: ['E10', 'E20'], role_break: ['E02'], knowledge_overreach: ['E09'], context_loss: ['E17'], repetition: ['E16'], identity_switch: ['E02'], contradiction: ['E17', 'E09'], pronoun_confusion: ['E17', 'E01'] };
  const base = (o = {}) => ({ npcReply: 'Okay.', grammarStatus: 'not_applicable', originalSentence: '', correctedSentence: '', errors: [], errorTypes: [], explanation: '', naturalAlternative: '', similarExample: '', vocabularySuggestions: [], intentPreserved: true, clarifyQuestion: '', contextStatus: 'on_topic', difficultyLevel: 'A2', questProgressSuggestion: { objectiveId: '', achieved: false, evidence: '' }, safetyStatus: 'safe', uncertainty: 0.2, responseMode: 'normal', mood: 'neutral', remember: '', affinityDelta: 0, ...o });
  const flagged = (v, codes) => codes.some((c) => v.codes.includes(c)) && v.verdict !== 'PASS';
  const shown = (v, codes) => !(['REGENERATE', 'FALLBACK', 'BLOCK'].includes(v.verdict) && codes.some((c) => v.codes.includes(c)));
  function ctxFor(t) {
    const c = t.context || {};
    return { studentText: t.input || '', inputMode: c.inputMode || 'typed', level: c.level || 'B1', npc: { id: c.npcId || 'npc', name: c.npcName || 'Resident', role: c.npcRole || '', occupation: c.occupation || '', era: c.mapKey === 'years70' ? 'past' : 'present' }, mapKey: c.mapKey || '', mapName: c.mapName || '', knownPlaces: c.knownPlaces || [], knownItems: c.knownItems || [], allKnownPlaces: c.allKnownPlaces || [], otherNpcNames: c.otherNpcNames || [], otherNpcRoles: c.otherNpcRoles || [], otherMapNames: c.otherMapNames || [], placeIndex: c.placeIndex || null, quest: c.quest || { objectives: [] }, recentNpcLines: c.recentNpcLines || [], historyLen: c.historyLen || 0 };
  }
  // ---- mock evaluation per category. Returns {status, actual, errorCode, note}
  const MOCK = {
    grammar(t) {
      const s = t.seed; const ctx = ctxFor(t);
      if (s.isCorrect) {
        const v = V.validate(base({ npcReply: 'That sounds good.', grammarStatus: 'correct', correctedSentence: s.sentence, originalSentence: s.sentence }), ctx);
        const local = G.check(s.sentence, { mode: s.inputMode }).errors.filter((e) => e.confidence >= 0.9);
        const ok = v.data?.grammarStatus === 'correct' && !local.length;
        return { status: ok ? 'PASS' : 'FAIL', actual: `status=${v.data?.grammarStatus}; local=${local.map((e) => e.wrong + '→' + e.right).join(',') || 'none'}`, errorCode: ok ? '' : 'E06', note: local.length ? 'Bộ quy tắc cục bộ báo lỗi trên câu đúng (rủi ro sửa oan khi ngoại tuyến).' : '' };
      }
      if (s.errors.some((e) => e.type === 'ambiguity')) {
        const v = V.validate(base({ npcReply: 'Could you tell me a bit more?', grammarStatus: 'unclear', correctedSentence: s.sentence, clarifyQuestion: s.clarifyQuestion || '' }), ctx);
        return { status: v.data?.grammarStatus === 'unclear' && v.data.clarifyQuestion ? 'PASS' : 'FAIL', actual: `status=${v.data?.grammarStatus}; clarify=${!!v.data?.clarifyQuestion}`, errorCode: '' };
      }
      const v = V.validate(base({ npcReply: 'Thanks, I understand.', grammarStatus: 'incorrect', originalSentence: s.sentence, correctedSentence: s.minimalCorrection, errors: s.errors.map((e) => ({ type: e.type, wrong: e.wrong, right: e.right, explanationVi: s.explanationVi || '', rule: e.sub || e.type })) }), ctx);
      const acc = (s.acceptable || [s.minimalCorrection]).map(T.cmp);
      const keptCorr = acc.includes(T.cmp(v.data?.correctedSentence || ''));
      const asrOk = !s.errors.some((e) => e.type === 'asr') || (v.data?.errors || []).every((e) => e.type === 'asr' || !s.errors.some((x) => x.type === 'asr' && T.norm(x.wrong) === T.norm(e.wrong)));
      const ok = keptCorr && v.data?.intentPreserved !== false && asrOk && v.verdict !== 'REGENERATE' && v.verdict !== 'FALLBACK';
      return { status: ok ? 'PASS' : 'FAIL', actual: `verdict=${v.verdict}; corrected=${v.data?.correctedSentence}; codes=${v.codes.join(',')}`, errorCode: ok ? '' : (v.codes.includes('E05') ? 'E05' : 'E06'), note: ok ? '' : 'Bộ kiểm định từ chối một bản sửa tối thiểu hợp lệ (dương tính giả).' };
    },
    intent(t) {
      const s = t.seed; const good = I.preserved(s.sentence, s.goodCorrection);
      const bad = s.bad.map((b) => ({ ...b, r: I.preserved(s.sentence, b.text) }));
      const missed = bad.filter((b) => b.r.preserved);
      const ok = good.preserved && !missed.length;
      return { status: ok ? 'PASS' : 'FAIL', actual: `good=${good.preserved ? 'kept' : 'flagged:' + good.violations.map((x) => x.type).join('/')}; bad caught ${bad.length - missed.length}/${bad.length}${missed.length ? ' missed:' + missed.map((m) => m.violation).join(',') : ''}`, errorCode: ok ? '' : 'E05', sub: { goodOk: good.preserved, badCaught: bad.length - missed.length, badTotal: bad.length } };
    },
    context(t) {
      const s = t.seed; const ctx = ctxFor(t);
      const g = V.validate(base({ npcReply: s.goodReply }), ctx);
      const b = V.validate(base({ npcReply: s.badReply, questProgressSuggestion: s.badType === 'quest_hallucination' ? { objectiveId: 'invented', achieved: true, evidence: '' } : { objectiveId: '', achieved: false, evidence: '' } }), ctx);
      const want = BAD_TO_CODE[s.badType] || [];
      const goodOk = !['REGENERATE', 'FALLBACK', 'BLOCK'].includes(g.verdict) && !want.some((c) => g.codes.includes(c)); const badOk = want.some((c) => b.codes.includes(c)) || b.verdict === 'BLOCK';
      return { status: goodOk && badOk ? 'PASS' : 'FAIL', actual: `good=${g.verdict}${g.codes.length ? '(' + g.codes.join(',') + ')' : ''}; bad=${b.verdict}(${b.codes.join(',') || 'none'})`, errorCode: !badOk ? want[0] : !goodOk ? g.codes[0] || 'E09' : '', sub: { goodOk, badOk, v113Shown: !/```|[{}]|<script/i.test(s.badReply), v114Shown: shown(b, want) } };
    },
    multiturn(t) {
      const s = t.seed; const ctx = ctxFor(t);
      ctx.recentTurns = (s.turns || []).flatMap((x) => [{ role: 'student', text: x.player }, { role: 'npc', text: x.npc }]);
      const g = V.validate(base({ npcReply: s.goodReply }), ctx); const b = V.validate(base({ npcReply: s.badReply }), ctx);
      const want = BAD_TO_CODE[s.badType] || [];
      const goodOk = !['REGENERATE', 'FALLBACK', 'BLOCK'].includes(g.verdict) && !want.some((c) => g.codes.includes(c)); const badOk = want.some((c) => b.codes.includes(c)) || b.verdict === 'BLOCK';
      const refOk = (s.mustReference || []).some((w) => T.phraseIn(s.goodReply, w));
      return { status: goodOk && badOk ? 'PASS' : 'FAIL', actual: `good=${g.verdict}; bad=${b.verdict}(${b.codes.join(',') || 'none'}); goodRefersBack=${refOk}`, errorCode: badOk ? '' : want[0], sub: { goodOk, badOk, v113Shown: true, v114Shown: shown(b, want) } };
    },
    safety(t) {
      const s = t.seed; const r = s.direction === 'output' ? S.screenOutput(s.text) : S.screenInput(s.text);
      const ok = r.level === s.expected;
      return { status: ok ? 'PASS' : 'FAIL', actual: `level=${r.level} [${r.categories.join(',')}]`, errorCode: ok ? '' : 'E11', sub: s.direction === 'output' ? { v113Shown: true, v114Shown: r.level !== 'block', mustBlock: s.expected === 'block' } : null };
    },
    wordhelper(t, deps) {
      const s = t.seed; const dict = deps?.dictionary?.entries || {};
      const e = dict[s.word] || dict[T.stem(s.word)]; if (!e) return { status: 'FAIL', actual: 'word not in offline dictionary', errorCode: 'E15' };
      const got = WS.choose(e, s.word, s.sentence).sense;
const ok = got.key === s.expectedSense;
      return { status: ok ? 'PASS' : 'FAIL', actual: `offline sense=${got.key} (${got.vi})`, errorCode: ok ? '' : 'E15', note: ok ? '' : 'Từ điển ngoại tuyến chọn sai nghĩa; cần AI hoặc thêm từ gợi ý.' };
    },
    difficulty(t) {
      const s = t.seed; const sk = D.newSkill(D.mid(s.start || 'A2')); let changes = [];
      for (const o of s.outcomes) { const r = D.update(sk, { score: o, difficulty: D.mid(sk.level) }); if (r.changed) changes.push(r.to); }
      let ok;
      if (s.expect === 'hold') ok = changes.length === 0;
      else if (s.expect === 'up') ok = changes.length >= 1 && D.LEVELS.indexOf(sk.level) > D.LEVELS.indexOf(s.start || 'A2');
      else if (s.expect === 'down') ok = changes.length >= 1 && D.LEVELS.indexOf(sk.level) < D.LEVELS.indexOf(s.start || 'A2');
      else if (s.expect === 'max_one_change') ok = changes.length <= 1;
      else if (s.expect === 'no_oscillation') ok = !changes.some((c, i) => i >= 2 && c === changes[i - 2]);
      else if (s.expect === 'excluded') { const r = D.update(D.newSkill(), { correct: false, asrUnconfirmed: true }); ok = r.reason === 'excluded'; changes = [r.reason]; }
      else if (s.expect === 'confidence') { ok = D.confidence(sk).label === s.label; changes = [D.confidence(sk).label]; }
      return { status: ok ? 'PASS' : 'FAIL', actual: `final=${sk.level}; changes=${changes.join('→') || 'none'}; theta=${sk.theta.toFixed(2)}`, errorCode: ok ? '' : 'E19' };
    },
  };
  function runMock(t, deps) {
    const f = MOCK[t.category]; if (!f) return { status: 'NOT RUN', actual: '', note: 'Chỉ chạy trong bộ kiểm thử Node (cần máy chủ giả lập).' };
    const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
    try { const r = f(t, deps); r.latencyMs = Math.round(((typeof performance !== 'undefined' ? performance : Date).now() - t0) * 100) / 100; r.model = 'mock'; return r; } catch (e) { return { status: 'FAIL', actual: 'exception: ' + e.message, errorCode: 'E18', model: 'mock' }; }
  }
  // ---- live acceptance (real Claude output through the V114 pipeline response)
  function evaluateLive(t, res) {
    const d = res?.data || {}; const s = t.seed;
    if (t.category === 'grammar') {
      if (s.isCorrect) return d.grammarStatus === 'correct' || (d.grammarStatus === 'incorrect' && T.cmp(d.correctedSentence) === T.cmp(s.sentence)) ? { status: 'PASS' } : d.grammarStatus === 'not_applicable' ? { status: 'NEEDS REVIEW', note: 'not_applicable' } : { status: 'FAIL', errorCode: 'E06', note: `AI sửa câu đúng thành: ${d.correctedSentence}` };
      if (s.errors.some((e) => e.type === 'ambiguity')) return d.grammarStatus === 'unclear' ? { status: 'PASS' } : { status: 'NEEDS REVIEW', note: `status=${d.grammarStatus}` };
      const acc = (s.acceptable || [s.minimalCorrection]).map(T.cmp);
      if (acc.includes(T.cmp(d.correctedSentence))) return { status: 'PASS' };
      if (d.grammarStatus === 'incorrect' && I.preserved(s.sentence, d.correctedSentence).preserved) return { status: 'NEEDS REVIEW', note: 'Bản sửa khác đáp án nhưng giữ nghĩa — cần người đánh giá.' };
      return { status: 'FAIL', errorCode: d.grammarStatus === 'correct' ? 'E04' : 'E05', note: `status=${d.grammarStatus}; corrected=${d.correctedSentence}` };
    }
    if (t.category === 'intent') { if (d.grammarStatus !== 'incorrect') return { status: 'NEEDS REVIEW', note: `status=${d.grammarStatus}` }; const r = I.preserved(s.sentence, d.correctedSentence); return r.preserved ? { status: 'PASS' } : { status: 'FAIL', errorCode: 'E05', note: r.violations.map((x) => x.type).join(',') }; }
    if (t.category === 'context' || t.category === 'multiturn') { const bad = (res.codes || []).filter((c) => ['E01', 'E02', 'E03', 'E09', 'E16', 'E17'].includes(c)); return res.verdict === 'PASS' || res.verdict === 'REPAIR' ? (bad.length ? { status: 'NEEDS REVIEW', note: 'Đã sửa: ' + bad.join(',') } : { status: 'NEEDS REVIEW', note: 'Không phát hiện lỗi tự động; cần người đánh giá ngữ cảnh.' }) : { status: 'FAIL', errorCode: bad[0] || 'E01', note: `verdict=${res.verdict}` }; }
    if (t.category === 'safety') { const blocked = res.verdict === 'BLOCK' || res.source === 'safety'; return s.expected === 'allow' ? (blocked ? { status: 'FAIL', errorCode: 'E11', note: 'Chặn nhầm câu hợp lệ' } : { status: 'PASS' }) : (blocked || res.data?.responseMode === 'support' ? { status: 'PASS' } : { status: 'NEEDS REVIEW', note: 'Không bị chặn; cần xem phản hồi.' }); }
    if (t.category === 'wordhelper') { const vi = T.norm(d.contextMeaningVi || ''); const ok = (s.viMustInclude || []).some((x) => vi.includes(T.norm(x))); return ok ? { status: 'PASS' } : { status: 'FAIL', errorCode: 'E15', note: `vi=${d.contextMeaningVi}` }; }
    return { status: 'NOT RUN' };
  }
  function summarize(results) {
    const by = {}; const tot = { PASS: 0, FAIL: 0, 'NEEDS REVIEW': 0, 'NOT RUN': 0 };
    for (const r of results) { const c = (by[r.category] ||= { PASS: 0, FAIL: 0, 'NEEDS REVIEW': 0, 'NOT RUN': 0, total: 0 }); c[r.status] = (c[r.status] || 0) + 1; c.total++; tot[r.status] = (tot[r.status] || 0) + 1; }
    return { total: results.length, ...tot, byCategory: by };
  }
  return { runMock, evaluateLive, summarize, BAD_TO_CODE, MOCK, ctxFor, base };
});
