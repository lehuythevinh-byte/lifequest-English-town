/* LifeQuest V114 · Scenario Generator: new practice situations built from the REAL map data (live area buildings and
 * NPCs) and the map's learning objectives. Every generated scenario is validated (NPC and place exist, objectives can be
 * completed by the model line, safety, level) before it can be added to the game. */
(function () {
  'use strict';
  const L = window.LQE, I = L.Intent;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const TPL = {
    directions: (p) => ({ title: `Finding the ${p.place}`, goal: `Ask ${p.npcName} how to get to the ${p.place} and thank them.`, goalVi: `Hỏi ${p.npcName} đường đến ${p.place} và cảm ơn.`, grammar: ['imperative_directions'], model: `Excuse me, how do I get to the ${p.place}? Thank you very much!`, objectives: [{ id: 'o1', desc: `Ask the way to the ${p.place}`, descVi: `Hỏi đường đến ${p.place}`, intents: [['where is', 'how do i get to', 'how can i get to', 'the way to', 'which way'], [p.place.toLowerCase()]] }, { id: 'o2', desc: 'Thank the person', descVi: 'Cảm ơn', intents: [['thank', 'thanks', 'cheers', 'appreciate']] }] }),
    shopping: (p) => ({ title: `Buying ${p.item}`, goal: `Ask the price of ${p.item} and decide to buy it politely.`, goalVi: `Hỏi giá ${p.item} và quyết định mua một cách lịch sự.`, grammar: ['countable_uncountable', 'polite_modal'], model: `Excuse me, how much is the ${p.item}? I would like to buy it, please.`, objectives: [{ id: 'o1', desc: `Ask the price of ${p.item}`, descVi: `Hỏi giá ${p.item}`, intents: [['how much', 'what is the price', 'what does it cost', 'the price of'], [p.item.toLowerCase()]] }, { id: 'o2', desc: 'Say you want to buy it', descVi: 'Nói muốn mua', intents: [['i would like', "i'd like", 'i will take', "i'll take", 'can i buy', 'i want to buy', 'i want it']] }] }),
    introduce_self: (p) => ({ title: `Meeting ${p.npcName}`, goal: `Introduce yourself to ${p.npcName} and say one thing you like.`, goalVi: `Giới thiệu bản thân với ${p.npcName} và nói một điều bạn thích.`, grammar: ['present_simple'], model: `Hello, my name is Linh. I like reading books in my free time.`, objectives: [{ id: 'o1', desc: 'Say your name', descVi: 'Nói tên mình', intents: [['my name is', "i'm", 'i am', 'call me']] }, { id: 'o2', desc: 'Say something you like', descVi: 'Nói điều mình thích', intents: [['i like', 'i love', 'i enjoy', 'my favorite', 'my favourite']] }] }),
    appointment: (p) => ({ title: `Meeting at the ${p.place}`, goal: `Arrange a time to meet ${p.npcName} at the ${p.place}.`, goalVi: `Hẹn giờ gặp ${p.npcName} ở ${p.place}.`, grammar: ['polite_modal', 'future_will_going'], model: `Could we meet at the ${p.place} tomorrow afternoon? I will be there at three.`, objectives: [{ id: 'o1', desc: 'Suggest a meeting', descVi: 'Đề nghị gặp', intents: [['can we meet', 'could we meet', 'are you free', 'shall we meet', "let's meet", 'how about']] }, { id: 'o2', desc: 'Give a day or time', descVi: 'Nói ngày/giờ', intents: [['tomorrow', 'today', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'morning', 'afternoon', 'evening', "o'clock", 'at three', 'at two', 'at four']] }] }),
    describe_place: (p) => ({ title: `Describing the ${p.place}`, goal: `Describe the ${p.place} to ${p.npcName} in two sentences.`, goalVi: `Miêu tả ${p.place} cho ${p.npcName} bằng hai câu.`, grammar: ['there_is_are', 'comparative'], model: `There is a big window at the ${p.place}. It is quieter than the street.`, objectives: [{ id: 'o1', desc: `Describe the ${p.place}`, descVi: `Miêu tả ${p.place}`, intents: [['there is', 'there are', 'it has', 'it looks', 'it is'], [p.place.toLowerCase(), 'it']], grammarCheck: 'there_is_are' }] }),
  };
  function realData(mapKey) {
    const areas = L.game.areas().filter((a) => L.mapKeyOf(a) === mapKey);
    const places = [...new Set(areas.flatMap((a) => L.Context.areaPlaces(a)))].filter((p) => /^[A-Z]/.test(p) && p.length < 40);
    const ids = new Set(areas.flatMap((a) => a.npcs || [])); const npcs = L.game.npcDefs().filter((d) => ids.has(d.id));
    const items = (L.data('curriculum')?.maps?.[mapKey]?.vocabulary || []).filter((w) => /^[a-z]+( [a-z]+)?$/.test(w) && !/\b(how|what|where|could|would|please|turn|go)\b/.test(w));
    return { places, npcs, items };
  }
  function generate(mapKey, category, level) {
    const data = realData(mapKey); const checks = [];
    const npc = pick(data.npcs.length ? data.npcs : [null]); const place = pick(data.places.length ? data.places : ['']); const item = pick(data.items.length ? data.items : ['']);
    const npcName = npc ? L.Context.firstName(npc) : '';
    const tpl = TPL[category]; if (!tpl) return { ok: false, checks: [{ name: 'Mẫu tình huống', ok: false, detail: 'Chưa có mẫu cho chủ đề này' }] };
    const t = tpl({ npcName, place, item });
    const s = { id: `GEN-${mapKey}-${L.code(4)}`, map: mapKey, category, title: t.title, titleVi: '', level, npcHint: npc?.id || null, npcRole: npc ? npc.name : 'a resident', goal: t.goal, goalVi: t.goalVi, grammarFocus: t.grammar, vocab: [place, item].filter(Boolean), npcOpening: 'Hello! How can I help you today?', objectives: t.objectives, support: { L1_model: t.model, L2_keywords: t.objectives.flatMap((o) => o.intents.map((g) => g[0])), L3_structure: t.model.replace(/\b(Linh|three|tomorrow afternoon)\b/g, '___'), L4_free: 'Use your own words.', L5_challenge: 'Add one extra detail and ask one follow-up question.' }, rubric: [{ criterion: 'Task completion', criterionVi: 'Hoàn thành nhiệm vụ', bands: ['Not yet', 'Partly', 'Fully'] }, { criterion: 'Language accuracy', criterionVi: 'Độ chính xác ngôn ngữ', bands: ['Many errors', 'Some errors', 'Accurate'] }, { criterion: 'Politeness and register', criterionVi: 'Lịch sự và sắc thái', bands: ['Too direct', 'Mostly polite', 'Polite'] }], offline: Object.fromEntries([...t.objectives.map((o) => [o.id, 'Great, I understand.']), ['retry', 'Sorry, could you say that again?'], ['hint', `You can say: "${t.model.split('. ')[0]}."`], ['done', 'Well done!']]), generated: true, createdAt: Date.now() };
    checks.push({ name: 'NPC có thật trên bản đồ', ok: !!npc, detail: npc ? npc.name : 'Không tìm thấy NPC trong khu vực đã tải' });
    if (/directions|appointment|describe_place/.test(category)) checks.push({ name: 'Địa điểm có thật trên bản đồ', ok: !!place, detail: place || 'Không có toà nhà nào được tải' });
    if (category === 'shopping') checks.push({ name: 'Vật phẩm thuộc từ vựng của bản đồ', ok: !!item, detail: item || '—' });
    const completable = s.objectives.every((o) => I.evaluateObjective(s.support.L1_model, o).met);
    checks.push({ name: 'Có thể hoàn thành bằng câu mẫu', ok: completable, detail: completable ? 'Câu mẫu đạt mọi mục tiêu' : 'Câu mẫu chưa đạt mục tiêu' });
    const alt = s.objectives.every((o) => I.evaluateObjective(s.support.L1_model.toLowerCase().replace(/excuse me, /, ''), o).met);
    checks.push({ name: 'Chấp nhận cách nói khác', ok: alt, detail: 'Thử biến thể của câu mẫu' });
    const safe = L.Safety.screenOutput(JSON.stringify(s)).level === 'allow'; checks.push({ name: 'An toàn nội dung', ok: safe, detail: safe ? '' : 'Nội dung bị bộ lọc chặn' });
    const lim = L.Validator.LEVEL_LIMITS[level] || L.Validator.LEVEL_LIMITS.B1; const aw = L.Validator.avgSentenceWords(s.support.L1_model);
    checks.push({ name: 'Phù hợp trình độ', ok: aw <= lim.words * 1.3, detail: `${aw.toFixed(1)} từ/câu (mức ${level})` });
    return { ok: checks.every((c) => c.ok), scenario: s, checks };
  }
  L.ScenarioGen = { generate };
  L.page({ id: 'scengen', group: 'teacher', icon: '🛠', title: 'Sinh tình huống mới', render(root) {
    const h = L.h; const maps = L.data('curriculum')?.maps || {};
    const m = h('select', null, Object.entries(maps).map(([k, v]) => h('option', { value: k, selected: k === L.currentMap().key }, v.name)));
    const c = h('select', null, Object.keys(TPL).map((k) => h('option', { value: k }, L.Scenarios.CAT_VI[k] || k)));
    const lv = h('select', null, ['A1', 'A2', 'B1', 'B2'].map((x) => h('option', { value: x }, x)));
    const out = h('div');
    root.append(h('p', { class: 'lqe-lead' }, 'Sinh tình huống từ dữ liệu thật đang tải trong game (toà nhà, NPC) và mục tiêu học tập của bản đồ. Chỉ tình huống vượt qua mọi kiểm tra mới được thêm vào game. Lưu ý: chỉ các bản đồ đã được tải trong phiên chơi mới có dữ liệu toà nhà.'), h('div', { class: 'lqe-filters' }, m, c, lv, h('button', { type: 'button', class: 'primary', onclick: run }, 'Sinh tình huống')), out);
    function run() {
      const r = generate(m.value, c.value, lv.value);
      out.replaceChildren(h('div', { class: 'lqe-card' }, r.scenario ? [h('b', null, r.scenario.title), h('div', null, r.scenario.goalVi), h('div', { class: 'lqe-muted' }, 'Câu mẫu: ', r.scenario.support.L1_model)] : null,
        h('ul', null, r.checks.map((x) => h('li', null, `${x.ok ? '✓' : '✗'} ${x.name}${x.detail ? ' — ' + x.detail : ''}`))),
        r.ok ? h('button', { type: 'button', onclick: (ev) => { L.Scenarios.addGenerated(r.scenario); ev.target.disabled = true; ev.target.textContent = '✓ Đã thêm vào Tình huống thực tế'; } }, 'Thêm vào game') : h('div', { class: 'lqe-note' }, 'Không đạt kiểm tra nên không thể thêm. Hãy thử lại hoặc chọn bản đồ khác.')));
    }
  } });
})();
