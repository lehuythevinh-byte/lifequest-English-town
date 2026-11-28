/* LifeQuest V114 · offline word-sense selection for the Word Helper (used when Claude is unavailable, and by the tests).
 * Evidence, strongest first:
 *  1. part of speech from the word's position ("my watch" → noun, "started to ring" → verb, "is so light" → adjective),
 *  2. a fixed phrase shared with a sense's example ("in charge of", "at present"),
 *  3. the sense's cue words (more weight near the clicked word) and the words of its definition/example.
 * Ties keep the dictionary order. */
(function (root, factory) {
  const dep = (n, f) => (typeof module === 'object' && module.exports) ? require(f) : root.LQE[n];
  const mod = factory(dep('Text', './lqe-text.js'), dep('Lexicon', './lqe-lexicon.js'));
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.LQE = root.LQE || {}; root.LQE.WordSense = mod; }
})(typeof self !== 'undefined' ? self : this, function (T, L) {
  'use strict';
  const DET = /^(a|an|the|my|your|his|her|its|our|their|this|that|these|those|some|any|each|every|no|another|two|three|several|few|whose|which|what)$/;
  const AUX = /^(can|could|will|would|should|may|might|must|shall|cannot|can't|couldn't|won't|wouldn't|shouldn't|mustn't|don't|doesn't|didn't|do|does|did|to|let's|lets|please|'ll)$/;
  const BE = /^(is|am|are|was|were|be|been|being|isn't|aren't|wasn't|weren't|'s|'m|'re|seem|seems|seemed|look|looks|looked|feel|feels|felt|stay|stays|stayed|became|become|get|gets|got)$/;
  const INTENS = /^(so|very|too|really|quite|not|rather|pretty|extremely|still|always|never|n't)$/;
  const SUBJ = /^(i|you|he|she|it|we|they|who)$/;
  const PREP = /^(in|on|at|of|for|with|from|by|into|onto|over|under|near|about|through|across|after|before|during|without|between|around|behind|beside)$/;
  const MOTION = /^(go|goes|went|come|came|back|way|next|close|closer|due|according|used)$/;
  const OBJ = /^(you|me|him|her|us|them|everyone|everybody|someone|somebody)$/;
  const DIR_VERB = /^(turn|turns|turned|turning|go|goes|going|keep|keeps|kept|bear|look|looked|move|moved|veer|head|heading|swing|steer|walk|drive|drove|swerve|swerved|stay)$/;
  const QUANT = /^(\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|hundred|only|any|some|no|few|little|much|many|nothing|none|plenty|enough|more|several)$/;
  const LEAVE_NEXT = /^(early|late|home|ago|already|the|a|an|his|her|their|my|our|your|school|work|yesterday|together|quickly|soon|immediately|without|after|before|when|because)$/;
  const isVerbForm = (w) => { const f = L.form.get(w); return !!f && f.kind !== 'base'; };
  // raw tokens keep capitals (for titles such as "Miss Hoa") and possessives ("queen's order")
  // punctuation is kept as its own token so that "Every summer, the waterfall draws…" knows where the clause starts
  function rawTokens(sentence) { return (String(sentence).match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)?|[,.;:!?]/g) || []); }
  const CONTRACT = /^(let's|it's|that's|he's|she's|what's|there's|here's|who's|where's)$/;
  const ADJ_SUFFIX = /(ous|ful|ive|ic|able|ible|less|ish)$/;
  const matchTok = (x, word) => { const w = String(word).toLowerCase(); return T.stem(x) === T.stem(w) || x === w || x.replace(/(ed|es|s|ing|d)$/, '') === w.replace(/e$/, '') || (L.form.get(x) && L.form.get(x).base === (L.form.get(w)?.base || w)); };
  const isAdjLike = (w) => L.POSITIVE.includes(w) || L.NEGATIVE.includes(w) || /^(old|new|big|small|young|little|huge|tiny|whole|only|first|last|next|other|famous|local|main|special|real|same|different|red|blue|green|black|white|long|short|high|low)$/.test(w) || (ADJ_SUFFIX.test(w) && w.length > 5 && !L.form.get(w));
  function guessPos(sentence, word) {
    const raw = rawTokens(sentence); const ws = raw.map((w) => w.toLowerCase().replace(/’/g, "'"));
    const at = ws.findIndex((x) => matchTok(x, word));
    if (at < 0) return { pos: null, at };
    const P = (i) => ws[i] || '';
    const tok = ws[at], prev = P(at - 1), prev2 = P(at - 2), next = P(at + 1);
    const punct = (w) => /^[,.;:!?]$/.test(w);
    const clauseStart = (i) => i <= 0 || punct(P(i - 1)) || /^(and|but|so|when|while|because|if|then)$/.test(P(i - 1));
    const inflected = /ed$/.test(tok) || (/s$/.test(tok) && tok !== String(word).toLowerCase() && !/ss$/.test(tok)) || L.form.get(tok)?.kind === 'past';
    if (at > 0 && !/^[.!?]$/.test(prev) && /^[A-Z]/.test(raw[at]) && /^[A-Z]/.test(raw[at + 1] || '')) return { pos: 'noun', at, why: 'title' };
    // "kind of you/him to help", "very kind of her" = nice; "a kind of fruit" = type
    if (tok === 'kind' && next === 'of' && (OBJ.test(P(at + 2)) || INTENS.test(prev) || BE.test(prev))) return { pos: 'adjective', at, why: 'kind of + person' };
    if (/^(kind|sort|type)$/.test(tok) && next === 'of') return { pos: 'noun', at, why: 'X of' };
    // "turn left", "keep right": a direction after a movement verb, not the past of "leave"
    if (/^(left|right)$/.test(tok) && DIR_VERB.test(prev)) return { pos: 'adjective', at, why: 'movement verb + direction', hint: 'direction' };
    if (tok === 'left' && (!next || punct(next) || next === 'over')) return { pos: 'adjective', at, why: 'N left' };
    // "two tickets left for…", "only a little milk left in the jug": a quantity before it means "remaining"
    if (tok === 'left' && !SUBJ.test(prev) && !LEAVE_NEXT.test(next) && [1, 2, 3].some((k) => QUANT.test(P(at - k)))) return { pos: 'adjective', at, why: 'quantity + N left', hint: 'remaining' };
    if (/'s$/.test(prev) && !CONTRACT.test(prev) && !SUBJ.test(prev.replace(/'s$/, ''))) return { pos: 'noun', at, why: 'possessive' };
    if (DET.test(prev) || prev === 'one') {
      // "the right answer": a word between a determiner and a noun is a modifier
      if (next && !punct(next) && !T.STOP.has(next) && !PREP.test(next) && (!L.form.get(next) || L.form.get(next).kind === 'base') && next !== 'to') return { pos: 'adjective', at, why: 'determiner + _ + noun' };
      return { pos: 'noun', at, why: 'determiner' };
    }
    if (DET.test(prev2) && !punct(prev) && !isVerbForm(prev) && !AUX.test(prev) && !PREP.test(prev) && !BE.test(prev)) {
      // "The guide pointed…" (subject + verb at the start of a clause) vs "counted the paper notes" (object noun)
      if (inflected && !isAdjLike(prev) && clauseStart(at - 2)) return { pos: 'verb', at, why: 'subject + verb' };
      return { pos: 'noun', at, why: 'determiner + modifier' };
    }
    if (AUX.test(prev) && !(prev === 'to' && MOTION.test(prev2))) return { pos: 'verb', at, why: 'after auxiliary/to' };
    if (SUBJ.test(prev) && AUX.test(prev2)) return { pos: 'verb', at, why: 'question with auxiliary' };
    if (BE.test(prev) || (INTENS.test(prev) && BE.test(prev2))) return { pos: 'adjective', at, why: 'after be' };
    if (isAdjLike(prev) && !punct(prev)) return { pos: 'noun', at, why: 'adjective + _' };
    const subjectBefore = SUBJ.test(prev) || (/^[A-Z]/.test(raw[at - 1] || '') && !DET.test(prev) && !T.STOP.has(prev)) || (prev && !punct(prev) && !DET.test(prev) && !PREP.test(prev) && !AUX.test(prev) && !BE.test(prev) && !L.form.get(prev) && !T.STOP.has(prev));
    if (inflected && subjectBefore) return { pos: 'verb', at, why: 'inflected after subject' };
    return { pos: null, at };
  }
  // stem key that also joins lemma forms ("scored" ~ "score", "won" ~ "win")
  const SK = (w) => { const b = L.form.get(w)?.base || w; return T.stem(b).replace(/e$/, ''); };
  function choose(entry, word, sentence) {
    const senses = (entry && entry.senses) || [];
    if (senses.length < 2 || !sentence) return { sense: senses[0], score: 0, ranked: senses, margin: 0 };
    const g = guessPos(sentence, word);
    let pool = senses;
    if (g.pos) { const want = g.pos === 'adjective' ? ['adjective'] : [g.pos]; const f = senses.filter((s) => want.includes(s.pos)); if (f.length) pool = f; }
    if (g.hint) { const h = pool.filter((s) => s.key.endsWith('#' + g.hint)); if (h.length) pool = h; }
    const ws = T.words(sentence); const head = SK(T.words(word)[0] || '');
    let at = ws.findIndex((x) => matchTok(x, word)); if (at < 0) at = ws.findIndex((x) => T.similar(x, word)); // exact form first ("fine", not "mine")
    const ctx = ws.map((x, j) => ({ s: SK(x), near: at >= 0 && Math.abs(j - at) <= 5, adj: at >= 0 && Math.abs(j - at) === 1, j })).filter((x) => x.j !== at && !T.STOP.has(ws[x.j]) && x.s !== head);
    const sentNorm = ' ' + ws.join(' ') + ' ';
    // n-grams (2–3 words) around the clicked word, matched against each sense's example sentence
    const grams = []; if (at >= 0) for (let a = Math.max(0, at - 2); a <= at; a++) for (let len = 2; len <= 3; len++) { const b = a + len; if (b > at && b <= ws.length && a <= at) grams.push(ws.slice(a, b).join(' ')); }
    const scored = pool.map((sn) => {
      const cues = new Set((sn.cues || []).map((c) => SK(c)));
      const weak = new Set([...T.contentWords(sn.en || ''), ...T.contentWords(sn.example || '')].map(SK).filter((w) => w !== head && !cues.has(w)));
      // the word right next to the clicked word says the most ("fine dust", "paper notes")
      let sc = 0; for (const x of ctx) { if (cues.has(x.s)) sc += (x.near ? 2 : 1) + (x.adj ? 1 : 0); else if (weak.has(x.s)) sc += x.near ? 0.75 : 0.4; }
      // fixed expressions listed for the sense ("at present", "in charge of", "in my view")
      if ((sn.phrases || []).some((ph) => sentNorm.includes(' ' + T.words(ph).join(' ') + ' '))) sc += 5;
      const ex = ' ' + T.words(sn.example || '').join(' ') + ' ';
      if (grams.some((gm) => gm.split(' ').some((w) => !T.STOP.has(w) || /^(in|at|of|kind)$/.test(w)) && gm.split(' ').length >= 2 && ex.includes(' ' + gm + ' ') && gm.split(' ').filter((w) => T.STOP.has(w)).length >= 1)) sc += 3;
      return { sn, sc, i: senses.indexOf(sn) };
    }).sort((a, b) => b.sc - a.sc || a.i - b.i);
    return { sense: scored[0].sn, score: scored[0].sc, ranked: [...scored.map((x) => x.sn), ...senses.filter((s) => !pool.includes(s))], margin: scored[0].sc - (scored[1]?.sc || 0), pos: g.pos, posWhy: g.why };
  }
  return { choose, guessPos };
});
