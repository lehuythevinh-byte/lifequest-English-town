/* LifeQuest V114 · shared word lists used by the grammar checker, intent checker and validator. */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) module.exports = mod;
  else { root.LQE = root.LQE || {}; root.LQE.Lexicon = mod; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  // base past participle
  const IRREGULAR = `be was been|become became become|begin began begun|break broke broken|bring brought brought|build built built|buy bought bought|catch caught caught|choose chose chosen|come came come|cost cost cost|cut cut cut|do did done|draw drew drawn|drink drank drunk|drive drove driven|eat ate eaten|fall fell fallen|feed fed fed|feel felt felt|fight fought fought|find found found|fly flew flown|forget forgot forgotten|forgive forgave forgiven|freeze froze frozen|get got gotten|give gave given|go went gone|grow grew grown|hang hung hung|have had had|hear heard heard|hide hid hidden|hit hit hit|hold held held|hurt hurt hurt|keep kept kept|know knew known|lead led led|learn learned learned|leave left left|lend lent lent|let let let|lie lay lain|lose lost lost|make made made|mean meant meant|meet met met|pay paid paid|put put put|read read read|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said said|see saw seen|sell sold sold|send sent sent|set set set|shake shook shaken|shine shone shone|shoot shot shot|show showed shown|shut shut shut|sing sang sung|sink sank sunk|sit sat sat|sleep slept slept|speak spoke spoken|spend spent spent|stand stood stood|steal stole stolen|stick stuck stuck|swim swam swum|take took taken|teach taught taught|tear tore torn|tell told told|think thought thought|throw threw thrown|understand understood understood|wake woke woken|wear wore worn|win won won|write wrote written|dig dug dug|bite bit bitten|blow blew blown|light lit lit|wind wound wound|sweep swept swept|deal dealt dealt|bend bent bent|bleed bled bled|seek sought sought|split split split|spread spread spread`;
  const REGULAR = 'like love hate want need live work play watch study walk talk visit open close start finish help ask answer call clean cook dance enjoy explain fix follow happen hope invite jump laugh listen look move order paint plan practice practise prefer rain remember repair return save share shop smile stay stop travel try turn use wait wash wish worry agree arrive book borrow carry change check climb collect count cross decide describe design discuss email improve join kick land miss mix need pick pull push reach relax rest search sign solve support taste thank train trade type wonder fill guard protect mine sort haul polish exhibit photograph sketch interview schedule organize organise negotiate compare plant water hunt reply apply deliver repeat record report attack defend march marry lend rescue bargain offer accept refuse complain cancel confirm review present prepare imagine believe dream create draw learn earn rent print sail rule'.split(' ');
  const verbs = new Map();
  for (const row of IRREGULAR.split('|')) { const [b, p, pp] = row.trim().split(/\s+/); verbs.set(b, { base: b, past: p, pp, irregular: true }); }
  const third = (b) => b === 'have' ? 'has' : b === 'be' ? 'is' : b === 'do' ? 'does' : b === 'go' ? 'goes'
    : /(s|sh|ch|x|z|o)$/.test(b) ? b + 'es' : /[^aeiou]y$/.test(b) ? b.slice(0, -1) + 'ies' : b + 's';
  const regPast = (b) => /e$/.test(b) ? b + 'd' : /[^aeiou]y$/.test(b) ? b.slice(0, -1) + 'ied'
    : /^(stop|plan|shop|drop|jog|hug|beg|chat|admit|prefer|travel|ban|clap|grab|nod|rob|rub|skip|slip|step|trip|wrap|occur|refer|regret|commit|control|patrol)$/.test(b) ? b + b.slice(-1) + 'ed' : b + 'ed';
  const ing = (b) => b === 'be' ? 'being' : b === 'lie' ? 'lying' : b === 'die' ? 'dying' : /ie$/.test(b) ? b.slice(0, -2) + 'ying'
    : /[^e]e$/.test(b) ? b.slice(0, -1) + 'ing' : /^(stop|plan|shop|run|swim|sit|get|put|cut|begin|dig|win|hit|jog|travel|drop|chat|set|forget|prefer)$/.test(b) ? b + b.slice(-1) + 'ing' : b + 'ing';
  for (const b of REGULAR) if (!verbs.has(b)) verbs.set(b, { base: b, past: regPast(b), pp: regPast(b), irregular: false });
  for (const v of verbs.values()) { v.third = third(v.base); v.ing = ing(v.base); }
  const form = new Map(); // any form -> {base, kind}
  for (const v of verbs.values()) {
    form.set(v.base, { base: v.base, kind: 'base' });
    if (!form.has(v.third)) form.set(v.third, { base: v.base, kind: 'third' });
    if (!form.has(v.past) || form.get(v.past).kind !== 'base') form.set(v.past, { base: v.base, kind: 'past' });
    if (v.pp !== v.past && !form.has(v.pp)) form.set(v.pp, { base: v.base, kind: 'pp' });
    if (!form.has(v.ing)) form.set(v.ing, { base: v.base, kind: 'ing' });
  }
  // Over-regularised learner forms (buyed, goed, eated…) are recognised as the past of the right verb.
  for (const v of verbs.values()) if (v.irregular) { const wrong = regPast(v.base); if (!form.has(wrong)) form.set(wrong, { base: v.base, kind: 'past', learnerForm: true }); }
  // Base forms that equal their past form (put, cut, read…) stay "base" so they never trigger tense rules.
  const PRONOUN_SUBJECTS = ['i', 'you', 'he', 'she', 'it', 'we', 'they'];
  const OBJ_TO_SUBJ = { me: 'i', us: 'we', him: 'he', them: 'they', her: 'she' };
  const NEGATORS = ['not', 'no', 'never', 'nobody', 'nothing', 'none', 'neither', 'nor', 'nowhere', 'cannot', 'without'];
  const PAST_TIME = /\b(yesterday|last (night|week|month|year|summer|winter|spring|autumn|fall|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday|time)|\d+ (days?|weeks?|months?|years?|hours?|minutes?) ago|(a|one|two|three|few|many|long) (days?|weeks?|months?|years?|hours?) ago|ago|in (19|20)\d\d|this morning|earlier today|when i was (a )?(child|kid|young|little))\b/;
  const FUTURE_TIME = /\b(tomorrow|next (week|month|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday|time|summer|weekend)|tonight|soon|later|in (\d+|a few|two|three) (days|weeks|months|years|minutes|hours))\b/;
  const MODAL_CLASSES = {
    desire: /\b(want|wants|wanted|would like|'d like|wish|wishes|hope|hopes|feel like|would love|prefer)\b/,
    obligation: /\b(must|have to|has to|had to|need to|needs to|should|ought to|got to|required)\b/,
    ability: /\b(can|could|able to)\b/,
    possibility: /\b(may|might|maybe|perhaps|probably|possibly)\b/,
    permission: /\b(may i|can i|could i|allowed to)\b/,
  };
  const HEDGES = /\b(maybe|perhaps|probably|possibly|might|may|i think|i guess|i suppose|i am not sure|i'm not sure|not sure|i believe|seems?|kind of|a bit)\b/;
  const CERTAIN = /\b(definitely|certainly|surely|of course|i know|absolutely|always|for sure|without doubt|clearly)\b/;
  const POSITIVE = 'like likes liked love loves loved enjoy enjoys enjoyed prefer agree agreed good great better best happy beautiful interesting fun nice wonderful amazing excellent favorite favourite fantastic glad cool lovely awesome delicious easy safe friendly kind brave proud excited interested'.split(' ');
  const NEGATIVE = 'hate hates hated dislike dislikes disliked disagree disagreed bad worse worst sad boring bored ugly terrible awful horrible difficult hard dangerous angry upset scared afraid tired sick poor unhappy unfriendly lonely worried annoying annoyed'.split(' ');
  const NUMBER_WORDS = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100, thousand: 1000, first: 1, second: 2, third: 3, half: 0.5, dozen: 12, couple: 2 };
  const QUANT_WORDS = ['a few', 'few', 'many', 'several', 'a lot of', 'lots of', 'a little', 'little', 'much', 'all', 'most', 'some', 'every', 'both', 'none'];
  const PLACE_NOUNS = 'library school park bank station cafe café coffee shop store market mine inn hotel hospital cinema museum office church restaurant square plaza street road bridge river lake forest mountain hill valley village town city camp hall archive tower studio canteen lab center centre desk garden waterfall trail house home room classroom yard forge stall gallery exhibition alley stage boulevard island harbor harbour port beach cave temple palace castle gate airport farm kitchen'.split(' ');
  const PLACE_NOUN_RE = /\b(Tower|Castle|Harbou?r|Cave|Temple|Street|Road|Avenue|Market|Station|Hall|Museum|Shop|Store|Park|Bridge|Island|Forest|Lake|Mountain|Village|City|Town|Palace|Gate|Square|Garden|Tavern|Inn|Academy|School|Library|Mine|Camp|Valley|Waterfall|Trail|Lab|Studio|Desk|Center|Centre|Canteen|Office|Archive|Yard|Forge|Stall|Stalls|Gallery|Alley|Stage|Boulevard|Plaza|Port|Beach|Kingdom|Dungeon|Fortress|Arena|Ruins|Lighthouse|Bay|Peak|Volcano|Desert|Swamp|Harbor|Hotel|Hospital|Cinema|Church|Restaurant|Bank|Lobby|House|Council|Wall|Exhibition|Dam|Crossing|Path|Store|Tent|Shrine|Pyramid|Airport|Harbor|Spaceport|Observatory|Cathedral|Stadium|Mall|Tunnel|Canyon|Glacier|Oasis|Citadel)\b/;
  const ITEM_NOUN_RE = /\b(Key|Sword|Crystal|Gem|Amulet|Ring|Map|Scroll|Potion|Coin|Coins|Shield|Crown|Wand|Orb|Relic|Medal|Badge|Ticket|Book|Stone|Chest|Treasure|Diamond|Card|Pass|Heart|Brush|Hammer|Flame|Feather|Lamp|Mirror|Cloak|Boots|Bow|Staff|Spear|Axe|Pickaxe|Lantern|Compass|Chalice|Egg|Pearl|Jewel|Necklace|Bracelet|Horn|Drum|Flute|Machine|Engine|Device|Elixir)\b/;
  const UNCOUNTABLE = 'money water information advice homework furniture luggage baggage equipment knowledge research news music bread rice milk coffee tea sugar salt traffic weather work time gold silver copper iron coal sand paint art food fruit meat cheese butter paper wood glass hair'.split(' ');
  const HOMOPHONES = [
    ['by', 'buy'], ['peace', 'piece'], ['write', 'right'], ['here', 'hear'], ['their', 'there'], ['no', 'know'], ['weak', 'week'],
    ['son', 'sun'], ['meat', 'meet'], ['one', 'won'], ['eight', 'ate'], ['sea', 'see'], ['male', 'mail'], ['flower', 'flour'],
    ['pair', 'pear'], ['whole', 'hole'], ['wait', 'weight'], ['road', 'rode'], ['steal', 'steel'], ['sale', 'sail'], ['tail', 'tale'],
    ['wear', 'where'], ['would', 'wood'], ['for', 'four'], ['to', 'two'], ['too', 'two'], ['new', 'knew'], ['red', 'read'],
    ['break', 'brake'], ['plain', 'plane'], ['buy', 'bye'], ['hour', 'our'], ['knight', 'night'], ['not', 'knot'], ['mine', 'mind'],
  ];
  const homophoneOf = new Map();
  for (const [a, b] of HOMOPHONES) { (homophoneOf.get(a) || homophoneOf.set(a, new Set()).get(a)).add(b); (homophoneOf.get(b) || homophoneOf.set(b, new Set()).get(b)).add(a); }
  const MISSPELL = { recieve: 'receive', beautifull: 'beautiful', freind: 'friend', freinds: 'friends', definately: 'definitely', wich: 'which', becouse: 'because', becuase: 'because', beacause: 'because', untill: 'until', tommorow: 'tomorrow', tomorow: 'tomorrow', tommorrow: 'tomorrow', accross: 'across', beggining: 'beginning', belive: 'believe', buisness: 'business', calender: 'calendar', comming: 'coming', dissapear: 'disappear', enviroment: 'environment', finaly: 'finally', goverment: 'government', happend: 'happened', importent: 'important', intresting: 'interesting', libary: 'library', liberary: 'library', neccessary: 'necessary', necesary: 'necessary', occured: 'occurred', peice: 'piece', realy: 'really', seperate: 'separate', sucess: 'success', succesful: 'successful', thier: 'their', truely: 'truly', wierd: 'weird', writting: 'writing', adress: 'address', alot: 'a lot', everytime: 'every time', teh: 'the', studing: 'studying', famouse: 'famous', resturant: 'restaurant', restaurent: 'restaurant', vegetabel: 'vegetable', vegetables: 'vegetables', delicous: 'delicious', delicius: 'delicious', favorit: 'favorite', favourit: 'favourite', hospitel: 'hospital', musium: 'museum', mesage: 'message', meesage: 'message', schedual: 'schedule', schedul: 'schedule', meating: 'meeting', exibition: 'exhibition', exhibtion: 'exhibition', paintting: 'painting', pictur: 'picture', grammer: 'grammar', untidy: 'untidy', excercise: 'exercise', exercize: 'exercise', diffrent: 'different', differant: 'different', againts: 'against', arguement: 'argument', embarass: 'embarrass', foriegn: 'foreign', geting: 'getting', greatful: 'grateful', hight: 'height', knowlege: 'knowledge', lenght: 'length', mispell: 'misspell', noticable: 'noticeable', ocasion: 'occasion', posible: 'possible', prefered: 'preferred', probaly: 'probably', publically: 'publicly', recomend: 'recommend', remeber: 'remember', rember: 'remember', sentance: 'sentence', suprise: 'surprise', thru: 'through', tounge: 'tongue', wensday: 'Wednesday', wendsday: 'Wednesday', febuary: 'February', yesturday: 'yesterday', yestarday: 'yesterday', whith: 'with', wiht: 'with', becomeing: 'becoming', arround: 'around', hapy: 'happy', helpfull: 'helpful', carefull: 'careful', usefull: 'useful', wonderfull: 'wonderful', sience: 'science', scool: 'school', shcool: 'school', techer: 'teacher', teatcher: 'teacher', ticet: 'ticket', tiket: 'ticket', moutain: 'mountain', mountian: 'mountain', villege: 'village', vilage: 'village', histroy: 'history', minral: 'mineral', minerial: 'mineral', jewlery: 'jewelry', ofice: 'office', offise: 'office', colleage: 'colleague', collegue: 'colleague', emial: 'email', projekt: 'project', waterfal: 'waterfall', gardern: 'garden', nagotiate: 'negotiate', negociate: 'negotiate', bargin: 'bargain', prise: 'price' };
  const COLLOCATIONS = [
    [/\bmake (my |your |his |her |our |their |the )?homework\b/i, (m) => m.replace(/make/i, 'do'), 'do homework', 'Dùng "do homework", không dùng "make homework".'],
    [/\bdo (a|an|many|some|lots of|a lot of) mistakes?\b/i, (m) => m.replace(/^do/i, 'make'), 'make a mistake', 'Dùng "make a mistake", không dùng "do a mistake".'],
    [/\bstrong rain\b/i, () => 'heavy rain', 'heavy rain', 'Mưa to là "heavy rain".'],
    [/\bmake (a |some )?photos?\b/i, (m) => m.replace(/make/i, 'take'), 'take a photo', 'Chụp ảnh là "take a photo".'],
    [/\bsay me\b/i, () => 'tell me', 'tell me', 'Dùng "tell me" (tell + người), "say" không đi trực tiếp với người.'],
    [/\bexplain me\b/i, () => 'explain to me', 'explain to me', 'Dùng "explain to me" hoặc "explain it to me".'],
    [/\bdiscuss about\b/i, () => 'discuss', 'discuss', '"Discuss" không cần "about".'],
    [/\bmarried with\b/i, () => 'married to', 'married to', 'Dùng "married to".'],
    [/\blisten (music|the music|to music)\b/i, (m) => /to music/i.test(m) ? m : m.replace(/listen/i, 'listen to'), 'listen to music', 'Dùng "listen to" + danh từ.'],
    [/\b(open|turn) (the )?light\b/i, (m) => /^turn/i.test(m) ? m : m.replace(/open/i, 'turn on'), 'turn on the light', 'Bật đèn là "turn on the light".'],
    [/\bclose (the )?light\b/i, (m) => m.replace(/close/i, 'turn off'), 'turn off the light', 'Tắt đèn là "turn off the light".'],
    [/\bgo to home\b/i, () => 'go home', 'go home', '"Home" không cần "to": "go home".'],
    [/\breturn back\b/i, () => 'return', 'return', '"Return" đã có nghĩa là quay lại.'],
    [/\bdo a party\b/i, () => 'have a party', 'have a party', 'Dùng "have a party".'],
    [/\bmake sport(s)?\b/i, () => 'play sports', 'play sports', 'Dùng "play sports".'],
    [/\bborrow me\b/i, () => 'lend me', 'lend me', 'Cho tôi mượn là "lend me".'],
    [/\bhigh price(s)? (is|are) expensive\b/i, (m) => m, 'high price', 'Giá đã "high" thì không cần "expensive".'],
  ];
  const AN_EXCEPT = new Set('university unit uniform union unique use used user useful usual usually euro european one once ufo unicorn utensil'.split(' '));
  const A_EXCEPT = new Set('hour hours honest honestly honor honour heir mba fbi mp3 x-ray sos'.split(' '));
  return { verbs, form, PRONOUN_SUBJECTS, OBJ_TO_SUBJ, NEGATORS, PAST_TIME, FUTURE_TIME, MODAL_CLASSES, HEDGES, CERTAIN, POSITIVE, NEGATIVE, NUMBER_WORDS, QUANT_WORDS, PLACE_NOUNS, PLACE_NOUN_RE, ITEM_NOUN_RE, UNCOUNTABLE, HOMOPHONES, homophoneOf, MISSPELL, COLLOCATIONS, AN_EXCEPT, A_EXCEPT };
});
