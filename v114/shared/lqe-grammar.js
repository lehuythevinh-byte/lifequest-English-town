/* LifeQuest V114 · local rule-based English checker.
 * Purpose: offline correction, a second opinion that lets the validator catch over-corrections, and error typing.
 * It is deliberately conservative: a rule fires only for patterns that are (almost) always wrong.
 * "No rule matched" is NOT the same as "the sentence is correct" — the result says so explicitly. */
(function (root, factory) {
  const dep = (n, f) => (typeof module === 'object' && module.exports) ? require(f) : root.LQE[n];
  const mod = factory(dep('Text', './lqe-text.js'), dep('Lexicon', './lqe-lexicon.js'));
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.LQE = root.LQE || {}; root.LQE.Grammar = mod; }
})(typeof self !== 'undefined' ? self : this, function (T, L) {
  'use strict';
  const TYPES = ['grammar', 'spelling', 'vocabulary', 'word_form', 'word_order', 'punctuation', 'tense', 'collocation', 'register', 'ambiguity', 'asr'];
  const TYPE_VI = { grammar: 'Ngữ pháp', spelling: 'Chính tả', vocabulary: 'Từ vựng', word_form: 'Dạng từ', word_order: 'Trật tự từ', punctuation: 'Dấu câu / viết hoa', tense: 'Thì', collocation: 'Kết hợp từ', register: 'Sắc thái (trang trọng/thân mật)', ambiguity: 'Nghĩa chưa rõ', asr: 'Có thể do nhận diện giọng nói' };
  const keepCase = (wrong, right) => (/^[A-Z]/.test(wrong) && /^[a-z]/.test(right)) ? right[0].toUpperCase() + right.slice(1) : right;
  const verbInfo = (w) => L.form.get(String(w).toLowerCase());
  const SKIP_PAST = new Set(['think', 'know', 'believe', 'guess', 'hope', 'suppose', 'mean', 'wish', 'want', 'like', 'love', 'need']);
  const ADV = { careful: 'carefully', quiet: 'quietly', slow: 'slowly', quick: 'quickly', bad: 'badly', loud: 'loudly', easy: 'easily', happy: 'happily', clear: 'clearly', beautiful: 'beautifully', perfect: 'perfectly', fluent: 'fluently', polite: 'politely' };
  const PAST_BE = { am: 'was', is: 'was', are: 'were', "'m": 'was' };

  function check(text, opts = {}) {
    const src = String(text ?? '');
    const mode = opts.mode === 'voice' ? 'voice' : 'typed';
    const edits = [];
    const overlaps = (s, e) => edits.some((x) => s < x.end && e > x.start);
    const add = (start, end, right, meta) => {
      const wrong = src.slice(start, end);
      right = keepCase(wrong, right);
      if (!wrong || wrong === right || overlaps(start, end)) return;
      edits.push({ start, end, wrong, right, type: meta.type, sub: meta.sub || '', explanationVi: meta.vi || '', rule: meta.rule || '', example: meta.ex || '', confidence: meta.conf ?? 0.9 });
    };
    const each = (re, fn) => { re.lastIndex = 0; let m; while ((m = re.exec(src))) { fn(m); if (!re.global) break; if (m[0] === '') re.lastIndex++; } };
    const lowerSrc = src.toLowerCase();
    const hasPast = L.PAST_TIME.test(T.norm(src));

    // 1 · homophones in context (speech recognisers produce real words, so these are likely ASR slips when spoken)
    const HOMO = [
      [/\b(to|can|will|could|should|must|i'll|let's|want to|going to) (by)\b/gi, 2, 'buy'],
      [/\b(a|one|another) (peace) of\b/gi, 2, 'piece'],
      [/\b(nice|glad|happy|pleased) to (meat)\b/gi, 2, 'meet'], [/\b(nice|glad|happy) to (sea)\b/gi, 2, 'see'],
      [/\b(can|can't|cannot|could) (here)\b(?! is)/gi, 2, 'hear'],
      [/(^|[.!?]\s*)(their) (is|are|was|were)\b/gi, 2, 'There'],
      [/\b(don't|do not|didn't|doesn't) (no)\b/gi, 2, 'know'],
      [/\b(next|last|this|every) (weak)\b/gi, 2, 'week'],
      [/\b(write) now\b/gi, 1, 'right'], [/\bturn (write)\b/gi, 1, 'right'],
      [/\b(send|sent|check) (a|the|my) (male)\b/gi, 3, 'mail'],
      [/\bfor (sail)\b/gi, 1, 'sale'], [/\b(i|we|they) (eight)\b(?= (breakfast|lunch|dinner|a|an|some|the))/gi, 2, 'ate'],
      [/\b(your) (welcome|right)\b/gi, 1, "you're"],
    ];
    for (const [re, g, right] of HOMO) each(re, (m) => {
      const idx = m.index + m[0].toLowerCase().indexOf(m[g].toLowerCase(), g > 1 ? (m[1] || '').length : 0);
      const isYour = right === "you're";
      add(idx, idx + m[g].length, right, mode === 'voice' && !isYour
        ? { type: 'asr', sub: 'homophone', vi: `Có thể máy nghe nhầm "${m[g]}" thành từ đồng âm. Ý bạn có lẽ là "${right}".`, rule: 'Homophone confusion (speech recognition)', conf: 0.75 }
        : { type: isYour ? 'punctuation' : 'spelling', sub: 'homophone', vi: isYour ? 'Dùng "you\'re" (= you are), không dùng "your" (của bạn).' : `"${m[g]}" và "${right}" phát âm giống nhau nhưng nghĩa khác. Ở đây cần "${right}".`, rule: 'Homophone confusion', conf: 0.9 });
    });
    // 2 · misspellings
    each(/\b[A-Za-z]+\b/g, (m) => {
      const fix = L.MISSPELL[m[0].toLowerCase()];
      if (fix && fix !== m[0].toLowerCase()) add(m.index, m.index + m[0].length, fix, { type: 'spelling', sub: 'misspelling', vi: `Viết đúng là "${fix}".`, rule: 'Spelling', conf: 0.95 });
    });
    // 3 · apostrophes / capital I
    each(/\b(dont|doesnt|didnt|cant|wont|isnt|arent|wasnt|werent|im|ive|youre|theyre|thats|whats|wheres|lets(?= (go|play|eat|start|meet|see|try|do|talk|ask|visit|find|make)))\b/gi, (m) => {
      const map = { dont: "don't", doesnt: "doesn't", didnt: "didn't", cant: "can't", wont: "won't", isnt: "isn't", arent: "aren't", wasnt: "wasn't", werent: "weren't", im: "I'm", ive: "I've", youre: "you're", theyre: "they're", thats: "that's", whats: "what's", wheres: "where's", lets: "let's" };
      add(m.index, m.index + m[1].length, map[m[1].toLowerCase()], { type: 'punctuation', sub: 'apostrophe', vi: 'Thiếu dấu nháy đơn (\') trong dạng viết tắt.', rule: 'Apostrophe in contractions', conf: 0.95 });
    });
    each(/\b(its)(?= (a|an|the|very|so|not|too|time|raining|cold|hot|ok|okay|great|good|nice|fun|late|early|my|your))\b/gi, (m) => add(m.index, m.index + 3, "it's", { type: 'punctuation', sub: 'apostrophe', vi: '"It\'s" = it is; "its" = của nó.', rule: "it's vs its", conf: 0.85 }));
    each(/(^|[^A-Za-z'])(i)(?=$|[\s,.!?]|'(m|ve|ll|d)\b)/g, (m) => { const s = m.index + m[1].length; add(s, s + 1, 'I', { type: 'punctuation', sub: 'capitalization', vi: 'Đại từ "I" luôn viết hoa.', rule: 'Capital I', conf: 0.98 }); });
    // 4 · question word order
    each(/(^|[.!?]\s+)(where|what|when|why|how|who|which)\s+(you|he|she|they|we|it|i)\s+(are|is|am|was|were|can|will|could|would|should|do|does|did)\b/gi, (m) => {
      const s = m.index + m[1].length, e = m.index + m[0].length;
      add(s, e, `${m[2]} ${m[4]} ${m[3]}`, { type: 'word_order', sub: 'question', vi: 'Câu hỏi có từ để hỏi: Wh- + trợ động từ + chủ ngữ.', rule: 'Question word order', ex: 'Where are you going?', conf: 0.9 });
    });
    each(/\b(what time) (it) (is)\b/gi, (m) => add(m.index, m.index + m[0].length, `${m[1]} is it`, { type: 'word_order', sub: 'question', vi: 'Hỏi giờ: "What time is it?"', rule: 'Question word order', conf: 0.95 }));
    each(/\b(i) (very) (like|love|enjoy|want)\b/gi, (m) => add(m.index, m.index + m[0].length, `${m[1]} really ${m[3]}`, { type: 'word_order', sub: 'adverb', vi: '"Very" không đứng trước động từ. Dùng "I really like…" hoặc "I like … very much".', rule: 'very + verb', conf: 0.9 }));
    // 5 · subject–verb agreement
    each(/\b(he|she|it|my (?:mother|father|mom|dad|mum|friend|brother|sister|teacher|boss|cat|dog|uncle|aunt)|everyone|everybody|someone|somebody|nobody)\s+([a-z]+)\b/gi, (m) => {
      const before = lowerSrc.slice(Math.max(0, m.index - 12), m.index);
      if (/\b(does|did|do|can|could|will|would|should|may|might|must|let|make|help|to|'d|why|doesn't|didn't)\s*$/.test(before)) return;
      const v = verbInfo(m[2]); if (!v || v.kind !== 'base' || v.base === 'be') return;
      const info = L.verbs.get(v.base); if (!info) return;
      if (/^(that|this)$/.test(m[1])) return;
      if (hasPast && !info.irregular) return; // tense rule below handles it
      const s = m.index + m[0].length - m[2].length;
      if (hasPast) { add(s, s + m[2].length, info.past, { type: 'tense', sub: 'past_marker', vi: 'Có mốc thời gian quá khứ nên động từ chia ở quá khứ.', rule: 'Past simple with past time words', conf: 0.85 }); return; }
      add(s, s + m[2].length, info.third, { type: 'grammar', sub: 'subject_verb_agreement', vi: 'Chủ ngữ số ít ngôi thứ ba (he/she/it…) thì động từ thêm -s/-es.', rule: 'Third person singular -s', ex: 'She goes to school.', conf: 0.9 });
    });
    each(/\b(i|you|we|they)\s+([a-z]+)\b/gi, (m) => {
      const before = lowerSrc.slice(Math.max(0, m.index - 8), m.index);
      if (/\b(does|did|do)\s*$/.test(before)) return;
      const v = verbInfo(m[2]); if (!v || v.kind !== 'third' || v.base === 'be') return;
      if (m[2].toLowerCase() === 'is' || m[2].toLowerCase() === 'has' && /^i$/i.test(m[1]) === false && false) return;
      const s = m.index + m[0].length - m[2].length;
      add(s, s + m[2].length, v.base, { type: 'grammar', sub: 'subject_verb_agreement', vi: `Với "${m[1]}" động từ giữ nguyên mẫu (không thêm -s).`, rule: 'Subject–verb agreement', ex: 'I like coffee.', conf: 0.92 });
    });
    each(/\b(i|you|we|they) (is)\b/gi, (m) => { const s = m.index + m[1].length + 1; add(s, s + 2, /^i$/i.test(m[1]) ? 'am' : 'are', { type: 'grammar', sub: 'be_agreement', vi: 'I am, you/we/they are.', rule: 'Verb be agreement', conf: 0.97 }); });
    each(/\b(he|she|it) (are|am)\b/gi, (m) => { const s = m.index + m[1].length + 1; add(s, s + m[2].length, 'is', { type: 'grammar', sub: 'be_agreement', vi: 'He/she/it đi với "is".', rule: 'Verb be agreement', conf: 0.97 }); });
    each(/\b(people|children|men|women) (is|was|has)\b/gi, (m) => { const s = m.index + m[1].length + 1; add(s, s + m[2].length, { is: 'are', was: 'were', has: 'have' }[m[2].toLowerCase()], { type: 'grammar', sub: 'plural_agreement', vi: `"${m[1]}" là danh từ số nhiều.`, rule: 'Plural subject agreement', conf: 0.95 }); });
    each(/\b(everyone|everybody|somebody|someone|nobody) (are|were|have)\b/gi, (m) => { const s = m.index + m[1].length + 1; add(s, s + m[2].length, { are: 'is', were: 'was', have: 'has' }[m[2].toLowerCase()], { type: 'grammar', sub: 'singular_agreement', vi: `"${m[1]}" đi với động từ số ít.`, rule: 'Indefinite pronoun agreement', conf: 0.95 }); });
    // 6 · auxiliaries and modals followed by the wrong verb form
    each(/\b(do|does|did|don't|doesn't|didn't|do not|does not|did not)\s+(?:(i|you|he|she|it|we|they)\s+)?([a-z]+)\b/gi, (m) => {
      const v = verbInfo(m[3]); if (!v || v.kind === 'base' || v.kind === 'ing' || v.base === 'be') return;
      if (v.kind === 'pp' && /\b(have|has|had)\b/i.test(m[0])) return;
      const s = m.index + m[0].length - m[3].length;
      add(s, s + m[3].length, v.base, { type: 'grammar', sub: 'aux_base_form', vi: 'Sau do/does/did (kể cả phủ định) động từ ở dạng nguyên mẫu.', rule: 'do/does/did + base verb', ex: "She doesn't like tea.", conf: 0.95 });
    });
    each(/\b(he|she|it) (don't|do not)\b/gi, (m) => { const s = m.index + m[1].length + 1; add(s, s + m[2].length, /not/i.test(m[2]) ? 'does not' : "doesn't", { type: 'grammar', sub: 'aux_agreement', vi: 'He/she/it dùng "doesn\'t".', rule: "doesn't with he/she/it", conf: 0.97 }); });
    each(/\b(i|you|we|they) (doesn't|does not)\b/gi, (m) => { const s = m.index + m[1].length + 1; add(s, s + m[2].length, /not/i.test(m[2]) ? 'do not' : "don't", { type: 'grammar', sub: 'aux_agreement', vi: 'I/you/we/they dùng "don\'t".', rule: "don't with I/you/we/they", conf: 0.97 }); });
    each(/\b(can|could|should|must|will|would|may|might)\s+(to)\s+([a-z]+)\b/gi, (m) => {
      const v = verbInfo(m[3]); if (!v) return;
      const s = m.index + m[1].length + 1; add(s, s + 3, '', { type: 'grammar', sub: 'modal_to', vi: `Sau "${m[1]}" không dùng "to".`, rule: 'Modal + base verb (no to)', ex: 'Can you help me?', conf: 0.95 });
    });
    each(/\b(can|could|should|must|will|would|may|might|can't|cannot|won't|shouldn't|couldn't|wouldn't|mustn't)\s+([a-z]+)\b/gi, (m) => {
      const v = verbInfo(m[2]); if (!v || v.kind === 'base' || v.kind === 'pp' && /^(been)$/.test(m[2])) return;
      if (v.base === 'be' || v.kind === 'pp') return;
      const s = m.index + m[0].length - m[2].length;
      add(s, s + m[2].length, v.base, { type: 'grammar', sub: 'modal_base_form', vi: `Sau "${m[1]}" động từ ở dạng nguyên mẫu.`, rule: 'Modal + base verb', conf: 0.93 });
    });
    each(/\b(i|you|we|they|he|she|my \w+)\s+(want|wants|wanted|need|needs|needed|decide|decides|decided|hope|hopes|hoped|plan|plans|planned|try|tries|tried|forget|forgot)\s+(go|eat|buy|see|play|drink|read|make|do|visit|watch|learn|borrow|have|get|take|meet|study|send|find|ask|call|come|join|open|try|write|sell|know)\b/gi, (m) => {
      const s = m.index + m[0].length - m[3].length; if (overlaps(s, s + m[3].length)) return;
      edits.push({ start: s, end: s + m[3].length, wrong: m[3], right: 'to ' + m[3], type: 'grammar', sub: 'verb_to_infinitive', explanationVi: `Sau "${m[2]}" cần "to" + động từ nguyên mẫu.`, rule: 'want/need + to-infinitive', example: 'I want to go home.', confidence: 0.93 });
    });
    each(/\b(two|three|four|five|six|seven|eight|nine|ten|twenty|\d{1,4}|many|several|a few|these|those)\s+(book|apple|ticket|stamp|coin|cake|letter|day|week|year|hour|minute|friend|painting|picture|room|night|egg|bottle|cup|bag|box|stone|gem|tool|student|person|car|bike|house|tree|flower|dollar|key|map|card|song|word)\b(?!s)/gi, (m) => {
      if (/^(1|one)$/i.test(m[1])) return;
      const n = m[2].toLowerCase(); const pl = n === 'person' ? 'people' : /(s|x|ch|sh|o)$/.test(n) && n !== 'photo' ? n + 'es' : n.replace(/([^aeiou])y$/, '$1ie') + 's';
      const s = m.index + m[0].length - m[2].length; add(s, s + m[2].length, pl, { type: 'grammar', sub: 'plural_after_number', vi: 'Sau số đếm lớn hơn 1 (two, three…) danh từ đếm được ở số nhiều.', rule: 'Plural noun after numbers', ex: 'two books', conf: 0.93 });
    });
    each(/\b(i am|i'm) (not )?agree\b/gi, (m) => add(m.index, m.index + m[0].length, m[2] ? "I don't agree" : 'I agree', { type: 'grammar', sub: 'be_agree', vi: '"Agree" là động từ: nói "I agree", không có "am".', rule: 'agree is a verb', conf: 0.98 }));
    each(/\b(i|he|she|we|they|you) (have|has) (\d+|[a-z]+teen|ten|eleven|twelve|twenty) years? old\b/gi, (m) => {
      const be = /^i$/i.test(m[1]) ? 'am' : /^(he|she)$/i.test(m[1]) ? 'is' : 'are';
      const s = m.index + m[1].length + 1; add(s, s + m[2].length, be, { type: 'grammar', sub: 'age_be', vi: 'Nói tuổi dùng "be": I am 12 years old.', rule: 'be + years old', conf: 0.98 });
    });
    each(/\bthere (have|has) (many|a lot of|some|lots of|\d+|two|three|four|five|several|a|an|one)\b/gi, (m) => {
      const plural = !/^(a|an|one)$/i.test(m[2]); const s = m.index + 6; add(s, s + m[1].length, plural ? 'are' : 'is', { type: 'grammar', sub: 'there_be', vi: 'Diễn tả "có" dùng "there is / there are".', rule: 'there is / there are', conf: 0.93 });
    });
    each(/\bthere is (many|two|three|four|five|six|seven|eight|nine|ten|several|\d{2,})\b/gi, (m) => { const s = m.index + 6; add(s, s + 2, 'are', { type: 'grammar', sub: 'there_be', vi: 'Danh từ số nhiều đi với "there are".', rule: 'there are + plural', conf: 0.9 }); });
    each(/\b(don't|doesn't|didn't|can't|won't|never|do not|does not|did not) ([a-z]+ )?(nothing|nobody|nowhere)\b/gi, (m) => {
      const s = m.index + m[0].length - m[3].length; add(s, s + m[3].length, { nothing: 'anything', nobody: 'anybody', nowhere: 'anywhere' }[m[3].toLowerCase()], { type: 'grammar', sub: 'double_negative', vi: 'Tiếng Anh chuẩn không dùng hai từ phủ định trong một mệnh đề.', rule: 'No double negatives', conf: 0.9 });
    });
    each(/\b(i am|i'm|he is|she is|he's|she's|my \w+ is) (teacher|doctor|student|nurse|engineer|farmer|miner|painter|artist|manager|designer|soldier|singer|chef|postman|barista|driver|blacksmith|photographer|musician|archivist|trader|merchant|engineer|intern|officer)\b/gi, (m) => {
      const s = m.index + m[0].length - m[2].length; const art = /^[aeiou]/i.test(m[2]) ? 'an ' : 'a ';
      if (!overlaps(s, s + m[2].length)) edits.push({ start: s, end: s + m[2].length, wrong: m[2], right: art + m[2], type: 'grammar', sub: 'article_job', explanationVi: 'Nghề nghiệp số ít cần mạo từ a/an: "I am a student".', rule: 'a/an before singular jobs', example: 'She is a doctor.', confidence: 0.92 });
    });
    // 7 · articles a/an
    each(/\b(a|an)\s+([A-Za-z][a-z]*)\b/g, (m) => {
      const w = m[2].toLowerCase(); if (m[2].length > 1 && m[2] === m[2].toUpperCase()) return;
      const vowel = /^[aeiou]/.test(w);
      const needAn = (vowel && !L.AN_EXCEPT.has(w) && !/^(uni|use|usu|eu|one|ur[aio])/.test(w)) || L.A_EXCEPT.has(w);
      const art = m[1].toLowerCase();
      if (art === 'a' && needAn) add(m.index, m.index + 1, 'an', { type: 'grammar', sub: 'article_an', vi: 'Trước âm nguyên âm dùng "an".', rule: 'a / an', ex: 'an apple, an hour', conf: 0.95 });
      if (art === 'an' && !needAn && !vowel) add(m.index, m.index + 2, 'a', { type: 'grammar', sub: 'article_a', vi: 'Trước âm phụ âm dùng "a".', rule: 'a / an', ex: 'a book, a university', conf: 0.95 });
    });
    // 8 · comparatives, countables
    each(/\b(more|most) (better|worse|bigger|smaller|easier|harder|faster|cheaper|higher|older|younger|taller|shorter|happier|nicer|larger|longer|stronger|richer|prettier|busier|heavier|lighter|cleaner|safer|warmer|colder|hotter|best|worst|biggest|easiest|cheapest|tallest|largest|smallest|happiest|nicest|oldest|fastest|highest)\b/gi, (m) => add(m.index, m.index + m[0].length, m[2], { type: 'grammar', sub: 'double_comparative', vi: `"${m[2]}" đã là dạng so sánh, không thêm "${m[1]}".`, rule: 'No double comparative', conf: 0.98 }));
    each(/\bhow many (money|water|time|information|advice|homework|furniture|luggage|equipment|bread|rice|milk|coffee|tea|sugar|salt|gold|silver|copper|iron|coal|sand|paint|food|fruit|work|traffic|meat|cheese|paper)\b/gi, (m) => add(m.index, m.index + 8, 'how much', { type: 'grammar', sub: 'countable', vi: `"${m[1]}" là danh từ không đếm được: dùng "how much".`, rule: 'how much + uncountable', ex: 'How much money do you need?', conf: 0.97 }));
    each(/\b(informations|furnitures|advices|homeworks|equipments|luggages|baggages|knowledges|breads|rices|moneys|traffics)( are| were)?\b/gi, (m) => add(m.index, m.index + m[0].length, m[1].slice(0, -1) + (m[2] ? (/are/i.test(m[2]) ? ' is' : ' was') : ''), { type: 'grammar', sub: 'uncountable_plural', vi: `"${m[1].slice(0, -1)}" không đếm được: không thêm -s và đi với động từ số ít.`, rule: 'Uncountable nouns have no plural', conf: 0.97 }));
    each(/\b(i|he|she|it) (were)\b(?! you| i)/gi, (m) => { if (/\bif\s*$|\bwish\s*$/i.test(lowerSrc.slice(Math.max(0, m.index - 6), m.index))) return; const s = m.index + m[1].length + 1; add(s, s + 4, 'was', { type: 'grammar', sub: 'be_agreement', vi: 'I/he/she/it đi với "was" (trừ câu điều kiện/ước "If I were…", "I wish I were…").', rule: 'was / were', conf: 0.85 }); });
    each(/\b(you|we|they) (was)\b/gi, (m) => { const s = m.index + m[1].length + 1; add(s, s + 3, 'were', { type: 'grammar', sub: 'be_agreement', vi: 'You/we/they đi với "were".', rule: 'was / were', conf: 0.96 }); });
    // 9 · collocations
    for (const [re, fix, right, vi] of L.COLLOCATIONS) each(new RegExp(re.source, 'gi'), (m) => { const r = fix(m[0]); if (r && r.toLowerCase() !== m[0].toLowerCase()) add(m.index, m.index + m[0].length, r, { type: 'collocation', sub: 'collocation', vi, rule: `Use "${right}"`, ex: right, conf: 0.88 }); });
    // 10 · word form
    each(/\b(speak|speaks|spoke|play|plays|played|sing|sings|sang|cook|cooks|cooked|write|writes|wrote|draw|draws|drew|dance|dances|danced|swim|swims|swam|paint|paints|painted|work|works|worked)( English| it| them| the piano| football| well)? (very |really |so )?(good)(?=\s*[.!?,]|\s*$)/gi, (m) => { const s = m.index + m[0].length - 4; add(s, s + 4, 'well', { type: 'word_form', sub: 'adjective_adverb', vi: 'Bổ nghĩa cho động từ dùng trạng từ "well", không dùng tính từ "good".', rule: 'good (adj) vs well (adv)', ex: 'She sings very well.', conf: 0.9 }); });
    each(/\b(interesting|exciting|boring) (in|about|with)\b/gi, (m) => { const map = { interesting: 'interested', exciting: 'excited', boring: 'bored' }; add(m.index, m.index + m[1].length, map[m[1].toLowerCase()], { type: 'word_form', sub: 'ed_ing', vi: 'Cảm xúc của người dùng -ed (interested, excited, bored); -ing mô tả sự vật.', rule: '-ed vs -ing adjectives', ex: "I'm interested in art.", conf: 0.9 }); });
    each(/\b(drive|drives|drove|walk|walks|walked|speak|speaks|spoke|talk|talks|talked|work|works|worked|listen|listens|listened|read|reads|write|writes|wrote|play|plays|played) (careful|quiet|slow|quick|bad|loud|easy|happy|clear|beautiful|perfect|fluent|polite)(?=\s*[.!?,]|\s*$)/gi, (m) => { const s = m.index + m[0].length - m[2].length; add(s, s + m[2].length, ADV[m[2].toLowerCase()], { type: 'word_form', sub: 'adjective_adverb', vi: 'Bổ nghĩa cho động từ cần trạng từ (-ly).', rule: 'Adverb after verb', conf: 0.88 }); });
    each(/\ba (beauty) (girl|boy|place|painting|view|picture|city|garden|village|day|song|town|flower|park)\b/gi, (m) => { const s = m.index + 2; add(s, s + 6, 'beautiful', { type: 'word_form', sub: 'noun_adjective', vi: '"Beauty" là danh từ; trước danh từ cần tính từ "beautiful".', rule: 'Adjective before noun', conf: 0.93 }); });
    // 11 · time prepositions
    each(/\b(in|at) (monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\b/gi, (m) => add(m.index, m.index + m[1].length, 'on', { type: 'grammar', sub: 'preposition_time', vi: 'Thứ trong tuần dùng "on": on Monday.', rule: 'on + day', conf: 0.96 }));
    each(/\b(on|at) (january|february|march|april|may|june|july|august|september|october|november|december)\b(?!\s+\d)/gi, (m) => { if (/^may$/i.test(m[2]) && /^at$/i.test(m[1])) return; add(m.index, m.index + m[1].length, 'in', { type: 'grammar', sub: 'preposition_time', vi: 'Tháng dùng "in": in May.', rule: 'in + month', conf: 0.9 }); });
    each(/\bin (\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) o'clock\b/gi, (m) => add(m.index, m.index + 2, 'at', { type: 'grammar', sub: 'preposition_time', vi: 'Giờ đồng hồ dùng "at": at 3 o\'clock.', rule: 'at + clock time', conf: 0.96 }));
    each(/\bin night\b/gi, (m) => add(m.index, m.index + 2, 'at', { type: 'grammar', sub: 'preposition_time', vi: 'Nói "at night".', rule: 'at night', conf: 0.95 }));
    each(/\bat (19|20)\d\d\b/gi, (m) => add(m.index, m.index + 2, 'in', { type: 'grammar', sub: 'preposition_time', vi: 'Năm dùng "in": in 2020.', rule: 'in + year', conf: 0.95 }));
    each(/\bon the (morning|afternoon|evening)\b(?! of)/gi, (m) => add(m.index, m.index + 2, 'in', { type: 'grammar', sub: 'preposition_time', vi: 'Nói "in the morning / afternoon / evening".', rule: 'in the morning', conf: 0.92 }));
    // 12 · tense with explicit past time words
    if (hasPast) {
      each(/\b(i|you|he|she|it|we|they)\s+([a-z']+)\b/gi, (m) => {
        const before = lowerSrc.slice(Math.max(0, m.index - 10), m.index);
        if (/\b(did|will|would|can|could|to|should|might|may|must)\s*$/.test(before)) return;
        const w = m[2].toLowerCase(); const s = m.index + m[0].length - m[2].length;
        if (PAST_BE[w] && !/'m/.test(w)) { add(s, s + m[2].length, PAST_BE[w], { type: 'tense', sub: 'past_marker', vi: 'Có mốc thời gian quá khứ: dùng was/were.', rule: 'Past simple of be', conf: 0.85 }); return; }
        const v = verbInfo(w); if (!v || (v.kind !== 'base' && v.kind !== 'third') || v.base === 'be' || SKIP_PAST.has(v.base)) return;
        const info = L.verbs.get(v.base); if (!info || info.past === info.base) return;
        add(s, s + m[2].length, info.past, { type: 'tense', sub: 'past_marker', vi: 'Câu có mốc thời gian quá khứ (yesterday, last…, ago) nên dùng thì quá khứ đơn.', rule: 'Past simple with past time words', ex: 'I went to the park yesterday.', conf: 0.85 });
      });
    }
    edits.sort((a, b) => a.start - b.start);
    let corrected = '', pos = 0;
    for (const e of edits) { corrected += src.slice(pos, e.start) + e.right; pos = e.end; }
    corrected = (corrected + src.slice(pos)).replace(/\s{2,}/g, ' ').replace(/\s+([,.!?])/g, '$1');
    const errorTypes = [...new Set(edits.map((e) => e.type))];
    return {
      status: edits.length ? 'incorrect' : 'no_rule_match',
      note: edits.length ? '' : 'Không có quy tắc nào phát hiện lỗi. Điều này không chứng minh câu hoàn toàn đúng.',
      errors: edits, errorTypes, corrected: edits.length ? corrected : src,
      asrSuspect: edits.some((e) => e.type === 'asr'), mode,
    };
  }
  // Locate a model-reported error ("wrong" text) inside the original sentence for highlighting.
  function locate(original, wrong, from = 0) {
    if (!wrong) return null;
    const i = String(original).toLowerCase().indexOf(String(wrong).toLowerCase(), from);
    return i < 0 ? null : { start: i, end: i + String(wrong).length };
  }
  return { check, locate, TYPES, TYPE_VI };
});
