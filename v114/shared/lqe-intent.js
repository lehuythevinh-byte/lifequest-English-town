/* LifeQuest V114 · Intent Preservation Engine + intent-based objective matching + grammar-structure checks.
 * preserved(original, corrected) compares meaning features (negation, subject, tense frame, modality, certainty,
 * opinion polarity, numbers, places, content words). A correction may fix form but must not change these. */
(function (root, factory) {
  const dep = (n, f) => (typeof module === 'object' && module.exports) ? require(f) : root.LQE[n];
  const mod = factory(dep('Text', './lqe-text.js'), dep('Lexicon', './lqe-lexicon.js'));
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.LQE = root.LQE || {}; root.LQE.Intent = mod; }
})(typeof self !== 'undefined' ? self : this, function (T, L) {
  'use strict';
  const FUNCTION_EXTRA = new Set('am is are was were be been being do does did have has had will would shall should can could may might must a an the to of not no'.split(' '));
  const WORDFORM = { good: 'well', well: 'good', beauty: 'beautiful', beautiful: 'beauty', interesting: 'interested', interested: 'interesting', exciting: 'excited', excited: 'exciting', boring: 'bored', bored: 'boring', happiness: 'happy', information: 'informations', advice: 'advices', me: 'i', i: 'me', us: 'we', we: 'us' };

  const SUFFIX = /^(|s|es|ed|d|ing|er|ers|est|ly|ful|fully|ness|ment|ments|ion|ions|ive|al|ally|ic|ous|y|ity|ies)$/;
  function family(a, b) { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; if (i < 4) return false; const ra = a.slice(i), rb = b.slice(i); return (SUFFIX.test(ra) || SUFFIX.test(rb)) && ra.length <= 5 && rb.length <= 5 && !(KIN.has(a) && KIN.has(b)); }
  const KIN = new Set('grandfather grandmother grandson granddaughter father mother brother sister son daughter uncle aunt nephew niece husband wife boyfriend girlfriend king queen prince princess man woman boy girl'.split(' '));
  const CONF = new Map();
  for (const g of ['make do have take give get', 'say said tell told speak talk', 'borrow lend', 'lose lost miss missed loose', 'remember remind', 'open turn switch close', 'strong heavy', 'expensive high costly', 'cheap low', 'hear listen', 'see watch look', 'bring take', 'learn study', 'win beat', 'rob steal', 'fun funny', 'arrive reach get', 'wear put dress', 'job work', 'travel trip journey', 'house home', 'big large great', 'small little', 'very really so too', 'many much', 'few little', 'way weigh', 'sale sail', 'hello hi hey excuse', 'wish want hope', 'until by before', 'since for ago', 'by with', 'in on at into', 'want wanna', 'give gimme', 'going gonna'].map((x) => x.split(' '))) for (const a of g) { const set = CONF.get(a) || new Set(); g.forEach((b) => b !== a && set.add(b)); CONF.set(a, set); }
  // vocatives, greetings and politeness markers are not propositional content (register corrections add or remove them)
  const REGISTER_NOISE = /\b(as soon as possible|asap|excuse me|hey you|you there|hey|yo|hi|hello|dear|sir|madam|ma'am|boss|dude|mate|bro|guys|old man|please|kindly|thanks|thank you|if you don't mind|could you|would you|can you|will you|would you mind)\b/g;
  const IGNORE = new Set('until since by during within across along around about over through toward towards upon onto into than as like for from with of to at in on'.split(' '));
  const DAYS = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)$/;
  function tokens(s) { return T.words(T.expand(s)); }
  // irregular noun plurals: a correction "three loaf" → "three loaves" fixes form, not meaning
  const IRR_PL = { child: 'children', man: 'men', woman: 'women', foot: 'feet', tooth: 'teeth', mouse: 'mice', person: 'people', goose: 'geese', ox: 'oxen', die: 'dice', cactus: 'cacti', fungus: 'fungi', crisis: 'crises', analysis: 'analyses', phenomenon: 'phenomena', criterion: 'criteria' };
  const IRR_SG = Object.fromEntries(Object.entries(IRR_PL).map(([s, p]) => [p, s]));
  function plural(a, b) {
    if (IRR_PL[a] === b || IRR_SG[a] === b) return true;
    const [s, p] = a.length < b.length ? [a, b] : [b, a];
    if (/(f|fe)$/.test(s) && p === s.replace(/(f|fe)$/, 'ves')) return true; // loaf/loaves, knife/knives
    if (/[^aeiou]y$/.test(s) && p === s.slice(0, -1) + 'ies') return true; // city/cities
    if (/(s|x|z|ch|sh|o)$/.test(s) && p === s + 'es') return true; // box/boxes, potato/potatoes
    return false;
  }
  function sameWord(a, b) {
    if (a === b) return true;
    if (plural(a, b)) return true;
    const sa = T.stem(a), sb = T.stem(b);
    if (sa === sb) return true;
    const fa = L.form.get(a), fb = L.form.get(b);
    if (fa && fb && fa.base === fb.base) return true;
    if (WORDFORM[a] === b) return true;
    if (L.homophoneOf.get(a)?.has(b)) return true;
    if (L.MISSPELL[a] === b || L.MISSPELL[b] === a) return true;
    if (family(a, b)) return true; // word-form family (interesting/interested, beauty/beautiful)
    if (CONF.get(a)?.has(b)) return true; // confusable pair: a correction may swap them (make/do, say/tell, borrow/lend…)
    const ba = L.form.get(a)?.base || a, bb = L.form.get(b)?.base || b;
    if (CONF.get(ba)?.has(bb)) return true; // did→made: compare confusable verbs by lemma
    if (ba.length > 3 && bb.length > 3 && ba.slice(0, 2) === bb.slice(0, 2) && T.lev(ba, bb) <= 1) return true; // loose/lose→lost
    return a.length > 3 && b.length > 3 && T.similar(a, b) && !(KIN.has(a) && KIN.has(b)); // spelling fix
  }
  function features(s0) {
    const s = String(s0 ?? '');
    const clean = T.expand(s).replace(/\bwanna\b/g, 'want to').replace(/\bgonna\b/g, 'going to').replace(/\bgotta\b/g, 'have to').replace(/\bgimme\b/g, 'give me').replace(/\bkinda\b/g, 'kind of').replace(REGISTER_NOISE, ' ');
    const tw = T.words(clean), text = ' ' + tw.join(' ') + ' ', raw = T.norm(s);
    const neg = tw.some((w) => L.NEGATORS.includes(w));
    const subj = new Set(); const subjCount = {};
    tw.forEach((w, i) => {
      const x = L.OBJ_TO_SUBJ[w] || w;
      if (L.PRONOUN_SUBJECTS.includes(x) && w !== 'it') { subj.add(x); subjCount[x] = (subjCount[x] || 0) + 1; }
      if (['my', 'our', 'your', 'his', 'her', 'their'].includes(w) && tw[i + 1] && !FUNCTION_EXTRA.has(tw[i + 1])) subj.add(w + ' ' + T.stem(tw[i + 1]));
    });
    const tense = new Set();
    const irrealisAt = tw.findIndex((w, i) => w === 'wish' || (w === 'if' && /^(i|you|he|she|it|we|they)$/.test(tw[i + 1] || '')) || (w === 'rather' && tw[i - 1] === 'would'));
    tw.forEach((w, i) => {
      const prev = tw[i - 1] || '';
      if (irrealisAt >= 0 && i > irrealisAt && /^(had|were|was|knew|could|did|went|lived|owned|spoke|lived|got)$/.test(w)) return; // subjunctive / unreal past
      if (/^could$/.test(w) && /^(i|we|he|she|they|you|it)$/.test(prev) && !/\?/.test(s)) tense.add('modal_past');
      if (/^(did|was|were|had)$/.test(w)) tense.add('past');
      else if (/^(will|shall)$/.test(w) || (w === 'going' && tw[i + 1] === 'to' && tw[i + 2] && L.form.get(tw[i + 2])?.kind === 'base')) tense.add('future');
      else { const f = L.form.get(w); if (f && f.kind === 'past' && !/^(am|is|are|be|been|get|got|feel|look|seem|was|were|have|has|had|very|so|too)$/.test(prev)) tense.add('past'); }
    });
    const pastTime = L.PAST_TIME.test(clean), futureTime = L.FUTURE_TIME.test(clean); // politeness phrases ("as soon as possible") are not time frames
    const modal = new Set(Object.entries(L.MODAL_CLASSES).filter(([, re]) => re.test(text)).map(([k]) => k));
    if (/\b(should|ought to|had better|'d better)\b/.test(text)) { modal.add('advice'); if (!/\b(must|have to|has to|had to|need to|needs to|got to|need|needs)\b/.test(text)) modal.delete('obligation'); }
    if (/\b(need|needs|needed)\b/.test(text)) modal.add('obligation');
    const hedge = L.HEDGES.test(text), certain = L.CERTAIN.test(text);
    const pos = tw.filter((w) => L.POSITIVE.includes(w)).length, negW = tw.filter((w) => L.NEGATIVE.includes(w)).length;
    const nums = new Set();
    for (const w of tw) { if (/^\d+(\.\d+)?$/.test(w)) nums.add(+w); else if (L.NUMBER_WORDS[w] !== undefined) nums.add(L.NUMBER_WORDS[w]); }
    const quants = new Set(L.QUANT_WORDS.filter((q) => text.includes(' ' + q + ' ')).map((q) => q.replace(/^a /, '')).map((q) => ({ lots: 'many', 'lots of': 'many', 'lot of': 'many', 'a lot of': 'many' }[q] || q)));
    const places = new Set(tw.filter((w) => L.PLACE_NOUNS.includes(w)).map(T.stem));
    const proper = new Set();
    { const re = /\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*/g; let m; while ((m = re.exec(s))) { const p = m[0]; const before = s.slice(0, m.index).trim(); const initial = !before || /[.!?:"]$/.test(before); if (/^(I|I'm|I'll|I've|I'd)$/.test(p) || (initial && !/\s/.test(p)) || DAYS.test(p.toLowerCase())) continue; proper.add(p.toLowerCase()); } }
    const plurals = new Set();
    tw.forEach((w, i) => { const d = tw[i - 1] || ''; if (/^(the|my|your|his|her|our|their|this|that|a|an|one)$/.test(d) && !/s$/.test(w)) plurals.add('sg:' + w); else if (/^(the|my|your|his|her|our|their|these|those)$/.test(d) && /[^s]s$/.test(w)) plurals.add('pl:' + w.slice(0, -1)); });
    const content = T.contentWords(clean).filter((w) => !IGNORE.has(w));
    return { tw, neg, subj, subjCount, tense, pastTime, futureTime, modal, hedge, certain, pos, negW, nums, quants, places, proper, content, plurals, irrealis: irrealisAt >= 0 };
  }
  const setDiff = (a, b) => [...a].filter((x) => ![...b].some((y) => x === y));

  function preserved(original, corrected) {
    const o = features(original), c = features(corrected), v = [];
    if (T.cmp(original) === T.cmp(corrected)) return { preserved: true, violations: [], unchanged: true };
    const push = (type, detail) => { if (!v.some((x) => x.type === type)) v.push({ type, detail }); };
    const has = (t) => v.some((x) => x.type === t);
    if (o.neg !== c.neg) push('negation_flip', o.neg ? 'Câu gốc phủ định nhưng câu sửa khẳng định.' : 'Câu sửa thêm phủ định.');
    // subject: a pronoun / possessive phrase disappears while another appears (counted, so "I…I" → "I…we" is caught)
    const sameSubj = (x, y) => x.split(' ')[0] === y.split(' ')[0] && sameWord(x.split(' ').pop(), y.split(' ').pop());
    const subjMissing = setDiff(o.subj, c.subj).filter((x) => ![...c.subj].some((y) => sameSubj(x, y)));
    const subjAdded = setDiff(c.subj, o.subj).filter((x) => ![...o.subj].some((y) => sameSubj(x, y)));
    const grew = Object.keys(c.subjCount).filter((p) => (c.subjCount[p] || 0) > (o.subjCount[p] || 0));
    const shrank = Object.keys(o.subjCount).filter((p) => (c.subjCount[p] || 0) < o.subjCount[p]);
    if ((subjMissing.length && subjAdded.length) || (grew.length && shrank.some((q) => !grew.includes(q)))) push('subject_change', `${subjMissing.join(', ') || shrank.join(', ')} → ${subjAdded.join(', ') || grew.join(', ')}`);
    // tense frame: the time the student meant must not move. A past/future time word in the original anchors it.
    const frame = (f) => (f.pastTime ? 'past' : f.futureTime ? 'future' : f.tense.has('past') ? 'past' : f.tense.has('future') ? 'future' : 'present');
    if (frame(o) !== frame(c)) push('tense_change', `${frame(o)} → ${frame(c)}`);
    else if (!o.tense.has('modal_past') && c.tense.has('modal_past') && /\bcan\b/.test(T.expand(original))) push('tense_change', 'can → could (thời điểm bị dời về quá khứ)');
    else if (o.pastTime !== c.pastTime || o.futureTime !== c.futureTime) push('dropped_info', 'Mốc thời gian bị thay đổi hoặc bị bỏ.');
    const modAdd = setDiff(c.modal, o.modal), modDrop = setDiff(o.modal, c.modal);
    if ((modAdd.includes('obligation') && !o.modal.has('obligation')) || (modDrop.includes('desire') && modAdd.length) || (modDrop.includes('ability') && modAdd.includes('obligation')) || (modDrop.includes('obligation') && modAdd.length) || (modDrop.includes('advice') && modAdd.includes('obligation')) || (modAdd.includes('advice') && !o.modal.has('advice')))
      push('modality_change', `${[...o.modal].join('/') || 'none'} → ${[...c.modal].join('/') || 'none'}`);
    if ((o.hedge && !c.hedge) || (!o.hedge && c.hedge) || (!o.certain && c.certain) || (o.certain && !c.certain)) push('certainty_change', 'Mức độ chắc chắn bị thay đổi.');
    const oPol = Math.sign(o.pos - o.negW), cPol = Math.sign(c.pos - c.negW);
    if (oPol !== 0 && cPol !== 0 && oPol !== cPol && o.neg === c.neg) push('opinion_change', 'Quan điểm (thích/ghét, đồng ý/phản đối) bị đảo.');
    // numbers: a number word that only "appears" because a homophone was fixed (for→four) is not a change
    const homNum = { 4: ['for', 'fore'], 2: ['to', 'too'], 1: ['won'], 8: ['ate'] };
    const cNums = new Set([...c.nums].filter((n) => !(homNum[n] || []).some((w) => o.tw.includes(w))));
    const numsChanged = setDiff(o.nums, cNums).length || setDiff(cNums, o.nums).length;
    const qa = setDiff(o.quants, c.quants).filter((q) => ![...c.quants].some((r) => sameWord(q, r)));
    const qb = setDiff(c.quants, o.quants).filter((q) => ![...o.quants].some((r) => sameWord(q, r)));
    const pluralized = [...c.plurals].filter((p) => p.startsWith('pl:') && o.plurals.has('sg:' + p.slice(3)));
    if (numsChanged || (qa.length && qb.length) || pluralized.length) push('number_change', `${[...o.nums, ...o.quants].join(',')} → ${[...cNums, ...c.quants].join(',')}${pluralized.length ? ' (số ít → số nhiều: ' + pluralized.map((p) => p.slice(3)).join(', ') + ')' : ''}`);
    // content words: what was added / dropped, ignoring spelling fixes, word-form changes and confusable swaps
    // compound spelling: "school yard" ↔ "schoolyard", "foot ball" ↔ "football" is one word written two ways
    const compound = (f, g) => { const parts = new Set(), whole = new Set(); f.tw.forEach((w, i) => { const n = f.tw[i + 1]; if (n && g.tw.includes(w + n)) { parts.add(w); parts.add(n); whole.add(w + n); } }); return { parts, whole }; };
    const split = compound(o, c), joined = compound(c, o);
    const added = c.content.filter((w) => !split.whole.has(w) && !joined.parts.has(w) && !o.content.some((x) => sameWord(x, w)) && !o.tw.some((x) => sameWord(x, w)));
    const dropped = o.content.filter((w) => !split.parts.has(w) && !joined.whole.has(w) && !c.content.some((x) => sameWord(x, w)) && !c.tw.some((x) => sameWord(x, w)));
    const placeAdd = setDiff(c.places, o.places).filter((p) => ![...o.places].some((q) => sameWord(p, q)));
    const placeDrop = setDiff(o.places, c.places).filter((p) => ![...c.places].some((q) => sameWord(p, q)));
    const properAdd = setDiff(c.proper, o.proper).filter((p) => ![...o.proper].some((q) => sameWord(p, q) || T.similar(p, q)));
    const properDrop = setDiff(o.proper, c.proper).filter((p) => ![...c.proper].some((q) => sameWord(p, q) || T.similar(p, q)));
    if ((placeAdd.length && placeDrop.length) || (properAdd.length && properDrop.length && !has('subject_change'))) push('location_change', `${[...placeDrop, ...properDrop].join(', ')} → ${[...placeAdd, ...properAdd].join(', ')}`);
    else {
      const neutral = (w) => L.NUMBER_WORDS[w] === undefined && !Object.values(L.MODAL_CLASSES).some((re) => re.test(' ' + w + ' ')) && !L.HEDGES.test(' ' + w + ' ') && !L.CERTAIN.test(' ' + w + ' ') && !L.PAST_TIME.test(w) && !L.FUTURE_TIME.test(w) && !(has('opinion_change') && (L.POSITIVE.includes(w) || L.NEGATIVE.includes(w)));
      const meaningAdded = added.filter(neutral), meaningDropped = dropped.filter(neutral);
      if (meaningAdded.length && meaningDropped.length && !has('opinion_change') && !has('subject_change')) push('object_change', `${meaningDropped.join(', ')} → ${meaningAdded.join(', ')}`);
      else if (meaningAdded.length && !has('opinion_change')) push('added_fact', `Thêm: ${meaningAdded.join(', ')}`);
      else if (meaningDropped.length && !has('dropped_info')) push('dropped_info', `Mất: ${meaningDropped.join(', ')}`);
    }
    // role swap: the same content words in a different order, far apart ("prefer tea to coffee" → "prefer coffee to tea")
    if (!v.length) {
      // only words with exactly one counterpart on each side (speak/speaking twice would be ambiguous)
      const one = (f, w) => f.content.filter((x) => sameWord(x, w)).length === 1;
      const seq = (f, other) => f.content.filter((w, i, a) => a.indexOf(w) === i && one(f, w) && one(other, w));
      const so = seq(o, c);
      const posIn = (f, w) => f.content.findIndex((x) => sameWord(x, w));
      outer: for (let i = 0; i < so.length; i++) for (let j = i + 1; j < so.length; j++) {
        const a = so[i], b = so[j]; const gap = Math.abs(o.tw.indexOf(b) - o.tw.indexOf(a));
        if (gap >= 3 && posIn(c, a) > posIn(c, b)) { push(o.pos || o.modal.has('desire') || /\b(rather|prefer|than)\b/.test(o.tw.join(' ')) ? 'opinion_change' : 'object_change', `Đảo vai trò: ${a} ↔ ${b}`); break outer; }
      }
    }
    return { preserved: v.length === 0, violations: v, unchanged: false };
  }

  // ----- intent-based objective matching (AND of OR-groups; any wording that carries the intent counts) -----
  function matchGroups(text, groups) {
    const tw = T.words(T.expand(text));
    const matched = [], missing = [];
    (groups || []).forEach((g, i) => { const alts = Array.isArray(g) ? g : [g]; const hit = alts.find((p) => T.phraseIn(tw, p)); hit ? matched.push({ group: i, phrase: hit }) : missing.push(i); });
    return { ok: missing.length === 0 && (groups || []).length > 0, matched, missing };
  }
  const STRUCTURES = {
    present_simple: (t) => /\b(i|you|we|they|he|she|it|[a-z]+s?)\s+(?!will|would|was|were|did)(am|is|are|do|does|[a-z]+s|like|love|want|need|live|work|go|play|have|eat|drink|get|make|take|open|close|start|walk|study|read|watch|sell|buy|teach|help)\b/.test(t) && !/\b(will|going to|yesterday|ago)\b/.test(t),
    past_simple: (t) => /\b(was|were|did|had)\b/.test(t) || T.words(t).some((w) => L.form.get(w)?.kind === 'past') || /\b\w+ed\b/.test(t),
    past_continuous: (t) => /\b(was|were)\s+(not\s+)?\w+ing\b/.test(t),
    while_when: (t) => /\b(while|when)\b/.test(t) && /\b(was|were|did|had|\w+ed)\b/.test(t),
    polite_modal: (t) => /\b(could|would|may|might|can) (i|you|we)\b|\bwould you mind\b|\bwould like\b|\bi'?d like\b|\bplease\b/.test(t),
    should_advice: (t) => /\b(should|ought to|had better|you'?d better|why don'?t you|how about|i suggest|i recommend|if i were you)\b/.test(t),
    i_wish: (t) => /\bi wish\b/.test(t),
    if_i_were: (t) => /\bif i were\b/.test(t),
    conditional_2: (t) => /\bif\b.+\b(would|could|might)\b|\b(would|could|might)\b.+\bif\b/.test(t) && /\b(were|had|did|\w+ed|knew|went|could|was)\b/.test(t),
    comparative: (t) => /\b\w+er than\b|\bmore \w+ than\b|\bless \w+ than\b|\bthe (most|least) \w+|\bthe \w+est\b|\bas \w+ as\b|\btoo \w+ to\b|\b\w+ enough\b|\b(better|worse) than\b|\b(best|worst)\b/.test(t),
    countable_uncountable: (t) => /\bhow (much|many)\b|\ba (piece|bottle|cup|bag|kilo|box|loaf|glass|bowl|slice) of\b|\b(some|any|a few|a little|much|many|a lot of|lots of)\b/.test(t),
    future_will_going: (t) => /\b(will|won'?t|shall)\b|'ll\b|\b(am|is|are|'m|'re|'s) (not )?going to\b/.test(t),
    imperative_directions: (t) => /\b(turn|go|walk|take|cross|follow|keep|head)\b.*\b(left|right|straight|along|past|across|corner|until|down|up)\b/.test(t),
    there_is_are: (t) => /\bthere (is|are|was|were|isn'?t|aren'?t)\b|\bthere'?s\b/.test(t),
    present_perfect: (t) => /\b(have|has|'ve|'s) (not |never |already |just |ever )?(been|\w+ed|done|seen|gone|made|taken|eaten|written|found|met|bought|built|known|given|had|heard|left|lost|read|said|sold|sent|spent|told|thought|won)\b/.test(t),
  };
  function hasStructure(text, key) { const f = STRUCTURES[key]; return f ? !!f(T.expand(text) + ' ' + T.norm(text)) : true; }
  function evaluateObjective(text, objective) {
    const m = matchGroups(text, objective.intents);
    const grammarOk = objective.grammarCheck ? hasStructure(text, objective.grammarCheck) : true;
    return { met: m.ok && grammarOk, intentMet: m.ok, grammarOk, matched: m.matched, missing: m.missing };
  }
  return { preserved, features, sameWord, matchGroups, hasStructure, evaluateObjective, STRUCTURES };
});
