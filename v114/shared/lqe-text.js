/* LifeQuest V114 · shared text utilities (browser + Node). No dependencies. */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.LQE = root.LQE || {}; root.LQE.Text = mod; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const tidy = (s) => String(s ?? '')
    .replace(/[‘’ʼ´`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
  const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  const norm = (s) => fold(tidy(s)).toLowerCase();
  const words = (s) => norm(s).match(/[a-z0-9]+(?:'[a-z]+)?/g) || [];

  const CONTRACTIONS = [
    [/\bcan't\b/g, 'cannot'], [/\bwon't\b/g, 'will not'], [/\bshan't\b/g, 'shall not'], [/\bain't\b/g, 'is not'],
    [/\b(\w+)n't\b/g, '$1 not'], [/\bi'm\b/g, 'i am'], [/\b(\w+)'re\b/g, '$1 are'], [/\b(\w+)'ll\b/g, '$1 will'],
    [/\b(\w+)'ve\b/g, '$1 have'], [/\b(i|you|he|she|it|we|they)'d\b/g, '$1 would'],
    [/\b(it|he|she|that|there|what|where|who|how|here|this)'s\b/g, '$1 is'], [/\blet's\b/g, 'let us'],
  ];
  function expand(s) {
    let t = norm(s);
    for (const [re, rep] of CONTRACTIONS) t = t.replace(re, rep);
    return t.replace(/\bcannot\b/g, 'can not');
  }
  // Comparison form: lower case, contractions expanded, punctuation removed, single spaces.
  const cmp = (s) => expand(s).replace(/[^a-z0-9' ]+/g, ' ').replace(/'/g, '').replace(/\s+/g, ' ').trim();

  function stem(w) {
    w = String(w || '').toLowerCase().replace(/'s$/, '');
    if (w.length <= 3) return w;
    if (/ies$/.test(w) && w.length > 4) return w.slice(0, -3) + 'y';
    if (/(ches|shes|xes|sses|zes)$/.test(w)) return w.slice(0, -2);
    if (/ing$/.test(w) && w.length > 5) { let b = w.slice(0, -3); if (/(.)\1$/.test(b) && !/(ll|ss|ff|zz)$/.test(b)) b = b.slice(0, -1); return b; }
    if (/ied$/.test(w)) return w.slice(0, -3) + 'y';
    if (/ed$/.test(w) && w.length > 4) { let b = w.slice(0, -2); if (/(.)\1$/.test(b) && !/(ll|ss|ff|zz)$/.test(b)) b = b.slice(0, -1); return b; }
    if (/s$/.test(w) && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
    return w;
  }
  const stems = (s) => words(s).map(stem);

  // Word-boundary phrase match with light stemming ("libraries" matches "library", "thanks" matches "thank").
  function phraseIn(text, phrase) {
    const tw = Array.isArray(text) ? text : words(expandKeep(text));
    const ts = tw.map(stem);
    const pw = words(expandKeep(phrase)).map(stem);
    if (!pw.length) return false;
    outer: for (let i = 0; i + pw.length <= ts.length; i++) {
      for (let j = 0; j < pw.length; j++) {
        const a = ts[i + j], b = pw[j];
        if (a === b) continue;
        if (b.length >= 4 && a.startsWith(b)) continue;
        continue outer;
      }
      return true;
    }
    return false;
  }
  // Like expand() but keeps both forms searchable (phrase "don't" still matches "do not").
  function expandKeep(s) { return expand(s); }

  function lev(a, b) {
    if (a === b) return 0;
    const A = Array.isArray(a) ? a : String(a), B = Array.isArray(b) ? b : String(b);
    const m = A.length, n = B.length;
    if (!m) return n; if (!n) return m;
    let prev = new Array(n + 1), cur = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      cur[0] = i;
      for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
      [prev, cur] = [cur, prev];
    }
    return prev[n];
  }
  const similar = (a, b) => { a = String(a); b = String(b); const d = lev(a, b); return d <= (Math.max(a.length, b.length) >= 6 ? 2 : 1); };

  // Token alignment for shadowing / repetition (target vs what the recogniser heard).
  function align(target, said) {
    const T = words(target), S = words(said), m = T.length, n = S.length;
    const D = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
    const eq = (x, y) => x === y || stem(x) === stem(y) || (x.length > 3 && similar(x, y));
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
      D[i][j] = Math.min(D[i - 1][j] + 1, D[i][j - 1] + 1, D[i - 1][j - 1] + (eq(T[i - 1], S[j - 1]) ? 0 : 1));
    const out = []; let i = m, j = n;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && D[i][j] === D[i - 1][j - 1] + (eq(T[i - 1], S[j - 1]) ? 0 : 1)) {
        out.unshift({ target: T[i - 1], said: S[j - 1], status: eq(T[i - 1], S[j - 1]) ? 'match' : 'different' }); i--; j--;
      } else if (i > 0 && D[i][j] === D[i - 1][j] + 1) { out.unshift({ target: T[i - 1], said: '', status: 'missing' }); i--; }
      else { out.unshift({ target: '', said: S[j - 1], status: 'extra' }); j--; }
    }
    const matched = out.filter((x) => x.status === 'match').length;
    return { tokens: out, matched, total: m, ratio: m ? matched / m : 0 };
  }

  const sentences = (s) => tidy(s).split(/(?<=[.!?])\s+/).filter(Boolean);
  function hash(s) { let h = 0x811c9dc5; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
  function jaccard(a, b) { const A = new Set(a), B = new Set(b); if (!A.size && !B.size) return 1; let k = 0; for (const x of A) if (B.has(x)) k++; return k / (A.size + B.size - k); }
  const STOP = new Set(('a an the and or but so to of in on at by for with from up down out over under about into than then this that these those ' +
    'i me my mine you your yours he him his she her hers it its we us our they them their is am are was were be been being do does did ' +
    'have has had will would can could shall should may might must not no yes very too also just only really please oh well here there ' +
    'what which who whom whose when where why how if because as some any all each every much many more most a lot lots let us okay ok ' +
    'hi hello hey thanks thank one get got go going went').split(/\s+/));
  const contentWords = (s) => words(expand(s)).filter((w) => !STOP.has(w) && !/^\d+$/.test(w));
  const isQuestion = (s) => /\?\s*$/.test(String(s)) || /^(what|where|when|why|how|who|which|whose|can|could|would|will|do|does|did|is|are|am|was|were|should|may|have|has)\b/i.test(tidy(s));
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(+v) ? +v : lo));
  const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  return { tidy, fold, norm, words, expand, cmp, stem, stems, phraseIn, lev, similar, align, sentences, hash, jaccard, STOP, contentWords, isQuestion, clamp, escapeHtml };
});
