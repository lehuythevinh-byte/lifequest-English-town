'use strict';
/* DEVELOPMENT ONLY: runs the real LifeQuest V114 server against a local MOCK of the Claude Messages API, so the whole
 * browser → server → pipeline → validator path can be exercised without an API key or cost.
 * The mock answers are rule-based and are NOT Claude; never use this for research data.
 * Usage: node tests/dev-mock-server.cjs   (PORT env, default 10115) */
const http = require('node:http');
const path = require('node:path');
const G = require('../v114/shared/lqe-grammar.js');
const I = require('../v114/shared/lqe-intent.js');
const K = require('../v114/shared/lqe-testkit.js');
const tag = (s, t) => { const m = String(s).match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? m[1] : ''; };
function answer(body) {
  const sys = Array.isArray(body.system) ? body.system.map((b) => b.text).join('\n') : String(body.system || '');
  const user = (body.messages || []).map((m) => (typeof m.content === 'string' ? m.content : (m.content || []).map((c) => c.text).join(''))).join('\n');
  if (/Contextual Word Helper/.test(sys)) {
    const w = tag(user, 'word'); return JSON.stringify({ headword: w.toLowerCase(), pos: 'noun', contextMeaningVi: `(mock) nghĩa của "${w}"`, contextMeaningEn: `(mock) meaning of ${w} in this sentence`, whyThisSense: '(mock) dựa vào các từ xung quanh', otherSenses: [], example: `This is a ${w}.`, collocations: [], register: 'neutral', nuance: '', commonMistakes: [], related: [], ipa: '', confidence: 0.5 });
  }
  if (/group conversation/.test(sys)) {
    let cast = []; try { cast = JSON.parse(tag(user, 'context')).cast || []; } catch {}
    return JSON.stringify({ turns: cast.slice(0, 2).map((c, i) => ({ speaker: c.id, line: i ? `I agree. Let's do it together.` : `That sounds like a good idea!` })), grammarStatus: 'not_applicable', correctedSentence: '', errors: [], explanation: '' });
  }
  if (/quality reviewer/.test(sys)) return JSON.stringify({ verdict: 'original_ok', explanationVi: '(mock) Phản hồi ban đầu có vẻ đúng.', revisedReply: '', revisedCorrection: '', errors: [] });
  if (!/<student_input/.test(user)) return /JSON/.test(sys) ? JSON.stringify({ reply: '(mock) Hello there!', topicStatus: 'smalltalk', correction: '', goalDone: false, remember: '', affinityDelta: 0, mood: 'friendly' }) : '(mock) Hello! Nice to see you.';
  const text = tag(user, 'student_input'); const mode = /mode="voice"/.test(user) ? 'voice' : 'typed';
  let ctx = {}; try { ctx = JSON.parse(tag(user, 'context')); } catch {}
  const g = G.check(text, { mode });
  const place = (ctx.knownPlaces || [])[0];
  const obj = (ctx.quest?.objectives || []).find((o) => (o.intents || []).length && I.evaluateObjective(text, o).met) || (ctx.quest?.objectives || []).find((o) => o.id === 'npc_goal' && text.split(/\s+/).length >= 5);
  return JSON.stringify(K.base({
    npcReply: `(mock) ${ctx.npc?.name ? 'I hear you.' : 'Okay.'} ${place ? `By the way, the ${place} is close to here.` : 'Tell me more!'}`,
    grammarStatus: g.status === 'incorrect' ? 'incorrect' : 'correct', originalSentence: text, correctedSentence: g.status === 'incorrect' ? g.corrected : text,
    errors: g.errors.map((e) => ({ type: e.type, wrong: e.wrong, right: e.right, explanationVi: e.explanationVi, rule: e.rule })), errorTypes: g.errorTypes,
    explanation: g.errors[0]?.explanationVi || '', naturalAlternative: '', similarExample: g.errors[0]?.example || '', vocabularySuggestions: [{ word: 'nearby', meaningVi: 'gần đây' }],
    contextStatus: 'on_topic', difficultyLevel: ctx.difficulty?.level || 'A2', questProgressSuggestion: obj ? { objectiveId: obj.id, achieved: true, evidence: text } : { objectiveId: '', achieved: false, evidence: '' }, uncertainty: 0.3, mood: 'friendly',
  }));
}
const up = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { let j = {}; try { j = JSON.parse(b); } catch {} const text = answer(j); setTimeout(() => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ id: 'msg_mock', type: 'message', role: 'assistant', model: 'claude-haiku-4-5-20251001', content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 800, output_tokens: 120 } })); }, 350); }); });
up.listen(0, '127.0.0.1', () => {
  const env = { ...process.env, ANTHROPIC_API_KEY: 'mock-key-not-real', ENABLE_PUBLIC_AI: '1', RATE_SESSION_PER_MIN: '60' };
  const { createApp } = require('../v114/server/app.cjs');
  const { server } = createApp({ env, baseURL: `http://127.0.0.1:${up.address().port}`, dataDir: null });
  const port = +process.env.PORT || 10115;
  server.listen(port, '127.0.0.1', () => console.log(`[DEV MOCK — not Claude] LifeQuest V114 on http://127.0.0.1:${port} (mock upstream ${up.address().port})`));
});
