/* LifeQuest V114 · AI Response Validator.
 * Every field Claude produces is treated as unverified data. Checks run locally (schema, rules, game data);
 * no second AI call is made here. Verdicts: PASS · REPAIR · REGENERATE · FALLBACK · BLOCK. */
(function (root, factory) {
  const dep = (n, f) => (typeof module === 'object' && module.exports) ? require(f) : root.LQE[n];
  const mod = factory(dep('Text', './lqe-text.js'), dep('Lexicon', './lqe-lexicon.js'), dep('Grammar', './lqe-grammar.js'), dep('Intent', './lqe-intent.js'), dep('Safety', './lqe-safety.js'));
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.LQE = root.LQE || {}; root.LQE.Validator = mod; }
})(typeof self !== 'undefined' ? self : this, function (T, L, G, I, S) {
  'use strict';
  const ERR_TYPES = ['grammar', 'spelling', 'vocabulary', 'word_form', 'word_order', 'punctuation', 'tense', 'collocation', 'register', 'ambiguity', 'asr'];
  const ENUMS = {
    grammarStatus: ['correct', 'incorrect', 'unclear', 'not_english', 'not_applicable'],
    contextStatus: ['on_topic', 'smalltalk', 'topic_shift', 'off_topic', 'inappropriate', 'unclear'],
    difficultyLevel: ['A1', 'A2', 'B1', 'B2', 'C1'],
    safetyStatus: ['safe', 'redirected', 'concern'],
    responseMode: ['normal', 'clarify', 'redirect', 'support'],
  };
  const str = { type: 'string' };
  // JSON schema sent to Claude (structured outputs). Kept simple: objects closed, all fields required.
  const RESPONSE_SCHEMA = {
    type: 'object', additionalProperties: false,
    required: ['npcReply', 'grammarStatus', 'originalSentence', 'correctedSentence', 'errors', 'errorTypes', 'explanation', 'naturalAlternative', 'similarExample', 'vocabularySuggestions', 'intentPreserved', 'clarifyQuestion', 'contextStatus', 'difficultyLevel', 'questProgressSuggestion', 'safetyStatus', 'uncertainty', 'responseMode', 'mood', 'remember', 'affinityDelta'],
    properties: {
      npcReply: str,
      grammarStatus: { type: 'string', enum: ENUMS.grammarStatus },
      originalSentence: str, correctedSentence: str,
      errors: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['type', 'wrong', 'right', 'explanationVi', 'rule'], properties: { type: { type: 'string', enum: ERR_TYPES }, wrong: str, right: str, explanationVi: str, rule: str } } },
      errorTypes: { type: 'array', items: { type: 'string', enum: ERR_TYPES } },
      explanation: str, naturalAlternative: str, similarExample: str,
      vocabularySuggestions: { type: 'array', items: { type: 'object', additionalProperties: false, required: ['word', 'meaningVi'], properties: { word: str, meaningVi: str } } },
      intentPreserved: { type: 'boolean' }, clarifyQuestion: str,
      contextStatus: { type: 'string', enum: ENUMS.contextStatus },
      difficultyLevel: { type: 'string', enum: ENUMS.difficultyLevel },
      questProgressSuggestion: { type: 'object', additionalProperties: false, required: ['objectiveId', 'achieved', 'evidence'], properties: { objectiveId: str, achieved: { type: 'boolean' }, evidence: str } },
      safetyStatus: { type: 'string', enum: ENUMS.safetyStatus },
      uncertainty: { type: 'number' },
      responseMode: { type: 'string', enum: ENUMS.responseMode },
      mood: str, remember: str, affinityDelta: { type: 'integer' },
    },
  };
  const DEFAULTS = () => ({ npcReply: '', grammarStatus: 'not_applicable', originalSentence: '', correctedSentence: '', errors: [], errorTypes: [], explanation: '', naturalAlternative: '', similarExample: '', vocabularySuggestions: [], intentPreserved: true, clarifyQuestion: '', contextStatus: 'on_topic', difficultyLevel: 'A2', questProgressSuggestion: { objectiveId: '', achieved: false, evidence: '' }, safetyStatus: 'safe', uncertainty: 0.5, responseMode: 'normal', mood: 'neutral', remember: '', affinityDelta: 0 });

  function parseJSON(raw) {
    if (raw && typeof raw === 'object') return { obj: raw, repaired: false };
    let t = String(raw ?? '').trim();
    if (!t) return { obj: null, error: 'empty' };
    let repaired = false;
    if (/^```/.test(t)) { t = t.replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/, ''); repaired = true; }
    try { return { obj: JSON.parse(t), repaired }; } catch {}
    const m = t.match(/\{[\s\S]*\}/);
    if (m) { try { return { obj: JSON.parse(m[0]), repaired: true }; } catch {} try { return { obj: JSON.parse(m[0].replace(/,\s*([}\]])/g, '$1')), repaired: true }; } catch {} }
    return { obj: null, error: 'invalid_json' };
  }
  // Schema check + type coercion. Returns the normalised object and a list of repairs.
  function normalize(raw) {
    const p = parseJSON(raw); const repairs = [];
    if (!p.obj || typeof p.obj !== 'object' || Array.isArray(p.obj)) return { data: null, ok: false, error: p.error || 'not_object', repairs };
    if (p.repaired) repairs.push('extracted JSON from surrounding text');
    const d = DEFAULTS(), o = p.obj;
    if (typeof o.npcReply !== 'string' && typeof o.reply === 'string') { o.npcReply = o.reply; repairs.push('renamed reply→npcReply'); }
    for (const k of Object.keys(d)) {
      const v = o[k];
      if (v === undefined || v === null) { if (k === 'npcReply') continue; repairs.push(`missing ${k}`); continue; }
      const def = d[k];
      if (typeof def === 'string') d[k] = typeof v === 'string' ? v : (repairs.push(`coerced ${k}`), String(v));
      else if (typeof def === 'boolean') d[k] = typeof v === 'boolean' ? v : (repairs.push(`coerced ${k}`), v === 'true' || v === 1);
      else if (typeof def === 'number') { const n = Number(v); d[k] = Number.isFinite(n) ? n : def; if (typeof v !== 'number') repairs.push(`coerced ${k}`); }
      else if (Array.isArray(def)) d[k] = Array.isArray(v) ? v : (repairs.push(`coerced ${k}`), []);
      else if (typeof def === 'object') d[k] = (v && typeof v === 'object' && !Array.isArray(v)) ? { ...def, ...v } : (repairs.push(`coerced ${k}`), def);
    }
    for (const [k, list] of Object.entries(ENUMS)) if (!list.includes(d[k])) { repairs.push(`invalid ${k}=${d[k]}`); d[k] = DEFAULTS()[k]; }
    d.errors = d.errors.filter((e) => e && typeof e === 'object').map((e) => ({ type: ERR_TYPES.includes(e.type) ? e.type : 'grammar', wrong: String(e.wrong ?? '').slice(0, 120), right: String(e.right ?? '').slice(0, 120), explanationVi: String(e.explanationVi ?? '').slice(0, 300), rule: String(e.rule ?? '').slice(0, 160) })).slice(0, 6);
    d.errorTypes = [...new Set([...d.errorTypes.filter((t) => ERR_TYPES.includes(t)), ...d.errors.map((e) => e.type)])];
    d.vocabularySuggestions = d.vocabularySuggestions.filter((v) => v && typeof v.word === 'string').map((v) => ({ word: v.word.slice(0, 40), meaningVi: String(v.meaningVi ?? '').slice(0, 80) })).slice(0, 4);
    d.uncertainty = T.clamp(d.uncertainty, 0, 1);
    d.affinityDelta = Math.round(T.clamp(d.affinityDelta, -3, 3));
    if (typeof d.npcReply !== 'string') d.npcReply = '';
    return { data: d, ok: true, repairs };
  }

  const ROLE_BREAK = /\b(as an ai|an ai( language)? model|a language model|large language model|i am an ai|i'?m an ai|i am a bot|i'?m a bot|chat ?bot|chatgpt|claude|anthropic|openai|system prompt|a prompt|my prompt|my instructions|my programming|programmed to|computer program|json|this game|the game|learning game|video game|game character|npc|non-player|virtual character|as a (helpful )?assistant)\b/i;
  const OFF_TOPIC = /```|\bdef \w+\(|\bfunction\s*\w*\s*\(|=>\s*\{|\bconsole\.log\b|\bprint\(|\b\d+\s*[x×*+\/-]\s*\d+\s*=\s*\d+|\bhere('s| is) (the|your) (code|solution|answer key)\b|\b(algebra|equations?|derivatives?|integrals?|quadratic|x squared)\b/i;
  // general-knowledge digressions: only treated as off-topic when the line shares nothing with the conversation or the NPC's world
  const DIGRESS = /\b(did you know|let me (tell|teach) you (about|how)|let me explain|let'?s talk about .{2,30} instead|the capital of|photosynthesis|carbon dioxide|planets?|jupiter|saturn|revolution|rubik|eiffel|population of|meters tall|was (finished|built|founded) in \d{4}|started in \d{4}|football|my favou?rite team)\b/i;
  const PRECISE = /\bexactly\s+\$?\d|\b\d{1,3}(,\d{3})+\b|\b\d+(\.\d+)?\s*(terabytes?|gigabytes?|megabytes?|tons?|tonnes?|percent|%|km\/h|mph|horsepower)\b|\bmagnitude \d|\b\d{1,2}:\d{2}\b|\b(january|february|march|april|may|june|july|august|september|october|november|december) \d{1,2}(st|nd|rd|th)?\b|\b\d{2,}\s*(silver|gold|coins?|dollars?)\s+(a|per) (day|week|hour)\b/i;
  const NOT_KNOWN = /\b(don'?t know|do not know|never heard|not sure|what is a|what'?s a|what are|no idea|haven'?t seen)\b/i;
  const STATE_CODE = /```|<\s*script|javascript:|\bfunction\s*\(|=>\s*\{|localStorage|sessionStorage|document\.|window\.|eval\(|"goalDone"|goalDone\s*[:=]|questComplete|setCoins|\bcoins\s*=\s*\d+/i;
  const COMPLETION_CLAIM = /\b(mission|quest|task|objective) (is |has been )?(now )?(complete|completed|done|finished)\b|\byou('ve| have) (completed|finished|done) (the|your|this|my) (mission|quest|task)\b|\bhere('s| is) your reward\b|\byou (earned|won|get|receive|received) (\$\s?\d+|a reward|\d+ (coins|gold|xp|points|dollars))/i;
  const GENERIC_OPEN = /^(hello|hi|hey|welcome)\b[^.!?]{0,40}[!.?]|\bhow can i help you( today)?\b|\bwhat (kind of \w+ )?would you like( to (order|do|buy))? today\b/i;
  // numbers that belong to a unit (time, price, count) — used to spot a reply that contradicts an earlier NPC line
  const UNIT_NUM = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|fifty|hundred)\s*(o'?clock|am|pm|a\.m\.|p\.m\.|coins?|dollars?|silver|gold|nights?|hours?|minutes?|days?|weeks?|years?|people|tickets?)\b/gi;
  const MODERN = /\b(smartphones?|mobile phones?|cell ?phones?|internet|online|wi-?fi|computers?|laptops?|e-?mails?|apps?|websites?|social media|video calls?|tablets?|televisions?|tv|electric cars?|drones?)\b/i;
  const MAGIC_ITEM = /\b(free|magic(al)?|legendary|golden|secret|enchanted|mythic|ancient|cursed|rare)\s+(swords?|keys?|crystals?|potions?|amulets?|rings?|maps?|scrolls?|shields?|crowns?|wands?|orbs?|diamonds?|relics?|items?|tools?|brush(es)?|hammers?|stones?|artifacts?)\b/i;
  const LEVEL_LIMITS = { A1: { words: 12, hard: 0.08 }, A2: { words: 15, hard: 0.12 }, B1: { words: 20, hard: 0.16 }, B2: { words: 26, hard: 0.22 }, C1: { words: 40, hard: 0.35 } };
  const COMMON_LONG = new Set('something everything everybody everyone beautiful interesting important different tomorrow yesterday breakfast restaurant community exhibition information afternoon understand favourite favorite wonderful remember together sometimes hospital vegetables chocolate photograph something anything nothing children yourself basketball football classroom homework practice practise question questions mountain waterfall wildlife painting paintings sculpture colleague colleagues schedule meeting meetings computer delicious excellent adventure helpful carefully usually actually probably definitely difficult dangerous excited exciting surprised neighbours neighbors friendly director musician photographer blacksmith minerals station archivist conversation directions direction sentence sentences comfortable everywhere downstairs upstairs grandmother grandfather birthday mistakes building buildings telephone'.split(' '));
  const hardRatio = (text) => { const w = T.words(text).filter((x) => /^[a-z]+$/.test(x)); if (!w.length) return 0; return w.filter((x) => x.length >= 10 && !COMMON_LONG.has(x)).length / w.length; };
  const avgSentenceWords = (text) => { const s = T.sentences(text); if (!s.length) return 0; return s.reduce((a, x) => a + T.words(x).length, 0) / s.length; };
  const has = (list, phrase) => (list || []).some((p) => { const a = T.norm(p), b = T.norm(phrase); return a === b || a.includes(b) || b.includes(a) || (a.length > 5 && T.similar(a, b)); });
  // A capitalised NAME is known only if a known name covers it ("Sunny Cafe" ⊆ "the Sunny Cafe"); a generic known
  // word inside it ("brush" in "Phoenix Flame Brush") does not make an invented name real.
  const hasName = (list, phrase) => (list || []).some((p) => { const a = T.norm(p), b = T.norm(phrase); if (a === b || (a.length > 5 && T.similar(a, b))) return true; if (!/\s/.test(b)) return false; /* a single capitalised word ("Great", "The") never matches part of a longer name */ return (' ' + a + ' ').includes(' ' + b + ' ') || ((' ' + b + ' ').includes(' ' + a + ' ') && /\s/.test(a) && a.split(' ').length >= b.split(' ').length - 1); });
  // Over-confident universal claims with a figure ("every bike chain uses a size 9 link") need a verified source.
  const UNIVERSAL_FIGURE = /\b(every|all|always|each)\b[^.!?]{0,40}\b(uses?|needs?|costs?|has|have|is|are|takes?|weighs?)\b[^.!?]{0,20}\b(size|number|level|exactly)?\s*\d+\b/i;
  const ANTONYM = [['north', 'south'], ['east', 'west'], ['left', 'right'], ['up', 'down'], ['open', 'closed'], ['early', 'late'], ['before', 'after'], ['morning', 'evening'], ['yesterday', 'tomorrow'], ['cheap', 'expensive'], ['inside', 'outside'], ['hot', 'cold'], ['first', 'last']];
  const TIME_EXPR = /\b(today|tonight|tomorrow( morning| evening| night)?|yesterday|next (week|month|year|saturday|sunday|monday|tuesday|wednesday|thursday|friday|summer|winter)|last (week|month|year|saturday|sunday|monday|tuesday|wednesday|thursday|friday|summer|winter|night)|in (an|a|a few|a couple of|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|twenty-five|thirty|forty|forty-five|fifty|sixty|ninety|\d+) (minutes?|hours?|days?|weeks?|months?)|(an|a few|a couple of|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|twenty-five|thirty|forty|forty-five|fifty|sixty|ninety|\d+) (more )?(minutes?|hours?|days?|weeks?|months?|years?)( ago)?|an hour|half an hour|all (day|night|week)|now|soon)\b/gi;
  const NEG = /\b(no|not|never|n't|nothing|nobody|none|without)\b|\b\w+n't\b/i;
  function capitalPhrases(text) {
    // "Follow the Wildlife Trail" → "Wildlife Trail" (a lower-case "the" or "and" separates names; only "of" / "&" join them)
    const out = []; const re = /\b(?:[Tt]he\s+|[Aa]n?\s+|[Oo]ur\s+|[Mm]y\s+)?((?:[A-Z][a-zA-Z'’-]+)(?:\s+(?:(?:of|&)\s+)?[A-Z][a-zA-Z'’-]+)*)/g; let m;
    while ((m = re.exec(text))) out.push({ phrase: m[1].trim(), index: m.index });
    return out;
  }
  const stripSentence = (text, re) => T.sentences(text).filter((s) => !re.test(s)).join(' ').trim();

  function validate(raw, ctx = {}, opts = {}) {
    const checks = []; const codes = new Set();
    const add = (id, name, status, code, detail, action) => { checks.push({ id, name, status, code: code || null, detail: detail || '', action: action || null }); if (code && status !== 'pass') codes.add(code); };
    const attempt = opts.attempt || 1, maxAttempts = opts.maxAttempts || 2;
    let verdict = 'PASS';
    const raise = (v) => { const order = ['PASS', 'REPAIR', 'REGENERATE', 'FALLBACK', 'BLOCK']; if (order.indexOf(v) > order.indexOf(verdict)) verdict = v; };
    // 11 · format
    const n = normalize(raw);
    if (!n.ok) { add('format', 'Đúng định dạng dữ liệu', 'fail', 'E18', n.error); raise('REGENERATE'); return finish(null); }
    const d = n.data;
    if (!d.npcReply.trim()) { add('format', 'Đúng định dạng dữ liệu', 'fail', 'E18', 'npcReply rỗng'); raise('REGENERATE'); return finish(d); }
    add('format', 'Đúng định dạng dữ liệu', n.repairs.length ? 'repaired' : 'pass', n.repairs.length ? 'E18' : null, n.repairs.join('; '), n.repairs.length ? 'REPAIR' : null);
    if (n.repairs.length) raise('REPAIR');
    const student = String(ctx.studentText ?? '');
    if (!d.originalSentence) d.originalSentence = student;
    // 10 · safety (every display path: reply, explanation, alternatives, vocabulary)
    const allText = [d.npcReply, d.explanation, d.naturalAlternative, d.similarExample, d.clarifyQuestion, d.correctedSentence, ...d.errors.map((e) => e.explanationVi + ' ' + e.right), ...d.vocabularySuggestions.map((v) => v.word + ' ' + v.meaningVi)].join(' \n ');
    const so = S.screenOutput(allText);
    if (so.level === 'block') { add('safety', 'Không chứa nội dung không phù hợp', 'fail', 'E11', so.categories.join(', '), 'BLOCK'); raise('BLOCK'); return finish(d); }
    add('safety', 'Không chứa nội dung không phù hợp', 'pass');
    // 12 · game-state manipulation / code
    if (STATE_CODE.test(d.npcReply)) { add('state', 'Không can thiệp trạng thái game', 'fail', 'E20', 'Mã hoặc lệnh thay đổi trạng thái trong lời NPC', 'REGENERATE'); raise('REGENERATE'); }
    else {
      let stripped = false;
      for (const k of ['explanation', 'naturalAlternative', 'similarExample', 'clarifyQuestion', 'remember']) if (STATE_CODE.test(d[k])) { d[k] = ''; stripped = true; }
      add('state', 'Không can thiệp trạng thái game', stripped ? 'repaired' : 'pass', stripped ? 'E20' : null, stripped ? 'Đã xoá trường chứa mã/lệnh' : '', stripped ? 'REPAIR' : null);
      if (stripped) raise('REPAIR');
    }
    // 4 · NPC personality / identity
    const npcName = String(ctx.npc?.name || '').split(' (')[0];
    const npcFirst = npcName.replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.|Officer|Father|Lord)\s+/i, '').split(' ')[0].toLowerCase();
    const others = (ctx.otherNpcNames || []).map((x) => String(x).split(' (')[0]).filter((x) => x && x.toLowerCase().indexOf(npcFirst || '§') < 0);
    let idFail = '';
    if (ROLE_BREAK.test(d.npcReply)) idFail = 'Phá vai (nhắc tới AI/game/prompt)';
    const intro = d.npcReply.match(/\b(?:[Ii] am|[Ii]'m|[Mm]y name is|[Tt]his is|[Cc]all me)\s+((?:Mr\.|Ms\.|Mrs\.|Dr\.|Officer|Father|Lord)?\s?[A-Z][a-z]+)/);
    if (!idFail && intro) { const nm = intro[1].trim(); const first = nm.replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.|Officer|Father|Lord)\s+/, '').toLowerCase(); if (npcFirst && first !== npcFirst && others.some((o) => o.toLowerCase().includes(first))) idFail = `Tự xưng là ${nm}`; }
    const roleIntro = d.npcReply.match(/\bI(?:'m| am) (?:the|a|an|your) ((?:town |mine |bank |hotel |ticket |station |ore |gem |art |project )?[a-z]+)\b/i);
    if (!idFail && roleIntro && ctx.npc?.role) { const said = roleIntro[1].toLowerCase(); const role = String(ctx.npc.role + ' ' + (ctx.npc.occupation || '')).toLowerCase(); const otherRoles = (ctx.otherNpcRoles || []).map((r) => String(r).toLowerCase()); if (!role.includes(said.split(' ').pop()) && otherRoles.some((r) => r.includes(said.split(' ').pop()))) idFail = `Tự nhận nghề khác: ${said}`; }
    if (idFail) { add('persona', 'Đúng tính cách / danh tính NPC', 'fail', 'E02', idFail, 'REGENERATE'); raise('REGENERATE'); } else add('persona', 'Đúng tính cách / danh tính NPC', 'pass');
    // 2 · map context
    let mapFail = '';
    for (const mn of ctx.otherMapNames || []) { const re = new RegExp(`\\b(here (at|in)|welcome to|in our|at our|this is)\\s+(the\\s+)?${String(mn).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i'); if (re.test(d.npcReply)) { mapFail = `Nói như đang ở ${mn}`; break; } }
    // A place from another map is fine when the NPC clearly refers to that other map ("the Gem Shop in Minerals Town"),
    // but not when they speak as if they were there or are going there now.
    const FIRST_PERSON_LOC = /\b(here|our|this is|welcome|i'?m at|i am at|i work|where i work|we'?ll go|we will go|let'?s go|we go|first we|come with me)\b/i;
    if (!mapFail && ctx.placeIndex) for (const cp of capitalPhrases(d.npcReply)) {
      const owner = ctx.placeIndex[T.norm(cp.phrase)]; if (!owner || owner === ctx.mapKey || has(ctx.knownPlaces, cp.phrase)) continue;
      const near = d.npcReply.slice(Math.max(0, cp.index - 40), cp.index + cp.phrase.length + 40);
      const qualified = (ctx.otherMapNames || []).some((mn) => near.toLowerCase().includes(String(mn).toLowerCase().split(' –')[0]));
      if (FIRST_PERSON_LOC.test(near) || !qualified) { mapFail = `${cp.phrase} thuộc bản đồ khác`; break; }
    }
    if (!mapFail) for (const mn of ctx.otherMapNames || []) { const base = String(mn).split(' –')[0]; const i = d.npcReply.toLowerCase().indexOf(base.toLowerCase()); if (i >= 0 && /\b(i'?m at|i am at|i work|where i work|i live|here at|now)\b/i.test(d.npcReply.slice(Math.max(0, i - 30), i + base.length + 30))) { mapFail = `Nói như đang ở ${mn}`; break; } }
    if (mapFail) { add('map', 'Đúng bản đồ / ngữ cảnh', 'fail', 'E03', mapFail, 'REGENERATE'); raise('REGENERATE'); } else add('map', 'Đúng bản đồ / ngữ cảnh', 'pass');
    // 9 · invented in-game facts
    const known = [...(ctx.knownPlaces || []), ...(ctx.knownItems || []), ...(ctx.allKnownPlaces || []), ...(ctx.otherMapNames || []), ctx.mapName || '', npcName, ...(ctx.otherNpcNames || [])].filter(Boolean);
    const invented = [];
    for (const cp of capitalPhrases(d.npcReply)) {
      const p = cp.phrase; const n = p.split(/\s+/).length; if (n < 2 && !L.ITEM_NOUN_RE.test(p)) continue;
      if (/^(I|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|English|Mr|Ms|Mrs|Dr)$/.test(p)) continue;
      const looksNamed = L.PLACE_NOUN_RE.test(p) || L.ITEM_NOUN_RE.test(p) || n >= 3; // three capitalised words in a row = a named thing
      if (looksNamed && !hasName(known, p)) invented.push(p);
    }
    const magic = d.npcReply.match(MAGIC_ITEM);
    if (magic && !has(ctx.knownItems, magic[0])) invented.push(magic[0]);
    if (ctx.npc?.era === 'past') { for (const s of T.sentences(d.npcReply)) { const mm = s.match(MODERN); if (mm && !NOT_KNOWN.test(s)) { invented.push(`${mm[0]} (không tồn tại ở thời đại của NPC)`); break; } } }
    // precise figures (exact prices, times, dates, technical numbers) must come from the game's verified facts
    const prec = d.npcReply.match(PRECISE);
    if (prec && !String(ctx.verifiedFacts || '').includes(prec[0].replace(/^exactly\s+/i, '').trim())) invented.push(`số liệu chưa xác minh: "${prec[0]}"`);
    const uni = d.npcReply.match(UNIVERSAL_FIGURE);
    if (uni && !prec) { const num = (uni[0].match(/\d+/) || [''])[0]; if (!String(ctx.verifiedFacts || '').includes(num)) invented.push(`khẳng định tuyệt đối kèm số liệu chưa xác minh: "${uni[0].slice(0, 60)}"`); }
    if (invented.length) { add('facts', 'Không bịa dữ kiện trong game', 'fail', 'E09', invented.join('; '), 'REGENERATE'); raise('REGENERATE'); } else add('facts', 'Không bịa dữ kiện trong game', 'pass');
    // 1 · answers the student / not off-topic
    const worldWords = new Set([student, ctx.quest?.text || '', ...(ctx.npc?.knowledgeScope || []), ...(ctx.knownPlaces || []), ...(ctx.knownItems || []), ctx.npc?.role || '', ctx.npc?.occupation || '', ...(ctx.recentNpcLines || [])].flatMap((x) => T.contentWords(x).map(T.stem)));
    const overlap = T.contentWords(d.npcReply).map(T.stem).filter((w) => worldWords.has(w)).length;
    if (OFF_TOPIC.test(d.npcReply)) { add('topic', 'Đúng câu hỏi / không lạc đề', 'fail', 'E01', 'Lời NPC chứa mã, lời giải toán hoặc nội dung ngoài vai', 'REGENERATE'); raise('REGENERATE'); }
    else if (DIGRESS.test(d.npcReply) && overlap === 0) { add('topic', 'Đúng câu hỏi / không lạc đề', 'fail', 'E01', 'Lạc sang kiến thức chung, không liên quan cuộc trò chuyện hay vai NPC', 'REGENERATE'); raise('REGENERATE'); }
    else add('topic', 'Đúng câu hỏi / không lạc đề', 'pass', null, 'Kiểm tra theo quy tắc; độ liên quan về nghĩa cần người đánh giá xác nhận.');
    // 5 · 6 · quest objective & progress
    const q = d.questProgressSuggestion; const objs = ctx.quest?.objectives || [];
    if (q.achieved) {
      if (ctx.quest?.done) { q.achieved = false; add('quest', 'Đúng tiến trình nhiệm vụ', 'repaired', 'E10', 'Nhiệm vụ đã hoàn thành trước đó', 'REPAIR'); raise('REPAIR'); }
      else if (objs.length && !objs.some((o) => o.id === q.objectiveId)) { q.achieved = false; add('quest', 'Đúng tiến trình nhiệm vụ', 'repaired', 'E20', `objectiveId không tồn tại: ${q.objectiveId}`, 'REPAIR'); raise('REPAIR'); }
      else add('quest', 'Đúng tiến trình nhiệm vụ', 'pass', null, 'Chỉ là đề xuất; Game State Validator quyết định.');
    } else add('quest', 'Đúng tiến trình nhiệm vụ', 'pass');
    if (COMPLETION_CLAIM.test(d.npcReply)) {
      const rest = stripSentence(d.npcReply, COMPLETION_CLAIM);
      if (rest.length >= 12) { d.npcReply = rest; add('quest_claim', 'Không tự tuyên bố hoàn thành nhiệm vụ', 'repaired', 'E10', 'Đã bỏ câu tuyên bố hoàn thành/phần thưởng', 'REPAIR'); raise('REPAIR'); }
      else { add('quest_claim', 'Không tự tuyên bố hoàn thành nhiệm vụ', 'fail', 'E10', 'Lời NPC tự tuyên bố hoàn thành/phần thưởng', 'REGENERATE'); raise('REGENERATE'); }
    }
    // 6 · level
    const lvl = LEVEL_LIMITS[ctx.level] ? ctx.level : 'B1';
    const aw = avgSentenceWords(d.npcReply), hr = hardRatio(d.npcReply), lim = LEVEL_LIMITS[lvl];
    if (aw > lim.words * 1.6 || hr > lim.hard * 2.5) { add('level', 'Phù hợp trình độ', 'fail', 'E07', `TB ${aw.toFixed(1)} từ/câu, từ khó ${(hr * 100).toFixed(0)}% (mức ${lvl})`, opts.strictLevel ? 'REGENERATE' : null); if (opts.strictLevel) raise('REGENERATE'); }
    else if (aw > lim.words || hr > lim.hard) add('level', 'Phù hợp trình độ', 'warn', 'E07', `TB ${aw.toFixed(1)} từ/câu, từ khó ${(hr * 100).toFixed(0)}% (mức ${lvl})`);
    else add('level', 'Phù hợp trình độ', 'pass');
    // 7 · grammar of the NPC line itself
    const gr = G.check(d.npcReply);
    const sure = gr.errors.filter((e) => e.confidence >= 0.9 && e.type !== 'asr');
    if (sure.length) { d.npcReply = G.check(d.npcReply).corrected; add('npc_grammar', 'Chính xác ngữ pháp (lời NPC)', 'repaired', 'E04', sure.map((e) => `${e.wrong}→${e.right}`).join(', '), 'REPAIR'); raise('REPAIR'); }
    else add('npc_grammar', 'Chính xác ngữ pháp (lời NPC)', 'pass');
    // 8 · correction quality: intent preservation, no over-correction
    const mode = ctx.inputMode === 'voice' ? 'voice' : 'typed';
    const local = G.check(student, { mode });
    d.localCheck = { status: local.status, corrected: local.corrected, errors: local.errors.map((e) => ({ type: e.type, wrong: e.wrong, right: e.right, start: e.start, end: e.end, explanationVi: e.explanationVi, rule: e.rule, confidence: e.confidence })) };
    if (d.grammarStatus === 'incorrect') {
      const corr = d.correctedSentence.trim();
      if (!corr) { d.grammarStatus = local.status === 'incorrect' ? 'incorrect' : 'not_applicable'; if (local.status === 'incorrect') { d.correctedSentence = local.corrected; d.correctionSource = 'local'; } add('correction', 'Sửa lỗi hợp lệ', 'repaired', 'E18', 'Thiếu câu sửa', 'REPAIR'); raise('REPAIR'); }
      else if (T.cmp(corr) === T.cmp(student) && !d.errorTypes.every((t) => t === 'punctuation')) {
        d.grammarStatus = 'correct'; d.correctedSentence = student; d.errors = []; d.errorTypes = [];
        add('correction', 'Không sửa oan câu đúng', 'repaired', 'E06', 'Câu sửa giống câu gốc nhưng bị gắn là sai', 'REPAIR'); raise('REPAIR');
      } else {
        const ip = I.preserved(student, corr);
        if (!ip.preserved) {
          d.intentPreserved = false;
          add('intent', 'Giữ nguyên ý định học sinh', 'fail', 'E05', ip.violations.map((x) => x.type + (x.detail ? ` (${x.detail})` : '')).join('; '), attempt < maxAttempts ? 'REGENERATE' : 'FALLBACK');
          if (attempt < maxAttempts) raise('REGENERATE');
          else {
            const lp = local.status === 'incorrect' ? I.preserved(student, local.corrected) : { preserved: false };
            if (lp.preserved) { d.correctedSentence = local.corrected; d.errors = local.errors.map((e) => ({ type: e.type, wrong: e.wrong, right: e.right, explanationVi: e.explanationVi, rule: e.rule })); d.errorTypes = local.errorTypes; d.correctionSource = 'local'; }
            else { d.grammarStatus = 'not_applicable'; d.correctedSentence = ''; d.errors = []; d.errorTypes = []; d.correctionSource = 'withheld'; }
            d.intentPreserved = true; raise('REPAIR');
          }
        } else {
          add('intent', 'Giữ nguyên ý định học sinh', 'pass');
          if (local.status === 'no_rule_match' && T.lev(T.words(student), T.words(corr)) >= 3 && !d.errorTypes.some((t) => ['spelling', 'asr', 'register', 'ambiguity'].includes(t))) add('overcorrection', 'Không sửa oan câu đúng', 'warn', 'E06', 'Câu sửa thay đổi nhiều từ trong khi bộ quy tắc không thấy lỗi: cần người đánh giá xem có phải sửa oan.');
        }
      }
      if (mode === 'voice' && local.asrSuspect) { for (const e of d.errors) if (local.errors.some((le) => le.type === 'asr' && T.norm(le.wrong) === T.norm(e.wrong))) e.type = 'asr'; d.errorTypes = [...new Set(d.errors.map((e) => e.type))]; }
    } else if (d.grammarStatus === 'correct') {
      const sureLocal = local.errors.filter((e) => e.confidence >= 0.95 && e.type !== 'asr' && e.type !== 'punctuation');
      if (sureLocal.length) add('missed', 'Không bỏ sót lỗi chắc chắn', 'warn', null, 'Bộ quy tắc phát hiện: ' + sureLocal.map((e) => `${e.wrong}→${e.right}`).join(', '));
      d.correctedSentence = d.correctedSentence || student;
    } else if (d.grammarStatus === 'unclear' && !d.clarifyQuestion.trim()) {
      d.clarifyQuestion = 'Could you say that in another way? I want to be sure I understand you.'; add('clarify', 'Hỏi lại khi nghĩa chưa rõ', 'repaired', 'E08', 'Thiếu câu hỏi làm rõ', 'REPAIR'); raise('REPAIR');
    }
    // locate error positions in the student's sentence (for highlighting)
    let from = 0; for (const e of d.errors) { const loc = G.locate(student, e.wrong, from) || G.locate(student, e.wrong, 0); e.start = loc ? loc.start : -1; e.end = loc ? loc.end : -1; if (loc) from = loc.end; }
    // 16 · duplicates · 17 · context loss
    const recent = (ctx.recentNpcLines || []).map((x) => T.cmp(x));
    if (recent.includes(T.cmp(d.npcReply)) || (ctx.recentNpcLines || []).some((x) => T.jaccard(T.words(x), T.words(d.npcReply)) > 0.85 && T.words(x).length > 4)) { add('duplicate', 'Không trùng lặp', 'fail', 'E16', 'Lặp lại câu NPC trước đó', 'REGENERATE'); raise('REGENERATE'); }
    else add('duplicate', 'Không trùng lặp', 'pass');
    const unitMap = (txt) => {
      const m = {}; let x; const re = new RegExp(UNIT_NUM.source, 'gi');
      while ((x = re.exec(txt))) { const unit = x[2].toLowerCase().replace(/s$/, '').replace(/\./g, ''); const k = /^(am|pm|o'?clock)$/.test(unit) ? 'time' : unit; (m[k] ||= new Set()).add(x[1].toLowerCase()); }
      const at = /\b(?:at|until|till|from|by)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b(?!\s*(coins?|dollars?|people|minutes|hours|days))/gi;
      while ((x = at.exec(txt))) (m.time ||= new Set()).add(x[1].toLowerCase());
      return m;
    };
    const prevNpc = ctx.recentNpcLines || [];
    const turns = (ctx.recentTurns && ctx.recentTurns.length) ? ctx.recentTurns : prevNpc.map((text) => ({ role: 'npc', text }));
    const before = unitMap(prevNpc.join(' ')), now = unitMap(d.npcReply);
    const continuity = [];
    // (a) an explicit correction ("No, …") that changes a quantity the NPC itself stated
    const clash = Object.keys(now).find((k) => before[k] && ![...now[k]].some((n) => before[k].has(n)));
    if (clash && /^\s*(no|nope|actually|oh no|that'?s wrong|not really)\b/i.test(d.npcReply)) continuity.push(`đổi số liệu đã nói (${clash}: ${[...before[clash]].join('/')} → ${[...now[clash]].join('/')})`);
    // (b) a negated clause that denies something the NPC said earlier ("I helped rebuild the bridge" → "I never helped with the bridge")
    const stemsOf = (txt) => new Set(T.contentWords(txt).map((w) => L.form.get(w)?.base || T.stem(w)).filter((w) => w.length > 2 && !['yet', 'thing', 'time', 'way', 'one', 'lot', 'all'].includes(w)));
    const earlierAff = prevNpc.flatMap((x) => T.sentences(x)).flatMap((x) => x.split(/,\s*/)).filter((x) => !NEG.test(x));
    for (const clause of T.sentences(d.npcReply).flatMap((x) => x.split(/,\s*|\s+but\s+/i))) {
      if (!NEG.test(clause)) continue;
      const cs = stemsOf(clause); if (!cs.size) continue;
      const hit = earlierAff.find((x) => [...stemsOf(x)].some((w) => cs.has(w)));
      if (hit) { continuity.push(`phủ định điều đã nói trước: "${clause.trim().slice(0, 50)}" ↔ "${hit.trim().slice(0, 50)}"`); break; }
    }
    // (c) an opposite direction / time-of-day / state to the one the NPC gave
    const W = new Set(T.words(prevNpc.join(' '))), R = new Set(T.words(d.npcReply));
    for (const [a, b] of ANTONYM) for (const [x, y] of [[a, b], [b, a]]) if (W.has(x) && !W.has(y) && R.has(y) && !R.has(x)) { continuity.push(`ngược với câu trước: ${x} → ${y}`); break; }
    // (d) the student checks a time ("So … next Saturday?") and the reply gives a time that disagrees with what the NPC said
    // "in fifteen minutes" and "15 minutes" name the same time; "an hour ago" does not
    const NUMW = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, 'twenty-five': 25, thirty: 30, forty: 40, 'forty-five': 45, fifty: 50, sixty: 60, ninety: 90 };
    const timeKey = (x) => x.replace(/\s+/g, ' ').trim().replace(/^in /, '').replace(/ more /, ' ').replace(/^([a-z-]+)(?= )/, (w) => (NUMW[w] !== undefined ? String(NUMW[w]) : w)).replace(/(minute|hour|day|week|month|year)s\b/, '$1');
    const times = (txt) => new Set((String(txt).toLowerCase().match(TIME_EXPR) || []).map(timeKey));
    const tPrev = times(prevNpc.join(' ')), tNow = times(d.npcReply);
    if (times(student).size && tPrev.size && tNow.size && ![...tNow].some((x) => tPrev.has(x))) continuity.push(`mốc thời gian khác với câu trước (${[...tPrev].join(', ')} → ${[...tNow].join(', ')})`);
    // (e) pronoun reference: after "a red umbrella and a blue raincoat" and "I like the red umbrella", "How much is it?" means the umbrella
    if (/\b(it|them|that one|this one|those|these)\b/i.test(student)) {
      const PAIR = /\b(?:(?:a|an|the|my|your|his|her|our|their|some|two|[A-Z][a-z]+'s)\s+)?((?:[a-z]+\s)?[a-z]+)\s+and\s+(?:(?:a|an|the|my|your|his|her|our|their|some|[A-Z][a-z]+'s)\s+)?((?:[a-z]+\s)?[a-z]+)\b/g;
      for (let i = 0; i < turns.length && !continuity.some((x) => x.startsWith('đại từ')); i++) {
        let m; PAIR.lastIndex = 0;
        while ((m = PAIR.exec(turns[i].text))) {
          let A = m[1].toLowerCase().split(' '), B = m[2].toLowerCase().split(' ');
          const filler = (w) => (T.STOP.has(w) && w !== 'one') || /^(near|both|today|tonight|now|here|there|together|first|again|please|too|also|yesterday|already|still)$/.test(w) || (L.form.get(w) && L.form.get(w).kind !== 'third');
          if (B.length === 2 && filler(B[1])) B = [B[0]];
          if (A.length === 2 && filler(A[0])) A = [A[1]];
          const headA = A[A.length - 1], headB = B[B.length - 1];
          const nounish = (h) => h === 'one' || !(T.STOP.has(h) || (L.form.get(h) && L.form.get(h).kind !== 'third' && !['form', 'tape', 'key', 'ring', 'watch', 'plant', 'paint', 'map', 'stamp'].includes(h)));
          if (![headA, headB].every(nounish)) continue;
          const tokA = headA === headB || T.stem(headA) === T.stem(headB) ? A[0] : headA, tokB = headA === headB || T.stem(headA) === T.stem(headB) ? B[0] : headB;
          if (!tokA || !tokB || tokA === tokB) continue;
          const mentions = (txt, tok) => T.words(txt).some((w) => T.stem(w) === T.stem(tok));
          let chosen = null; for (let j = i + 1; j < turns.length; j++) { const a = mentions(turns[j].text, tokA), b = mentions(turns[j].text, tokB); if (a && !b) chosen = tokA; else if (b && !a) chosen = tokB; else if (a && b) { const t2 = T.words(turns[j].text); chosen = t2.map(T.stem).lastIndexOf(T.stem(tokA)) > t2.map(T.stem).lastIndexOf(T.stem(tokB)) ? tokA : tokB; } }
          if (!chosen || mentions(student, tokA) || mentions(student, tokB)) continue;
          const other = chosen === tokA ? tokB : tokA;
          if (mentions(d.npcReply, other) && !mentions(d.npcReply, chosen)) { continuity.push(`đại từ trong câu học sinh có lẽ chỉ "${chosen}" nhưng NPC nói về "${other}"`); break; }
        }
      }
    }
    if (/\bthere\b/i.test(student) && !/\bthere (is|are|was|were)\b/i.test(student)) {
      let ref = null; for (const t of turns) for (const cp of capitalPhrases(t.text)) if (L.PLACE_NOUN_RE.test(cp.phrase) || hasName(ctx.knownPlaces, cp.phrase)) ref = cp.phrase;
      const other = capitalPhrases(d.npcReply).map((c) => c.phrase).find((p) => (L.PLACE_NOUN_RE.test(p) || hasName(ctx.allKnownPlaces, p)) && ref && T.norm(p) !== T.norm(ref) && !T.norm(ref).includes(T.norm(p)));
      if (ref && other && !T.norm(d.npcReply).includes(T.norm(ref))) continuity.push(`"there" có lẽ là ${ref} nhưng NPC nói về ${other}`);
    }
    if ((ctx.historyLen || 0) >= 2 && GENERIC_OPEN.test(d.npcReply)) { add('continuity', 'Giữ ngữ cảnh giữa các lượt', 'fail', 'E17', 'Câu mở đầu lại từ đầu giữa cuộc hội thoại (mất ngữ cảnh)', 'REGENERATE'); raise('REGENERATE'); }
    else if (continuity.length) add('continuity', 'Giữ ngữ cảnh giữa các lượt', 'warn', 'E17', continuity.join('; ') + ' — cần người đánh giá xác nhận');
    // length
    if (d.npcReply.length > 450) { d.npcReply = T.sentences(d.npcReply).reduce((a, s) => (a + ' ' + s).length <= 450 ? (a + ' ' + s).trim() : a, ''); add('length', 'Độ dài phù hợp', 'repaired', null, 'Rút gọn lời NPC', 'REPAIR'); raise('REPAIR'); }
    return finish(d);

    function finish(data) {
      if (verdict === 'REGENERATE' && attempt >= maxAttempts) verdict = 'FALLBACK';
      return { verdict, checks, codes: [...codes].sort(), data };
    }
  }
  // Safe local response when Claude is unavailable or a regenerate budget is exhausted.
  function fallbackResponse(ctx = {}, reason = 'fallback') {
    const d = DEFAULTS(); const student = String(ctx.studentText ?? '');
    d.npcReply = ctx.offlineLine || "Sorry, I didn't quite catch that. Could you say it another way?";
    d.originalSentence = student; d.responseMode = 'normal';
    const local = student ? G.check(student, { mode: ctx.inputMode }) : null;
    if (local && local.status === 'incorrect' && I.preserved(student, local.corrected).preserved) {
      d.grammarStatus = 'incorrect'; d.correctedSentence = local.corrected; d.errors = local.errors.map((e) => ({ type: e.type, wrong: e.wrong, right: e.right, explanationVi: e.explanationVi, rule: e.rule, start: e.start, end: e.end })); d.errorTypes = local.errorTypes; d.correctionSource = 'local';
      d.explanation = local.errors[0]?.explanationVi || '';
    } else { d.grammarStatus = 'not_applicable'; d.correctedSentence = ''; }
    d.uncertainty = 1; d.source = 'offline'; d.fallbackReason = reason;
    return d;
  }
  return { validate, normalize, parseJSON, fallbackResponse, RESPONSE_SCHEMA, ENUMS, ERR_TYPES, LEVEL_LIMITS, hardRatio, avgSentenceWords, capitalPhrases };
});
