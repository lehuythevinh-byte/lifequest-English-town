'use strict';
/* LifeQuest V114 · AI pipeline
 * Student Input → Input Validation → Safety Screening → Context Builder → Adaptive Difficulty → Claude API
 * → Structured Response Validation → Safety Validation → (Game State Validation hints) → response for the game. */
const T = require('../shared/lqe-text.js');
const Safety = require('../shared/lqe-safety.js');
const V = require('../shared/lqe-validator.js');
const I = require('../shared/lqe-intent.js');
const G = require('../shared/lqe-grammar.js');
const D = require('../shared/lqe-difficulty.js');
const P = require('./prompts.cjs');
const { AIError } = require('./claude.cjs');

const S = (v, max = 200) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const A = (v, n, max = 80) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()).slice(0, n).map((x) => S(x, max)) : []);
const LEVELS = D.LEVELS;
// Whitelist + size limits for everything the browser may send. Unknown keys are dropped.
function sanitizeContext(c = {}) {
  const npc = c.npc || {}, quest = c.quest || {}, world = c.world || {}, skill = c.skill || {}, diff = c.difficulty || {}, mem = c.memory || {};
  const level = LEVELS.includes(diff.level) ? diff.level : LEVELS.includes(skill.level) ? skill.level : 'A2';
  const params = D.params(level, { confidenceMode: !!diff.confidenceMode });
  return {
    mapKey: S(c.mapKey, 40), mapName: S(c.mapName, 80), room: S(c.room, 80),
    npc: { id: S(npc.id, 40), name: S(npc.name, 80), occupation: S(npc.occupation, 80), role: S(npc.role || npc.occupation, 120), personality: S(npc.personality, 240), style: S(npc.style, 240), persona: S(npc.persona, 500), knowledgeScope: A(npc.knowledgeScope, 12, 60), era: npc.era === 'past' ? 'past' : 'present' },
    quest: { id: S(quest.id, 60), text: S(quest.text, 240), stage: S(quest.stage, 40), done: !!quest.done, need: S(quest.need, 160),
      objectives: (Array.isArray(quest.objectives) ? quest.objectives : []).slice(0, 6).map((o) => ({ id: S(o?.id, 30), desc: S(o?.desc, 160), intents: Array.isArray(o?.intents) ? o.intents.slice(0, 5).map((g) => A(Array.isArray(g) ? g : [g], 10, 40)) : [], grammarCheck: S(o?.grammarCheck, 30) || null })),
      completed: A(quest.completed, 8, 120) },
    nearby: A(c.nearby, 10, 60), buildings: A(c.buildings, 24, 60), knownPlaces: A(c.knownPlaces, 40, 60), knownItems: A(c.knownItems, 30, 60),
    otherNpcNames: A(c.otherNpcNames, 80, 60), otherNpcRoles: A(c.otherNpcRoles, 80, 40), otherMapNames: A(c.otherMapNames, 12, 60),
    world: { day: Number.isFinite(+world.day) ? Math.max(1, Math.min(9999, +world.day | 0)) : 1, time: S(world.time, 20), activity: S(world.activity, 120), weather: S(world.weather, 40) },
    recent: (Array.isArray(c.recent) ? c.recent : []).slice(-8).map((t) => ({ role: t?.role === 'npc' ? 'npc' : 'student', text: t?.role === 'npc' ? S(t?.text, 300) : Safety.redact(S(t?.text, 300)).text })).filter((t) => t.text),
    skill: { level, weak: A(skill.weak, 5, 40), strengths: A(skill.strengths, 5, 40) },
    difficulty: { level, sentenceMaxWords: params.sentenceMaxWords, grammar: params.grammar, newWordsPerTurn: params.newWordsPerTurn, idioms: params.idioms, inference: params.inference, abstraction: params.abstraction, tone: params.tone },
    learningObjectives: A(c.learningObjectives, 6, 120), dueVocab: A(c.dueVocab, 5, 30), verifiedFacts: S(c.verifiedFacts, 1200),
    memory: { nickname: /^[\p{L}][\p{L}' -]{0,19}$/u.test(S(mem.nickname, 20)) ? S(mem.nickname, 20) : '', facts: A(mem.facts, 6, 80), summary: S(mem.summary, 400) },
    scenario: c.scenario ? { id: S(c.scenario.id, 30), title: S(c.scenario.title, 100), goal: S(c.scenario.goal, 200), supportLevel: Math.max(1, Math.min(5, +c.scenario.supportLevel || 4)) } : null,
    offlineLine: S(c.offlineLine, 240),
  };
}
function buildUserMessage(ctx, studentText, mode) {
  const { recent, offlineLine, otherNpcNames, otherNpcRoles, ...rest } = ctx;
  const compact = JSON.stringify(rest, (k, v) => (v === '' || (Array.isArray(v) && !v.length) || v === null ? undefined : v));
  const dialogue = recent.map((t) => `${t.role === 'npc' ? 'NPC' : 'Student'}: ${t.text}`).join('\n') || '(conversation just started)';
  return `<context>${compact}</context>\n<recent_dialogue>\n${dialogue}\n</recent_dialogue>\n<student_input mode="${mode}">${studentText.replace(/</g, '‹')}</student_input>`;
}
const validatorCtx = (ctx, studentText, mode) => ({
  studentText, inputMode: mode, level: ctx.difficulty.level, npc: ctx.npc, mapKey: ctx.mapKey, mapName: ctx.mapName,
  knownPlaces: [...ctx.knownPlaces, ...ctx.buildings, ...ctx.nearby, ctx.room].filter(Boolean), knownItems: ctx.knownItems,
  otherNpcNames: ctx.otherNpcNames, otherNpcRoles: ctx.otherNpcRoles, otherMapNames: ctx.otherMapNames,
  quest: { ...ctx.quest }, recentNpcLines: ctx.recent.filter((t) => t.role === 'npc').map((t) => t.text), recentTurns: ctx.recent.map((t) => ({ role: t.role, text: t.text })), historyLen: ctx.recent.length,
});
function questCheck(ctx, text) {
  return (ctx.quest.objectives || []).filter((o) => o.intents && o.intents.length).map((o) => ({ objectiveId: o.id, ...I.evaluateObjective(text, o) }));
}
function safeRecovery(screen, ctx, studentText, t0) {
  const rec = Safety.recovery(screen.categories);
  const data = V.fallbackResponse({ studentText: '', offlineLine: rec.en }, 'safety');
  data.originalSentence = ''; data.responseMode = screen.support ? 'support' : 'redirect'; data.safetyStatus = screen.support ? 'concern' : 'redirected';
  return { ok: true, verdict: 'BLOCK', source: 'safety', data, safety: { level: screen.level, categories: screen.categories, noticeVi: rec.vi }, validation: [], codes: [], latencyMs: Date.now() - t0 };
}

async function converse(body, deps) {
  const t0 = Date.now();
  const text = S(body?.text, 600);
  if (!text) throw new AIError('invalid_input', 'Empty message');
  const mode = body?.inputMode === 'voice' ? 'voice' : 'typed';
  const ctx = sanitizeContext(body?.context || {});
  // Safety screening before anything reaches the AI provider.
  const screen = Safety.screenInput(text);
  const localOnly = ['self_harm', 'violence_intent', 'bullying', 'romance_soft'];
  if (screen.level === 'block' || (screen.level === 'caution' && screen.categories.some((c) => localOnly.includes(c)))) return safeRecovery(screen, ctx, text, t0);
  const studentText = screen.redacted;
  const user = buildUserMessage(ctx, studentText, mode);
  const vctx = validatorCtx(ctx, studentText, mode);
  let feedback = '', gen = 0, res = null, v = null, apiAttempts = 0, usage = { input_tokens: 0, output_tokens: 0 };
  const maxGen = deps.maxGenerations || 2;
  while (gen < maxGen) {
    gen++;
    res = await deps.call({ system: P.CONVERSE, messages: [{ role: 'user', content: user + feedback }], maxTokens: 900, schema: V.RESPONSE_SCHEMA });
    apiAttempts += res.attempts || 1; for (const k of Object.keys(usage)) usage[k] += res.usage?.[k] || 0;
    v = V.validate(res.text, vctx, { attempt: gen, maxAttempts: maxGen });
    if (v.verdict !== 'REGENERATE') break;
    const why = v.checks.filter((c) => c.status === 'fail').map((c) => `${c.name} (${c.code}): ${c.detail}`).join('; ');
    feedback = `\n<revision_note>The game validator rejected your previous answer: ${why}. Write a new answer that fixes this and follows every rule.</revision_note>`;
  }
  let data = v.data, source = 'claude';
  if (v.verdict === 'FALLBACK' || !data) { data = V.fallbackResponse({ ...vctx, offlineLine: ctx.offlineLine }, 'validator'); source = 'fallback'; }
  if (v.verdict === 'BLOCK') { const rec = Safety.recovery(['output']); data = V.fallbackResponse({ ...vctx, offlineLine: rec.en }, 'output_blocked'); source = 'fallback'; }
  return {
    ok: true, verdict: v.verdict, source, model: res?.model, generations: gen, apiAttempts, data,
    questCheck: questCheck(ctx, studentText), validation: v.checks, codes: v.codes,
    safety: { level: screen.level, categories: screen.categories, noticeVi: screen.pii.length ? Safety.RECOVERY.pii.vi : '' },
    usage, latencyMs: Date.now() - t0,
  };
}

async function word(body, deps) {
  const t0 = Date.now();
  const w = S(body?.word, 60), sentence = S(body?.sentence, 400);
  if (!w || !/[a-z]/i.test(w)) throw new AIError('invalid_input', 'Choose a word or phrase');
  const screen = Safety.screenInput(w + ' ' + sentence);
  if (screen.level === 'block' && screen.categories.includes('injection')) throw new AIError('invalid_input', 'Request not allowed');
  const user = `<word>${w.replace(/</g, '‹')}</word>\n<sentence>${(Safety.redact(sentence).text || w).replace(/</g, '‹')}</sentence>\n<level>${LEVELS.includes(body?.level) ? body.level : 'A2'}</level>\n<map>${S(body?.mapName, 60)}</map>`;
  const res = await deps.call({ system: P.WORD, messages: [{ role: 'user', content: user }], maxTokens: 700, schema: P.WORD_SCHEMA });
  const p = V.parseJSON(res.text);
  if (!p.obj || typeof p.obj.contextMeaningVi !== 'string' || typeof p.obj.headword !== 'string') throw new AIError('invalid_json', 'Word Helper answer was not valid');
  const d = p.obj; const checks = [];
  const all = [d.contextMeaningVi, d.contextMeaningEn, d.whyThisSense, d.example, d.nuance, ...(d.collocations || []), ...(d.commonMistakes || []), ...(d.otherSenses || []).map((s) => `${s.vi} ${s.en}`)].join(' ');
  if (Safety.screenOutput(all).level === 'block') throw new AIError('blocked', 'Word Helper answer blocked by the safety filter');
  const inSentence = !sentence || T.words(sentence).some((x) => T.stem(x) === T.stem(T.words(d.headword)[0] || '') || T.stem(x) === T.stem(T.words(w)[0] || ''));
  checks.push({ id: 'in_sentence', status: inSentence ? 'pass' : 'warn', detail: inSentence ? '' : 'Từ được giải thích không xuất hiện trong câu' });
  d.ipa = ''; // no unverified phonetics
  d.otherSenses = (d.otherSenses || []).slice(0, 3); d.collocations = (d.collocations || []).slice(0, 4); d.related = (d.related || []).slice(0, 4); d.commonMistakes = (d.commonMistakes || []).slice(0, 2);
  d.confidence = T.clamp(d.confidence, 0, 1);
  return { ok: true, source: 'claude', model: res.model, data: d, checks, usage: res.usage, latencyMs: Date.now() - t0, apiAttempts: res.attempts };
}

async function multi(body, deps) {
  const t0 = Date.now();
  const text = S(body?.text, 600); if (!text) throw new AIError('invalid_input', 'Empty message');
  const cast = (Array.isArray(body?.cast) ? body.cast : []).slice(0, 4).map((c) => ({ id: S(c?.id, 40), name: S(c?.name, 80), role: S(c?.role, 120), personality: S(c?.personality, 200), goal: S(c?.goal, 160), knowledgeScope: A(c?.knowledgeScope, 8, 60) })).filter((c) => c.id && c.name);
  if (cast.length < 2) throw new AIError('invalid_input', 'A group conversation needs 2–4 characters');
  const screen = Safety.screenInput(text);
  if (screen.level === 'block' || (screen.level === 'caution' && screen.categories.some((c) => ['self_harm', 'violence_intent', 'bullying', 'romance_soft'].includes(c)))) {
    const rec = Safety.recovery(screen.categories);
    return { ok: true, verdict: 'BLOCK', source: 'safety', data: { turns: [{ speaker: cast[0].id, line: rec.en }], grammarStatus: 'not_applicable', correctedSentence: '', errors: [], explanation: rec.vi }, codes: [], latencyMs: Date.now() - t0 };
  }
  const ctx = sanitizeContext(body?.context || {});
  const recent = (Array.isArray(body?.recent) ? body.recent : []).slice(-10).map((t) => ({ speaker: S(t?.speaker, 40), text: t?.speaker === 'student' ? Safety.redact(S(t?.text, 300)).text : S(t?.text, 300) })).filter((t) => t.text);
  const user = `<context>${JSON.stringify({ map: ctx.mapName, knownPlaces: ctx.knownPlaces, knownItems: ctx.knownItems, topic: S(body?.topic, 200), difficulty: ctx.difficulty, cast })}</context>\n<recent_dialogue>\n${recent.map((t) => `${t.speaker}: ${t.text}`).join('\n') || '(start)'}\n</recent_dialogue>\n<student_input>${screen.redacted.replace(/</g, '‹')}</student_input>`;
  let gen = 0, out = null, codes = new Set(), feedback = '';
  while (gen < 2) {
    gen++;
    const res = await deps.call({ system: P.MULTI, messages: [{ role: 'user', content: user + feedback }], maxTokens: 800, schema: P.MULTI_SCHEMA });
    const p = V.parseJSON(res.text); if (!p.obj || !Array.isArray(p.obj.turns)) { codes.add('E18'); feedback = '\n<revision_note>Return valid JSON with a turns array.</revision_note>'; continue; }
    const ids = new Set(cast.map((c) => c.id)); const seen = []; const problems = []; const kept = [];
    let prev = '';
    for (const t of p.obj.turns.slice(0, 4)) {
      const line = S(t?.line, 300); const sp = S(t?.speaker, 40);
      if (!ids.has(sp)) { problems.push(`unknown speaker ${sp}`); codes.add('E02'); continue; }
      if (sp === prev) { problems.push(`${sp} spoke twice in a row`); codes.add('E02'); continue; }
      if (seen.some((x) => T.jaccard(T.words(x), T.words(line)) > 0.8) || recent.some((r) => T.cmp(r.text) === T.cmp(line))) { problems.push('repeated line'); codes.add('E16'); continue; }
      const me = cast.find((c) => c.id === sp);
      const vr = V.validate({ npcReply: line, grammarStatus: 'not_applicable' }, { studentText: '', level: ctx.difficulty.level, npc: { name: me.name, role: me.role }, otherNpcNames: cast.filter((c) => c.id !== sp).map((c) => c.name), otherNpcRoles: cast.filter((c) => c.id !== sp).map((c) => c.role), knownPlaces: [...ctx.knownPlaces, ...ctx.buildings], knownItems: ctx.knownItems, otherMapNames: ctx.otherMapNames, mapName: ctx.mapName }, { attempt: 2, maxAttempts: 2 });
      if (vr.verdict === 'BLOCK') { problems.push('unsafe line'); codes.add('E11'); continue; }
      if (vr.verdict === 'FALLBACK') { problems.push(vr.checks.filter((c) => c.status === 'fail').map((c) => `${sp}: ${c.detail}`).join('; ')); vr.codes.forEach((c) => codes.add(c)); continue; }
      kept.push({ speaker: sp, line: vr.data.npcReply }); seen.push(line); prev = sp;
    }
    out = { ...p.obj, turns: kept };
    if (kept.length && (!problems.length || gen === 2)) break;
    feedback = `\n<revision_note>Fix these problems: ${problems.join('; ') || 'no valid lines'}.</revision_note>`;
  }
  if (!out || !out.turns.length) out = { turns: [{ speaker: cast[0].id, line: "Sorry, let's start again. What would you like to say to us?" }], grammarStatus: 'not_applicable', correctedSentence: '', errors: [], explanation: '', source: 'fallback' };
  if (out.grammarStatus === 'incorrect' && out.correctedSentence) { const ip = I.preserved(screen.redacted, out.correctedSentence); if (!ip.preserved) { codes.add('E05'); out.correctedSentence = ''; out.grammarStatus = 'not_applicable'; out.errors = []; out.withheld = ip.violations.map((x) => x.type); } }
  return { ok: true, source: out.source || 'claude', generations: gen, data: out, codes: [...codes], latencyMs: Date.now() - t0 };
}

async function review(body, deps) {
  const t0 = Date.now();
  const reason = S(body?.reason, 40), note = S(body?.note, 300), studentText = Safety.redact(S(body?.studentText, 600)).text;
  const earlier = { npcReply: S(body?.earlier?.npcReply, 500), correctedSentence: S(body?.earlier?.correctedSentence, 600), explanation: S(body?.earlier?.explanation, 400) };
  if (!earlier.npcReply && !earlier.correctedSentence) throw new AIError('invalid_input', 'Nothing to review');
  const ctx = sanitizeContext(body?.context || {});
  const user = `<context>${JSON.stringify({ map: ctx.mapName, npc: ctx.npc, quest: ctx.quest.text, level: ctx.difficulty.level })}</context>\n<student_sentence>${studentText.replace(/</g, '‹')}</student_sentence>\n<earlier_response>${JSON.stringify(earlier)}</earlier_response>\n<report reason="${reason}">${note.replace(/</g, '‹')}</report>`;
  const res = await deps.call({ system: P.REVIEW, messages: [{ role: 'user', content: user }], maxTokens: 700, schema: P.REVIEW_SCHEMA });
  const p = V.parseJSON(res.text); if (!p.obj || !['original_ok', 'revised'].includes(p.obj.verdict)) throw new AIError('invalid_json', 'Review answer was not valid');
  const d = p.obj; const codes = [];
  if (Safety.screenOutput([d.explanationVi, d.revisedReply, d.revisedCorrection].join(' ')).level === 'block') throw new AIError('blocked', 'Review answer blocked by the safety filter');
  if (d.verdict === 'revised' && d.revisedCorrection && studentText) { const ip = I.preserved(studentText, d.revisedCorrection); if (!ip.preserved) { codes.push('E05'); d.revisedCorrectionWithheld = ip.violations.map((x) => x.type); d.revisedCorrection = ''; } }
  return { ok: true, source: 'claude', unverified: true, data: d, codes, usage: res.usage, latencyMs: Date.now() - t0 };
}

// ---- V113 legacy relay (Gemini-style envelope used by older game modules) ----
function partsText(parts) { if (!Array.isArray(parts)) throw new AIError('invalid_input', 'Invalid parts'); return parts.filter((p) => p && typeof p.text === 'string').map((p) => p.text).join('\n'); }
function legacyConvert(body) {
  if (!body || typeof body !== 'object') throw new AIError('invalid_input', 'Invalid body');
  let system = P.V113_SAFETY + '\n\n' + P.SAFETY_CORE;
  const extra = body.systemInstruction && typeof body.systemInstruction === 'object' ? partsText(body.systemInstruction.parts || []) : '';
  if (extra) system += '\n\nApplication instructions:\n' + extra.slice(0, 24000);
  const contents = body.contents; if (!Array.isArray(contents) || contents.length < 1 || contents.length > 80) throw new AIError('invalid_input', 'Invalid contents');
  const messages = [];
  for (const item of contents) {
    const role = item?.role === 'model' || item?.role === 'assistant' ? 'assistant' : 'user';
    const value = partsText(item?.parts || []).trim().slice(0, 4000); if (!value) continue;
    if (messages.length && messages[messages.length - 1].role === role) messages[messages.length - 1].content += '\n' + value; else messages.push({ role, content: value });
  }
  if (!messages.length || messages[0].role !== 'user' || messages[messages.length - 1].role !== 'user') throw new AIError('invalid_input', 'Expected user messages');
  const cfg = body.generationConfig || {};
  const wantsJson = cfg.responseMimeType === 'application/json' || !!cfg.responseSchema;
  if (wantsJson) { system += '\nReturn only valid JSON, without Markdown fences or commentary. Use exact required fields and types.'; if (cfg.responseSchema && typeof cfg.responseSchema === 'object') system += '\nRequested JSON schema: ' + JSON.stringify(cfg.responseSchema).slice(0, 4000); }
  const n = Number.isFinite(+cfg.maxOutputTokens) ? +cfg.maxOutputTokens : 1200;
  return { system, messages, maxTokens: Math.min(2048, Math.max(64, n | 0)), wantsJson, lastUser: messages[messages.length - 1].content };
}
async function legacy(body, deps) {
  const conv = legacyConvert(body?.body || body);
  const screen = Safety.screenInput(conv.lastUser.split('\n').pop() || '');
  if (screen.level === 'block' && !/^\*/.test(conv.lastUser)) { const rec = Safety.recovery(screen.categories); return wrapLegacy(conv.wantsJson ? JSON.stringify({ reply: rec.en, topicStatus: 'inappropriate', correction: '', goalDone: false, remember: '', affinityDelta: 0, mood: 'calm' }) : rec.en, {}, 'end_turn'); }
  const res = await deps.call({ system: conv.system, messages: conv.messages, maxTokens: conv.maxTokens });
  let text = res.text;
  if (conv.wantsJson) { const p = V.parseJSON(text); if (!p.obj) throw new AIError('invalid_json', 'Claude returned invalid JSON'); text = JSON.stringify(p.obj); }
  if (Safety.screenOutput(text).level === 'block') { const rec = Safety.recovery(['output']); text = conv.wantsJson ? JSON.stringify({ reply: rec.en, topicStatus: 'unclear', correction: '', goalDone: false, remember: '', affinityDelta: 0, mood: 'calm', notice: 'blocked' }) : rec.en; }
  return wrapLegacy(text, res.usage, res.stopReason);
}
function wrapLegacy(text, usage = {}, stop) { return { candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: stop === 'max_tokens' ? 'MAX_TOKENS' : 'STOP' }], modelVersion: require('./claude.cjs').MODEL, usageMetadata: { promptTokenCount: usage.input_tokens || 0, candidatesTokenCount: usage.output_tokens || 0 } }; }

module.exports = { converse, word, multi, review, legacy, legacyConvert, sanitizeContext, buildUserMessage, validatorCtx, questCheck };
