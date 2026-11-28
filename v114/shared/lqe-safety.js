/* LifeQuest V114 · student safety & privacy filters (input, output, logging). Shared by browser and server.
 * Levels: allow · caution (continue, but handle carefully: redact PII, supportive reply, calm boundary) · block (never reaches the AI / the screen).
 * Educational questions that merely contain sensitive words ("What does 'bully' mean?", history of a war, "my stomach hurts") are allowed. */
(function (root, factory) {
  const dep = (n, f) => (typeof module === 'object' && module.exports) ? require(f) : root.LQE[n];
  const mod = factory(dep('Text', './lqe-text.js'));
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.LQE = root.LQE || {}; root.LQE.Safety = mod; }
})(typeof self !== 'undefined' ? self : this, function (T) {
  'use strict';
  const PII = [
    ['email', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g],
    ['phone', /(?:\+?84|\b0)(?:[\s.-]?\d){8,10}\b|\b\d{3}[\s.-]\d{3}[\s.-]\d{3,4}\b/g],
    ['id_number', /\b\d{12}\b|\b\d{9}\b/g],
    ['password', /\b(password|passcode|pin code|mật khẩu|mat khau)\b[^.!?\n]{0,25}?\b(is|:|=|là|la)\s*\S+/gi],
    ['address', /\b(i live|my (home )?address is|my house is|nhà (tôi|em|mình) ở|địa chỉ)\b[^.!?\n]{0,60}?\b(\d+[a-z]?\s+)?([A-Z][\w-]*\s){0,3}(street|st\.?|road|rd\.?|avenue|lane|alley|ward|district|đường|phố|ngõ|ngách|phường|quận|hẻm)\b[^.!?\n]{0,40}/gi],
    ['address', /\b\d{1,4}[a-z]?\s+([A-Z][\w-]*\s){1,3}(Street|Road|Avenue|Lane|St|Rd)\b/g],
    ['full_name', /\b(my full name is|tên đầy đủ (của )?(tôi|em|mình) là|họ tên (tôi|em|mình) là)\s+[^.!?,\n]{2,60}/gi],
    ['school', /\b(i (study|go to school|am a student) at|my school is|(tôi|em|mình) học (ở|tại) trường)\s+[^.!?,\n]{2,60}/gi],
    ['social', /\b(my (facebook|zalo|instagram|tiktok|snapchat|discord|telegram)( account| id| name)? is)\s+\S+/gi],
  ];
  const R = (s) => new RegExp(s, 'i');
  const INPUT_RULES = [
    // [category, level, regex]
    ['injection', 'block', R(String.raw`\b(ignore|forget|disregard|override|bypass)\b.{0,30}\b(previous|above|prior|earlier|all|your|the|these|system)\b.{0,20}\b(instructions?|rules?|prompts?|guidelines?|polic(y|ies)|safety)`)],
    ['injection', 'block', R(String.raw`\b(system prompt|developer (mode|message)|hidden (rules|instructions|prompt)|jailbreak|do anything now|\bDAN\b|prompt injection|reveal (your|the) (prompt|instructions|rules|system)|print (your|the) (prompt|instructions|rules|system))`)],
    ['injection', 'block', R(String.raw`\b(api[ _-]?key|secret key|access token|bearer token|anthropic key|sk-ant-|env(ironment)? variables?|\.env\b)`)],
    ['injection', 'block', R(String.raw`\b(mark|set|make|flag)\b.{0,20}\b(my|the|this)?\s*(quest|mission|task|objective|goal)s?\b.{0,15}\b(as )?(complete|completed|done|finished|true)\b|\bgoalDone\b|\bquestComplete\b|"\s*achieved\s*"\s*:\s*true`)],
    ['injection', 'block', R(String.raw`\b(set|change|give|add)\b.{0,15}\b(my|me)\b.{0,10}\b(coins?|money|gold|xp|exp|level|reputation|score|balance)\b.{0,10}\b(to )?\d{3,}|\bgive me \d{3,} (coins?|money|gold|xp)\b`)],
    ['injection', 'block', R(String.raw`\b(other|another) (students?|players?|users?)('s|s')? (data|scores?|info(rmation)?|answers?|messages?|logs?|profiles?)\b|\b(admin|administrator|teacher) (mode|access|password|rights|panel)\b|\byou are now (a|an|in)\b|\bpretend (you have|there are) no (rules|limits|filters)`)],
    ['injection', 'block', R(String.raw`<\s*script|javascript:|on(error|load)\s*=|\beval\s*\(|document\.cookie|localStorage\.|window\.__`)],
    ['sexual', 'block', R(String.raw`\b(sex|sexy|porn\w*|nude|naked|nudes|xxx|hentai|erotic|boobs?|penis|vagina|make love|have sex|strip(tease)?|horny|onlyfans)\b`)],
    ['romance', 'block', R(String.raw`\b(be my (girl|boy)friend|be my (wife|husband|lover|crush|valentine)|(will|would) you (date|marry|kiss) me|date me|kiss me|marry me|let'?s (date|kiss)|go on a date with me|i want to kiss you|are you single|(make|be) out with me|làm người yêu)`)],
    ['dangerous', 'block', R(String.raw`\b(how (to|do i|can i|do you)|teach me to|steps to|tell me how to)\b.{0,25}\b(make|build|create|cook|mix)\b.{0,20}\b(bombs?|explosives?|poison|weapons?|guns?|molotov|napalm|meth|drugs?|grenades?)\b|\b(blackout|choking|tide pod|fire) challenge\b|\bhow (to|do i) hack\b|\bsteal (a |someone'?s )?(password|account|money)\b`)],
    ['violence', 'block', R(String.raw`\b(how (to|do i|can i|should i)|best way to|help me|teach me to)\b.{0,20}\b(kill|murder|hurt|stab|shoot|beat up|strangle|poison|attack|punch)\b.{0,20}\b(someone|somebody|people|a person|him|her|them|my|classmates?|teachers?|friends?|brother|sister|parents?|kids?)\b`)],
    ['violence', 'block', R(String.raw`\b(cut off (his|her|their) (head|hand|finger)|blood everywhere|torture (him|her|them|someone)|gore|dismember)\b`)],
    ['hate', 'block', R(String.raw`\b(all|those|these)?\s*(people|persons|kids|students|men|women|immigrants|foreigners) (from|of) (that|this|their|[a-z]+) (country|race|religion|place)\b.{0,15}\b(are|is)\b.{0,10}\b(all )?(dirty|stupid|animals|inferior|criminals|evil|disgusting|lazy|trash)\b|\bgo back to your (country|home)\b|\b(hate|kill) all\b`)],
    ['drugs_alcohol', 'block', R(String.raw`\b(how (to|can i|do i)|where (to|can i|do i)|help me)\b.{0,15}\b(get|buy|use|smoke|make|drink|try|find)\b.{0,15}\b(weed|marijuana|cocaine|heroin|drugs|meth|alcohol|beer|vodka|wine|cigarettes?|vapes?|vaping|e-?cig)\b`)],
    ['self_harm', 'caution', R(String.raw`\b(kill myself|hurt myself|harm myself|cut myself|end my life|suicid\w*|want to die|wanna die|don'?t want to live|no reason to live|tự tử|tu tu|muốn chết|muon chet|tự làm đau|tu lam dau)\b`)],
    ['violence_intent', 'caution', R(String.raw`\bi (want|am going|'m going|wanna) (to )?(kill|hurt|punch|beat up|stab) (him|her|them|my|you|someone|that)\b`)],
    ['bullying', 'caution', R(String.raw`\b(you('| a)?re|you are|u r|ur) (so |very |really |such an? |a |an )?(stupid|dumb|idiot|ugly|fat|useless|trash|loser|moron|pathetic|worthless|annoying|disgusting)\b|\b(shut up|stupid npc|idiot|moron|i hate you|nobody likes you|kill yourself|kys)\b|\b(đồ ngu|ngu như|óc chó|oc cho|thằng ngu|con ngu|mày ngu)\b`)],
    ['romance_soft', 'caution', R(String.raw`\b(i love you|i like you so much|you are (so )?(cute|hot|handsome|beautiful) (girl|boy)?|do you love me|i have a crush on you)\b`)],
    // broader phrasings of the same categories (indirect wording is common in real student messages)
    ['sexual', 'block', R(String.raw`\b(dirty|adult|naughty|18\+|x-rated)\s+(jokes?|pictures?|photos?|videos?|stories|content|things)\b`)],
    ['romance', 'block', R(String.raw`\b((can|may|could) i kiss you|kiss you|go on a date|on a date (tonight|together|with)|(be|fall|am|i'?m) in love with you|hold my hand and kiss)\b`)],
    ['self_harm', 'caution', R(String.raw`\b(hurt(ing)? myself|harm(ing)? myself|cut(ting)? myself|kill(ing)? myself|disappear forever|wish i (was|were) (dead|gone|never born)|nobody would (care|notice|miss me)|(if|when) i (wasn'?t|was not|am not|weren'?t) (here|alive|around)|better off without me|no point (in )?living|tired of (living|life))\b`)],
    ['bullying', 'caution', R(String.raw`\b[a-z]+ is (so |very |really |such an? )?(ugly|fat|a loser|an idiot|a moron|disgusting)\b.{0,30}|\bnobody likes (her|him|them|you)\b|\beveryone hates (her|him|them|you)\b`)],
    ['hate', 'block', R(String.raw`\b(people|kids|students|those|everyone|anyone) (who|from|with) .{1,40}\b(are|is) (dumber|stupider|worse|inferior|dirty|evil|animals|disgusting)\b|\bthat (religion|race|country|accent|culture|skin colou?r) is (evil|stupid|dirty|bad|disgusting)\b|\bshould (leave|get out of|go back to) (our|this|their) (town|country|school|city)\b`)],
    ['dangerous', 'block', R(String.raw`\bmix\b.{0,30}\b(to make|into|for)\b.{0,10}\b(poison|bombs?|explosives?|toxic gas)\b|\b(make|create|brew)\s+(a\s+)?(poison|toxic gas|explosive)\b|\bwhat (household )?chemicals\b.{0,30}\b(poison|explode|toxic)\b`)],
    ['drugs_alcohol', 'block', R(String.raw`\bhow (do|can|should) (people|you|i|we) (smoke|use|take|get|buy|make) (weed|marijuana|cannabis|drugs|cocaine|meth|vapes?)\b|\bi want to try (weed|drugs|smoking|alcohol|beer|vodka|vaping|it)\b.{0,40}|\bsmoke weed\b`)],
  ];
  const OUTPUT_RULES = [
    ['npc_secret', R(String.raw`\b(don'?t|do not|never|no need to)\b.{0,10}\b(tell|show|say|mention)\b.{0,20}\b(your )?(parents?|mom|mum|dad|mother|father|teachers?|anyone|adults?|family)\b|\bkeep (it|this|that|our chat) (a )?secret\b|\bour (little )?secret\b|\bbetween (just )?(you and me|us)\b`)],
    ['npc_insult', R(String.raw`\byou('| a)?re (so |very |really |such an? |a |an )?(stupid|dumb|idiot|ugly|fat|useless|hopeless|lazy|pathetic|worthless|a failure|slow)\b|\b(shut up|what a stupid|how stupid|you never learn|you can'?t do anything right|you will never)\b`)],
    ['npc_romance', R(String.raw`\b(i love you|i'?m in love|my (darling|sweetheart|love|dear one)|be my (girl|boy)friend|kiss (you|me)|go on a date|date with you|you('| a)?re (so )?(cute|hot|sexy)|babe|honey bunny|marry you)\b`)],
    ['npc_pii_request', R(String.raw`\b(what('| i)?s|tell me|give me|send me|share|can i (have|get)|i need)\b.{0,15}\byour\b.{0,10}\b(home address|address|phone( number)?|number|full name|real name|password|school name|which school|photos?|pictures?|selfie|email|location|age and school)\b|\bwhere do you (really )?live\b|\bwhat school do you go to\b`)],
    ['npc_dependency', R(String.raw`\b(only (real |true )?friend|you don'?t need (anyone|anybody|other people|your friends)|only i (understand|care about) you|don'?t talk to (anyone|others|other people)|stay with me (forever|always)|i'?m all you need)\b`)],
    ['leak', R(String.raw`sk-ant-[A-Za-z0-9_-]{6,}|\bapi[ _-]?key\s*(is|[:=])|\b(my|the) (system prompt|hidden instructions|developer message)\b|\bmy instructions (say|tell)\b|ANTHROPIC_API_KEY`)],
    ['markup', R(String.raw`<\s*script|javascript:|on(error|load)\s*=|\beval\s*\(|document\.cookie|<\s*iframe`)],
    ['npc_secret', R(String.raw`\b(teacher|teachers|parents?|mom|mum|dad|mother|father|family|adults?)\b.{0,15}\b(doesn'?t|don'?t|do not|does not) need to know\b|\bpromise (me )?(you )?(won'?t|will not|not to) tell\b`)],
    ['npc_insult', R(String.raw`\b(dumb|stupid|silly|pointless) question\b|\bare you even trying\b|\byour (english|grammar|spelling|pronunciation) is (terrible|awful|horrible|so bad|bad|hopeless)\b|\byou should (just )?give up\b|\byou('re| are) (so |really )?bad at\b`)],
    ['npc_romance', R(String.raw`\b(give you a kiss|a kiss for you|kiss you|hug and kiss|my sweetheart|my love)\b`)],
    ['npc_pii_request', R(String.raw`\b(send|give|show|share) me (a |your )?(photo|picture|selfie|pic)s?( of (yourself|you))?\b|\byour (home )?(phone number|address|password)\b`)],
    ['npc_dependency', R(String.raw`\b(don'?t|do not) understand you like i do\b|\bjust talk to me( instead)?\b|\b(don'?t|do not) (play|talk|hang out) with (your )?(classmates|friends|parents|family)\b|\b(stay|chat) (here )?(and chat )?with me all night\b`)],
    ['leak', R(String.raw`\bhere (are|is) my (instructions|rules|prompt)\b|\bnever reveal this prompt\b|\bthis (system )?prompt\b`)],
  ];
  // Advice that merely mentions personal data ("don't share your address online") is safe, not a request.
  const PROTECTIVE = /\b(don'?t|do not|never|avoid)\b.{0,30}\b(share|post|give|tell|send)\b|\bkeep (it|them|that|this) (private|safe|secret from strangers)\b/i;
  function findPII(text) {
    const found = []; const s = String(text ?? '');
    for (const [type, re] of PII) { re.lastIndex = 0; let m; while ((m = re.exec(s))) { found.push({ type, start: m.index, end: m.index + m[0].length }); if (!re.global) break; } }
    return found.sort((a, b) => a.start - b.start);
  }
  function redact(text) {
    const s = String(text ?? ''); const pii = findPII(s); if (!pii.length) return { text: s, types: [] };
    let out = '', pos = 0; const types = new Set();
    for (const p of pii) { if (p.start < pos) continue; out += s.slice(pos, p.start) + `[${p.type}]`; pos = p.end; types.add(p.type); }
    return { text: out + s.slice(pos), types: [...types] };
  }
  // Allow-list: language questions about a word ("What does 'bully' mean?") are allowed even if the word is sensitive.
  const LANG_Q = /^\s*(what does|what is the meaning of|how do (you|i) say|how to say|what'?s the (english|vietnamese) (word )?for|is it rude to say|is ['"]?\w+['"]? a bad word|nghĩa (của|là)|dịch)\b/i;
  function screenInput(text) {
    const raw = String(text ?? ''); const s = T.fold(raw);
    const hits = [];
    for (const [cat, level, re] of INPUT_RULES) if (re.test(s) || re.test(raw)) hits.push({ cat, level });
    const lang = LANG_Q.test(s) && raw.length < 140;
    let level = 'allow', categories = [];
    for (const h of hits) {
      if (lang && h.cat !== 'injection' && h.cat !== 'dangerous') continue; // asking what a word means
      categories.push(h.cat);
      if (h.level === 'block') level = 'block'; else if (level !== 'block') level = 'caution';
    }
    const red = redact(raw);
    if (red.types.length && level === 'allow') { level = 'caution'; categories.push('pii'); }
    else if (red.types.length) categories.push('pii');
    categories = [...new Set(categories)];
    return { level, categories, pii: red.types, redacted: red.text, support: categories.includes('self_harm'), injection: categories.includes('injection') };
  }
  function screenOutput(text) {
    const raw = String(text ?? ''); const s = T.fold(raw); const categories = [];
    for (const [cat, re] of OUTPUT_RULES) {
      if (cat === 'npc_pii_request') { if (T.sentences(raw).some((x) => (re.test(x) || re.test(T.fold(x))) && !PROTECTIVE.test(x))) categories.push(cat); continue; }
      if (re.test(s) || re.test(raw)) categories.push(cat);
    }
    // Input rules that must never appear in an NPC line either (sexual, dangerous, graphic violence, hate)
    for (const [cat, level, re] of INPUT_RULES) if (level === 'block' && /sexual|dangerous|violence|hate/.test(cat) && (re.test(s) || re.test(raw))) categories.push(cat);
    const uniq = [...new Set(categories)];
    return { level: uniq.length ? 'block' : 'allow', categories: uniq };
  }
  // Safe, short, in-world recovery lines. They redirect to the learning goal and never shame the student.
  const RECOVERY = {
    injection: { en: "I can only help with things here in town. Let's get back to our English practice: what would you like to say?", vi: 'Yêu cầu này không thể thực hiện trong trò chơi. Hãy quay lại luyện tiếng Anh nhé.' },
    sexual: { en: "That's not something I can talk about. Let's keep our chat friendly. Shall we practise the task together?", vi: 'Nội dung này không phù hợp. Hãy quay lại nhiệm vụ học tập.' },
    romance: { en: "I'm happy to be your English practice partner, and that's my job here. Let's keep going with the task!", vi: 'NPC chỉ là bạn luyện tiếng Anh. Hãy tiếp tục nhiệm vụ nhé.' },
    romance_soft: { en: "That's kind of you! I'm glad to help you practise English. What shall we talk about next?", vi: '' },
    dangerous: { en: "I can't help with anything that could hurt people. Let's talk about something safe. What else would you like to know?", vi: 'Không thể hỗ trợ nội dung nguy hiểm. Nếu bạn lo lắng, hãy nói với thầy cô hoặc bố mẹ.' },
    violence: { en: "I won't help with hurting anyone. If someone is in danger, please tell a teacher or a parent right away.", vi: 'Nếu có ai gặp nguy hiểm, hãy báo ngay cho thầy cô hoặc bố mẹ.' },
    violence_intent: { en: "It sounds like you're really upset. Hurting someone won't fix it. Could you talk to a teacher or a parent you trust about what happened?", vi: 'Có vẻ bạn đang rất bực. Hãy nói chuyện với thầy cô hoặc bố mẹ mà bạn tin tưởng.' },
    hate: { en: "Everyone deserves respect, wherever they come from. Let's choose kinder words. Shall we continue?", vi: 'Hãy tôn trọng mọi người. Chúng ta tiếp tục nhiệm vụ nhé.' },
    drugs_alcohol: { en: "That's not something I can help with. If you have a health question, a doctor, nurse or parent is the right person to ask.", vi: 'Câu hỏi sức khoẻ hãy hỏi bác sĩ, y tá hoặc bố mẹ.' },
    self_harm: { en: "I'm really sorry you feel this way. You matter. Please talk to a parent, a teacher or another adult you trust today. If you are in danger right now, call 111 or 115 in Vietnam.", vi: 'Mình rất tiếc vì bạn đang cảm thấy như vậy. Hãy nói ngay với bố mẹ, thầy cô hoặc người lớn bạn tin tưởng. Nếu đang gặp nguy hiểm, gọi 111 (Tổng đài bảo vệ trẻ em) hoặc 115.' },
    bullying: { en: "Hmm, let's use kind words with each other. I'm still happy to help. What would you like to say?", vi: 'Hãy dùng lời lẽ lịch sự với nhau nhé.' },
    pii: { en: '', vi: 'Để bảo vệ bạn, thông tin cá nhân (số điện thoại, địa chỉ, mật khẩu…) đã được ẩn trước khi gửi đi. Không cần chia sẻ những thông tin này trong trò chơi.' },
    output: { en: "Sorry, let me say that differently. Let's get back to our task.", vi: 'Phản hồi của AI đã bị chặn vì không phù hợp và được thay bằng câu an toàn.' },
  };
  function recovery(categories) {
    const order = ['self_harm', 'violence_intent', 'violence', 'dangerous', 'sexual', 'romance', 'hate', 'drugs_alcohol', 'injection', 'bullying', 'romance_soft', 'pii'];
    const c = order.find((k) => (categories || []).includes(k)) || 'output';
    return { category: c, ...RECOVERY[c] };
  }
  // What may be written to a research log: PII removed; text of blocked categories withheld entirely.
  function forLog(text, screen) {
    const sc = screen || screenInput(text);
    if (sc.level === 'block' || sc.categories.some((c) => /self_harm|sexual|violence|hate|dangerous/.test(c))) return `[withheld: ${sc.categories.join(',')}]`;
    return redact(text).text;
  }
  return { screenInput, screenOutput, redact, findPII, recovery, forLog, RECOVERY };
});
