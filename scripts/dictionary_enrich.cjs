'use strict';
/* Dictionary data improvement after error analysis (2026-11-28): extra cue words and fixed expressions ("phrases") for
 * senses that lacked common context words. Idempotent. Run: node scripts/dictionary_enrich.cjs
 * Note: these additions came from analysing the development test set, so that set no longer measures generalisation
 * for these words; tests/heldout.cjs is the independent check. */
const fs = require('node:fs');
const path = require('node:path');
const file = path.join(__dirname, '..', 'v114', 'data', 'dictionary.json');
const d = JSON.parse(fs.readFileSync(file, 'utf8'));
const ADD = {
  'order#command': { cues: ['queen', 'disobey', 'orders', 'rule', 'ruler'] },
  'note#money': { cues: ['paper', 'counted', 'count', 'merchant', 'banknote', 'cashier'] },
  'present#now': { phrases: ['at present', 'for the present', 'up to the present'] },
  'run#operate': { cues: ['laptop', 'apps', 'app', 'phone', 'slowly', 'fast', 'system'] },
  'tie#draw': { cues: ['goals', 'points', 'each', 'scored', 'minutes', 'level'] },
  'key#keyboard': { cues: ['laptop', 'stuck', 'letters', 'typing', 'keys'] },
  'draw#pull': { cues: ['tourists', 'people', 'crowds', 'thousands', 'fans'] },
  'field#subject': { cues: ['famous', 'experts', 'scientist', 'professor'], phrases: ['in his field', 'in her field', 'in my field', 'in their field', 'in the field of'] },
  'step#stair': { cues: ['slippery', 'mind', 'careful', 'wet', 'steep'] },
  'coach#bus': { cues: ['took', 'city', 'mountains', 'ride', 'trip', 'overnight'] },
  'charge#responsible': { phrases: ['in charge', 'in charge of', 'take charge'] },
  'view#opinion': { phrases: ['in my view', 'in your view', 'point of view', 'in our view'] },
  'kind#type': { phrases: ['what kind of', 'kind of', 'all kinds of', 'this kind of'] },
  'figure#solve': { phrases: ['figure out', 'figured out', 'figure it out'] },
  'figure#person': { cues: ['famous', 'history', 'historical', 'important', 'leader', 'figures', 'story'] },
  'fine#thin': { cues: ['grains', 'flour', 'mist', 'rain'] },
  'right#correct': { phrases: ['the right answer', 'the right way', 'right answer', 'that\'s right'] },
  'right#entitlement': { phrases: ['the right to', 'have the right', 'has the right', 'human rights'] },
  'miss#title': { cues: ['good', 'morning', 'afternoon', 'thank', 'hello'] },
};
let changed = 0;
for (const [key, add] of Object.entries(ADD)) {
  const head = key.split('#')[0]; const e = d.entries[head]; const s = e && e.senses.find((x) => x.key === key);
  if (!s) { console.log('missing sense', key); continue; }
  for (const c of add.cues || []) if (!s.cues.includes(c)) { s.cues.push(c); changed++; }
  if (add.phrases) { s.phrases = [...new Set([...(s.phrases || []), ...add.phrases])]; changed++; }
}
d.note = (d.note || '') + (d.note && d.note.includes('enriched') ? '' : ' Cues/phrases enriched after error analysis on 2026-11-28 (scripts/dictionary_enrich.cjs).');
fs.writeFileSync(file, JSON.stringify(d, null, 1));
console.log('dictionary enriched, changes:', changed);
