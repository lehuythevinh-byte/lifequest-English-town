/* LifeQuest V114 · Adaptive Difficulty Engine + Skill DNA maths.
 * Per-skill ability (logit, Elo/Rasch-style update) with evidence counts and a standard error.
 * Level changes use a multi-turn window, a cooldown and hysteresis, so one answer never moves the level. */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.LQE = root.LQE || {}; root.LQE.Difficulty = mod; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const SKILLS = ['vocabulary', 'grammar', 'reading', 'listening', 'speaking', 'context', 'fluency', 'selfcorrection'];
  const SKILL_VI = { vocabulary: 'Từ vựng', grammar: 'Ngữ pháp', reading: 'Đọc hiểu', listening: 'Nghe hiểu', speaking: 'Nói', context: 'Giao tiếp theo ngữ cảnh', fluency: 'Phản xạ trả lời', selfcorrection: 'Tự sửa lỗi' };
  const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'];
  const BAND = { A1: [-2.0, -1.2], A2: [-1.2, -0.4], B1: [-0.4, 0.4], B2: [0.4, 1.2], C1: [1.2, 2.0] };
  const mid = (lvl) => (BAND[lvl][0] + BAND[lvl][1]) / 2;
  const WINDOW = 12, MIN_EVIDENCE = 6, COOLDOWN = 6, MARGIN = 0.3;
  const p = (theta, b) => 1 / (1 + Math.exp(-(theta - b)));
  const levelFromTheta = (t) => t < -1.2 ? 'A1' : t < -0.4 ? 'A2' : t < 0.4 ? 'B1' : t < 1.2 ? 'B2' : 'C1';
  // Credit for an outcome. Hints lower the credit; unconfirmed speech-recognition errors are excluded (null).
  function credit(o) {
    if (o.excluded || o.asrUnconfirmed) return null;
    let c = typeof o.score === 'number' ? Math.max(0, Math.min(1, o.score)) : (o.correct ? 1 : 0);
    const hint = o.hintLevel || 0; // 0 none · 1 goal · 2 keywords · 3 grammar · 4 partial sentence · 5 full model
    if (c > 0 && hint) c *= [1, 0.95, 0.85, 0.75, 0.6, 0.4][Math.min(5, hint)];
    return c;
  }
  function newSkill(theta = mid('A2')) { return { theta, n: 0, info: 0, window: [], level: levelFromTheta(theta), sinceChange: 0, history: [] }; }
  function newProfile() { const s = {}; for (const k of SKILLS) s[k] = newSkill(); return { skills: s, mode: 'auto', fixedLevel: null, confidenceMode: false, created: Date.now(), version: 1 }; }
  // Update one skill with one outcome. Returns {skill, changed, from, to, reason}.
  function update(skill, outcome, now = Date.now()) {
    const c = credit(outcome);
    if (c === null) return { skill, changed: false, reason: 'excluded' };
    const b = typeof outcome.difficulty === 'number' ? outcome.difficulty : mid(skill.level);
    const pr = p(skill.theta, b);
    const K = Math.max(0.12, 0.6 / Math.sqrt(1 + skill.n / 5));
    skill.theta = Math.max(-3, Math.min(3, skill.theta + K * (c - pr)));
    skill.n += 1; skill.info += pr * (1 - pr);
    skill.window.push(c); if (skill.window.length > WINDOW) skill.window.shift();
    skill.sinceChange += 1;
    skill.history.push({ t: now, theta: +skill.theta.toFixed(3), c: +c.toFixed(2) }); if (skill.history.length > 200) skill.history.shift();
    return decide(skill);
  }
  function decide(skill) {
    const from = skill.level;
    if (skill.window.length < MIN_EVIDENCE || skill.sinceChange < COOLDOWN) return { skill, changed: false, from, to: from, reason: skill.window.length < MIN_EVIDENCE ? 'not_enough_evidence' : 'cooldown' };
    const recent = skill.window.slice(-MIN_EVIDENCE); const rate = recent.reduce((a, x) => a + x, 0) / recent.length;
    const i = LEVELS.indexOf(from);
    if (rate >= 0.8 && skill.theta > mid(from) + MARGIN && i < LEVELS.length - 1) { skill.level = LEVELS[i + 1]; skill.sinceChange = 0; return { skill, changed: true, from, to: skill.level, reason: `success ${(rate * 100).toFixed(0)}% over ${recent.length} turns` }; }
    if (rate <= 0.4 && skill.theta < mid(from) - MARGIN && i > 0) { skill.level = LEVELS[i - 1]; skill.sinceChange = 0; return { skill, changed: true, from, to: skill.level, reason: `success ${(rate * 100).toFixed(0)}% over ${recent.length} turns` }; }
    return { skill, changed: false, from, to: from, reason: 'within_band' };
  }
  const se = (skill) => skill.info > 0 ? 1 / Math.sqrt(skill.info) : Infinity;
  // Confidence label for the Skill DNA panel. No score is shown before enough evidence exists.
  function confidence(skill) {
    if (skill.n < 3) return { label: 'insufficient', vi: 'Chưa đủ dữ liệu', show: false };
    const e = se(skill);
    if (skill.n < 8 || e > 1.1) return { label: 'low', vi: 'Độ tin cậy thấp', show: true };
    if (skill.n < 20 || e > 0.6) return { label: 'medium', vi: 'Độ tin cậy trung bình', show: true };
    return { label: 'high', vi: 'Độ tin cậy cao', show: true };
  }
  function overallLevel(profile) {
    const known = SKILLS.map((k) => profile.skills[k]).filter((s) => s.n >= 3);
    if (known.length < 3) return null;
    const w = known.reduce((a, s) => a + Math.min(s.n, 20), 0);
    return levelFromTheta(known.reduce((a, s) => a + s.theta * Math.min(s.n, 20), 0) / w);
  }
  // Level actually used for content, after the student's own choice.
  function effectiveLevel(profile, skill = 'speaking') {
    if (profile.mode === 'off' && profile.fixedLevel) return profile.fixedLevel;
    const base = profile.skills[skill]?.n >= 3 ? profile.skills[skill].level : (overallLevel(profile) || profile.skills[skill]?.level || 'A2');
    const i = LEVELS.indexOf(base);
    if (profile.mode === 'easier') return LEVELS[Math.max(0, i - 1)];
    if (profile.mode === 'harder') return LEVELS[Math.min(LEVELS.length - 1, i + 1)];
    return base;
  }
  const PARAMS = {
    A1: { sentenceMaxWords: 8, grammar: 'present simple, there is/are, can, imperatives', newWordsPerTurn: 0, ttsRate: 0.8, turnsPerTask: 3, abstraction: 'concrete, here-and-now', support: 2, idioms: 'none', inference: 'none' },
    A2: { sentenceMaxWords: 12, grammar: 'past simple, comparatives, going to, countable/uncountable', newWordsPerTurn: 1, ttsRate: 0.88, turnsPerTask: 4, abstraction: 'concrete, familiar topics', support: 3, idioms: 'none', inference: 'low' },
    B1: { sentenceMaxWords: 16, grammar: 'present perfect, first conditional, relative clauses, past continuous', newWordsPerTurn: 1, ttsRate: 0.95, turnsPerTask: 5, abstraction: 'some abstract ideas with examples', support: 4, idioms: 'familiar only, explained', inference: 'medium' },
    B2: { sentenceMaxWords: 22, grammar: 'passive, second/third conditional, reported speech, modals of deduction', newWordsPerTurn: 2, ttsRate: 1.0, turnsPerTask: 6, abstraction: 'abstract topics, opinions, comparisons', support: 4, idioms: 'common idioms', inference: 'high' },
    C1: { sentenceMaxWords: 28, grammar: 'full range incl. inversion and nuanced modality', newWordsPerTurn: 3, ttsRate: 1.05, turnsPerTask: 8, abstraction: 'nuanced, implicit meaning', support: 5, idioms: 'natural use', inference: 'high' },
  };
  function params(level, opts = {}) {
    const base = { ...(PARAMS[level] || PARAMS.A2), level };
    if (opts.confidenceMode) { base.sentenceMaxWords = Math.max(6, base.sentenceMaxWords - 3); base.ttsRate = +(base.ttsRate * 0.85).toFixed(2); base.thinkTimeSec = 45; base.retries = 'unlimited'; base.tone = 'very encouraging, short questions'; }
    else { base.thinkTimeSec = 20; base.retries = 3; base.tone = 'friendly'; }
    return base;
  }
  // Placement: adaptive item selection (closest difficulty to current estimate, skill rotation, no repeats).
  function nextPlacementItem(bank, state) {
    const asked = new Set(state.asked.map((a) => a.id));
    const counts = {}; for (const a of state.asked) counts[a.skill] = (counts[a.skill] || 0) + 1;
    const minCount = Math.min(...SKILLS.map((k) => counts[k] || 0));
    const skillPool = SKILLS.filter((k) => (counts[k] || 0) === minCount);
    const skill = skillPool[state.asked.length % skillPool.length];
    const target = state.profile.skills[skill].theta;
    const cands = bank.filter((it) => it.skill === skill && !asked.has(it.id));
    if (!cands.length) return bank.find((it) => !asked.has(it.id)) || null;
    cands.sort((a, b) => Math.abs(a.difficulty - target) - Math.abs(b.difficulty - target));
    return cands[0];
  }
  function placementDone(state) {
    const n = state.asked.length; if (n < 12) return false; if (n >= 20) return true;
    const ses = SKILLS.map((k) => se(state.profile.skills[k])).filter(Number.isFinite);
    return ses.length >= 6 && ses.reduce((a, x) => a + x, 0) / ses.length < 1.25 && n >= 16;
  }
  return { SKILLS, SKILL_VI, LEVELS, BAND, mid, newProfile, newSkill, update, decide, credit, confidence, se, overallLevel, effectiveLevel, params, PARAMS, levelFromTheta, nextPlacementItem, placementDone, prob: p, WINDOW, MIN_EVIDENCE, COOLDOWN };
});
