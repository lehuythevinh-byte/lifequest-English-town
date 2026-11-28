'use strict';
/* Independent (held-out) evaluation: cases written after the rules were tuned and never used to tune them.
 * It estimates how well the local layers generalise beyond the 582-case development set.
 * Usage: node tests/heldout.cjs   (also called by run-regression.cjs) */
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const T = require('../v114/shared/lqe-text.js');
const I = require('../v114/shared/lqe-intent.js');
const V = require('../v114/shared/lqe-validator.js');
const WS = require('../v114/shared/lqe-wordsense.js');
const K = require('../v114/shared/lqe-testkit.js');
function run(file = 'v114/data/heldout_eval.json') {
  const H = JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'v114/data/dictionary.json'), 'utf8')).entries;
  const results = [];
  for (const c of H.wordhelper) { const e = dict[c.word] || dict[T.stem(c.word)]; const got = e ? WS.choose(e, c.word, c.sentence).sense.key : 'missing'; results.push({ id: c.id, category: 'wordhelper', status: got === c.expectedSense ? 'PASS' : 'FAIL', actual: got, expected: c.expectedSense }); }
  for (const c of H.intent) { const g = I.preserved(c.sentence, c.good).preserved; const missed = c.bad.filter((b) => I.preserved(c.sentence, b.text).preserved); results.push({ id: c.id, category: 'intent', status: g && !missed.length ? 'PASS' : 'FAIL', actual: `good=${g ? 'kept' : 'flagged'}; missed=${missed.map((m) => m.violation).join(',') || 'none'}` }); }
  for (const c of H.multiturn) {
    const ctx = { studentText: c.finalPlayer, level: 'B1', npc: { name: c.npcName }, recentNpcLines: c.turns.map((t) => t.npc), recentTurns: c.turns.flatMap((t) => [{ role: 'student', text: t.player }, { role: 'npc', text: t.npc }]), historyLen: c.turns.length * 2, knownPlaces: [], allKnownPlaces: [] };
    const want = K.BAD_TO_CODE[c.badType] || [];
    const g = V.validate(K.base({ npcReply: c.goodReply }), ctx), b = V.validate(K.base({ npcReply: c.badReply }), ctx);
    const goodOk = !['REGENERATE', 'FALLBACK', 'BLOCK'].includes(g.verdict) && !want.some((x) => g.codes.includes(x)); const badOk = want.some((x) => b.codes.includes(x)) || b.verdict === 'BLOCK';
    results.push({ id: c.id, category: 'multiturn', status: goodOk && badOk ? 'PASS' : 'FAIL', actual: `good=${g.verdict}(${g.codes.join(',')}) bad=${b.verdict}(${b.codes.join(',')})` });
  }
  const by = {}; for (const r of results) { const x = (by[r.category] ||= { PASS: 0, FAIL: 0, total: 0 }); x[r.status]++; x.total++; }
  return { file, version: H.version, note: H.note, byCategory: by, total: results.length, PASS: results.filter((r) => r.status === 'PASS').length, results };
}
if (require.main === module) { const r = run(process.argv[2]); console.log(`Held-out: ${r.PASS}/${r.total} PASS`, JSON.stringify(r.byCategory)); for (const x of r.results.filter((y) => y.status === 'FAIL')) console.log(' ', x.id, x.category, x.actual, x.expected ? '(want ' + x.expected + ')' : ''); }
module.exports = { run };
