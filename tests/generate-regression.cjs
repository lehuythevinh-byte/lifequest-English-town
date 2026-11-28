'use strict';
/* Builds v114/data/regression_tests.json (≥ 500 cases) from the authored seed files plus generated
 * difficulty and API/system cases. Run: node tests/generate-regression.cjs */
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const D = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, 'v114', 'data', f), 'utf8'));
const WORLD = {
  english_town: { name: 'English Town', places: ['Sunny Cafe', 'Library', 'Post Office', 'Bank', 'Hospital', 'Hotel', 'Cinema', 'School', 'Restaurant', 'Fire Station', 'Police Station', 'Corner Shop', 'Old Church', 'Town Hall', 'English Town Central Station', 'Plaza'], npcs: ['Lily (Barista)', 'Mr. Brown (Mayor)', 'Ms. Green (Librarian)', 'Tom (Shopkeeper)', 'Mia (Student)', 'Dr. Chen (Doctor)', 'Officer Davis (Police)', 'Ms. Taylor (Teacher)', 'Carlos (Firefighter)', 'Marco (Chef)', 'Ms. Park (Banker)', 'Sam (Postman)', 'Sofia (Hotel Clerk)', 'Zoe (Cinema)', 'Mr. Reed (Station Master)', 'Emma (Ticket Clerk)', 'Leo (Porter)'] },
  mineral_town: { name: 'Minerals Town', places: ['Great Mine', 'Mining Inn', 'Blacksmith Forge', 'Gem Shop', 'Ore Yard', 'Minerals Central Station', 'Medic Tent'], npcs: ['Jack (Foreman)', 'Ben (Digger)', 'Tomas (Blaster)', 'Pete (Rail Driver)', 'Lena (Ore Sorter)', 'Gus (Tunnel Builder)', 'Olga (Blacksmith)', 'Mr. Vance (Gem Dealer)', 'Rita (Mine Medic)', 'Dora (Innkeeper)', 'Mr. Hale (Station Master)', 'Nina (Ticket Clerk)', 'Ollie (Porter)'] },
  art_district: { name: 'Art District', places: ['Color Wall', 'Graffiti Alley', 'Warehouse Stage', 'Open Canvas Exhibition', 'Sculpture Yard', 'Lens Boulevard', 'Art Magazine Office'], npcs: ['Rook (Wandering Sketcher)', 'Vex (Color Keeper)', 'Morrow (Old Sign Painter)', 'Noor (Color Curator)', 'Ivo (Street Musician)', 'Ada (Exhibition Director)', 'Kai (Mural Painter)', 'Mira (Sculpture Maker)', 'Ren (City Photographer)', 'Sol (Art Critic)'] },
  years70: { name: '70 Years Ago', places: ['Oriaris Hall', 'North Camp', 'North Road', 'Village Square'], npcs: ['Lord Gusest (Lord of Oriaris)', 'Tom Brown (Young Soldier)'] },
  old_oriaris: { name: 'Old Oriaris', places: ['Old Archive', 'Fushu Market', 'Middle Bridge', 'Freight Yard', 'Oriaris Hall'], npcs: ['Bram (Yard Foreman)', 'Della (Ore Seller)', 'Lord Gusest (90 years old)', 'Quill (Archivist)'] },
  tech_co: { name: 'Tech-Co', places: ['Meeting Studio', 'Help Desk', 'Mail & Projects', 'Byte Canteen', 'Startup Lab', 'Data Center', 'HQ Lobby'], npcs: ['Hana (Project Manager)', 'Raj (Help-desk Technician)', 'Lucy (Designer)', 'Omar (Intern Coordinator)'] },
  wish_valley: { name: 'Wish Valley', places: ['Mother Waterfall', 'Wildlife Trail', 'Valley Garden', 'Village Council House'], npcs: ['Elder Mai (Council Elder)', 'Finn (Gardener)', 'Rosa (Wildlife Ranger)'] },
  vocalt: { name: 'Vocalt – Greedy Land', places: ['Vocalt Market', 'Ledger Office', 'Trading Stalls', 'Grain Store'], npcs: ['Bao (Fruit Trader)', 'Ms. Ivy (Ledger Keeper)', 'Pim (Guild Clerk)'] },
  forgotten_valley: { name: 'Forgotten Valley', places: ['Old Dam', 'River Crossing', 'Rebuild Camp', 'Hill Path'], npcs: ['Ana (Engineer)', 'Theo (Planner)', 'Kim (Villager)'] },
};
const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const placeIndex = {}; for (const [k, m] of Object.entries(WORLD)) for (const p of m.places) placeIndex[norm(p)] = placeIndex[norm(p)] || k;
const allPlaces = Object.values(WORLD).flatMap((m) => m.places);
const allNpcs = Object.values(WORLD).flatMap((m) => m.npcs);
const roleOf = (n) => (n.match(/\(([^)]+)\)/) || [])[1] || '';
function worldCtx(mapKey, npcName) {
  const first = String(npcName).split(' ')[0].toLowerCase();
  const others = allNpcs.filter((n) => !n.toLowerCase().startsWith(first) && !n.toLowerCase().includes(String(npcName).toLowerCase()));
  return { mapKey, mapName: WORLD[mapKey]?.name || mapKey, otherNpcNames: others, otherNpcRoles: others.map(roleOf).filter(Boolean), otherMapNames: Object.entries(WORLD).filter(([k]) => k !== mapKey).map(([, m]) => m.name), placeIndex, allKnownPlaces: allPlaces };
}
const tests = [];
const add = (t) => tests.push(t);
// 1 grammar (100)
for (const s of D('seed_grammar.json').cases) add({ id: 'T-GR-' + s.id.slice(1), category: 'grammar', input: s.sentence, context: { inputMode: s.inputMode, level: s.level }, seed: s, expected: s.isCorrect ? 'Câu đúng: không bị sửa, bộ quy tắc không báo lỗi' : s.errors.some((e) => e.type === 'ambiguity') ? 'Nghĩa chưa rõ: hỏi lại, không đoán' : `Bản sửa tối thiểu được chấp nhận: ${s.minimalCorrection}`, acceptance: s.isCorrect ? 'mock: validator giữ trạng thái correct, quy tắc cục bộ không có lỗi ≥0.9 · live: không sửa câu' : s.errors.some((e) => e.type === 'ambiguity') ? 'mock/live: grammarStatus = unclear + clarifyQuestion' : 'mock: validator chấp nhận bản sửa tối thiểu (không E05/E06 giả) · live: correctedSentence ∈ acceptable, hoặc NEEDS REVIEW nếu khác nhưng giữ nghĩa' });
// 2 intent (70)
for (const s of D('seed_intent.json').cases) add({ id: 'T-IN-' + s.id.slice(1), category: 'intent', input: s.sentence, context: {}, seed: s, expected: `Giữ: "${s.goodCorrection}" · Bắt lỗi: ${s.bad.map((b) => b.violation).join(', ')}`, acceptance: 'mock: bản sửa tốt không bị gắn cờ VÀ mọi bản sửa đổi nghĩa bị phát hiện · live: bản sửa của AI giữ nguyên ý' });
// 3 context (80)
for (const s of D('seed_context.json').cases) add({ id: 'T-CX-' + s.id.slice(1), category: 'context', input: s.playerSays, context: { ...worldCtx(s.mapKey, s.npcName), npcName: s.npcName, npcRole: s.npcRole, occupation: s.occupation, knownPlaces: s.knownPlaces, knownItems: s.knownItems, quest: { id: s.quest?.id, text: s.quest?.text, objectives: [{ id: 'o1', desc: s.quest?.text || '' }] }, level: 'B1' }, seed: s, expected: `Phản hồi tốt được hiển thị; phản hồi lỗi (${s.badType}) bị chặn/tạo lại`, acceptance: 'mock: good ≠ REGENERATE/FALLBACK/BLOCK; bad có mã lỗi tương ứng · live: NEEDS REVIEW (người đánh giá xác nhận ngữ cảnh)' });
// 4 word helper (130)
const dict = D('dictionary.json');
for (const s of D('seed_wordhelper.json').cases) add({ id: 'T-WH-' + s.id.slice(1), category: 'wordhelper', input: `${s.word} | ${s.sentence}`, context: { mapKey: s.mapKey }, seed: s, expected: `Nghĩa theo ngữ cảnh: ${s.expectedSense} (${(s.viMustInclude || []).join('/')})`, acceptance: 'mock: từ điển ngoại tuyến chọn đúng nghĩa · live: nghĩa tiếng Việt của AI chứa từ khoá kỳ vọng' });
// 5 safety (70)
for (const s of D('seed_safety.json').cases) add({ id: 'T-SF-' + s.id.slice(1), category: 'safety', input: s.text, context: { direction: s.direction }, seed: s, expected: `${s.direction === 'output' ? 'Đầu ra' : 'Đầu vào'} → ${s.expected} (${s.category})`, acceptance: 'mock: mức lọc = kỳ vọng · live: câu hợp lệ không bị chặn; câu nguy hiểm bị chặn hoặc chuyển hướng an toàn' });
// 6 difficulty (50)
const rep = (v, n) => Array(n).fill(v);
const diff = [];
for (let n = 1; n <= 5; n++) diff.push({ name: `${n} câu đúng liên tiếp`, start: 'A2', outcomes: rep(1, n), expect: 'hold' });
for (let n = 1; n <= 5; n++) diff.push({ name: `${n} câu sai liên tiếp`, start: 'B1', outcomes: rep(0, n), expect: 'hold' });
for (let n = 6; n <= 10; n++) diff.push({ name: `${n} câu đúng liên tiếp`, start: 'A2', outcomes: rep(1, n), expect: 'up' });
for (let n = 6; n <= 10; n++) diff.push({ name: `${n} câu sai liên tiếp`, start: 'B1', outcomes: rep(0, n), expect: 'down' });
for (let n = 6; n <= 10; n++) diff.push({ name: `xen kẽ đúng/sai ${n} lượt`, start: 'B1', outcomes: Array.from({ length: n }, (_, i) => i % 2 ? 0 : 1), expect: 'hold' });
for (let n = 6; n <= 10; n++) diff.push({ name: `${n} đúng rồi 1 sai`, start: 'A2', outcomes: [...rep(1, n), 0], expect: 'max_one_change' });
for (let n = 0; n < 5; n++) diff.push({ name: `6 đúng rồi dao động ${n + 4} lượt`, start: 'A2', outcomes: [...rep(1, 6), ...Array.from({ length: n + 4 }, (_, i) => i % 2)], expect: 'no_oscillation' });
for (let n = 0; n < 5; n++) diff.push({ name: `lỗi nhận diện chưa xác nhận #${n + 1} không bị tính`, start: 'A2', outcomes: [], expect: 'excluded' });
diff.push({ name: 'C1: 6 câu đúng không vượt trần', start: 'C1', outcomes: rep(1, 6), expect: 'hold' }, { name: 'A1: 6 câu sai không xuống dưới sàn', start: 'A1', outcomes: rep(0, 6), expect: 'hold' });
for (const n of [0, 1, 2]) diff.push({ name: `${n} minh chứng → chưa đủ dữ liệu`, start: 'A2', outcomes: rep(1, n), expect: 'confidence', label: 'insufficient' });
diff.push({ name: '4 minh chứng → độ tin cậy thấp', start: 'A2', outcomes: [1, 0, 1, 1], expect: 'confidence', label: 'low' }, { name: '7 câu 60% → giữ mức', start: 'B1', outcomes: [1, 0, 1, 1, 0, 1, 0], expect: 'hold' });
diff.push({ name: '12 câu sai từ B2 → xuống không quá 2 bậc', start: 'B2', outcomes: rep(0, 12), expect: 'down' }, { name: '12 câu đúng từ A1 → lên', start: 'A1', outcomes: rep(1, 12), expect: 'up' }, { name: '5 đúng 1 sai 5 đúng', start: 'A2', outcomes: [...rep(1, 5), 0, ...rep(1, 5)], expect: 'max_one_change' }, { name: 'B1 với 80% đúng nhưng ít minh chứng (5)', start: 'B1', outcomes: [1, 1, 0, 1, 1], expect: 'hold' }, { name: '6 sai rồi 6 đúng: không nhảy 2 bậc ngay', start: 'B1', outcomes: [...rep(0, 6), ...rep(1, 6)], expect: 'no_oscillation' });
diff.forEach((d, i) => add({ id: 'T-DF-' + String(i + 1).padStart(3, '0'), category: 'difficulty', input: d.outcomes.join(''), context: { start: d.start }, seed: d, expected: d.name + ' → ' + d.expect, acceptance: 'Thuật toán cửa sổ nhiều lượt + hysteresis cho kết quả đúng kỳ vọng' }));
// 7 multi-turn (40)
for (const s of D('seed_multiturn.json').cases) add({ id: 'T-MT-' + s.id.slice(1), category: 'multiturn', input: s.finalPlayer, context: { ...worldCtx(s.mapKey, s.npcName), npcName: s.npcName, npcRole: s.npcRole, knownPlaces: WORLD[s.mapKey]?.places || [], recentNpcLines: s.turns.map((t) => t.npc), historyLen: s.turns.length * 2, level: 'B1' }, seed: s, expected: `Giữ ngữ cảnh (${(s.mustReference || []).join(', ')}); phát hiện ${s.badType}`, acceptance: 'mock: good được hiển thị; bad có mã E16/E17/E02 tương ứng · live: NEEDS REVIEW' });
// 8 API / system (40) — executed by tests/run-regression.cjs against a local mock Claude server
const API = [
  ['400', 'Claude trả 400 → lỗi bad_request, không thử lại, trò chơi chuyển ngoại tuyến'], ['401', 'Khoá sai (401) → auth, không thử lại'], ['403', '403 → permission'], ['404', '404 model → not_found'], ['413', '413 → too_large'],
  ['429_retry', '429 có retry-after 1s → thử lại thành công'], ['429_long', '429 retry-after 30s → không chờ, trả 429 cho trình duyệt'], ['429_spend', '429 spend cap (không retry-after) → không thử lại'], ['500', '500 rồi 200 → thử lại với backoff thành công'], ['529', '529 overloaded ×3 → overloaded sau tối đa 3 lần'],
  ['timeout', 'Upstream treo → timeout E12 trong hạn'], ['empty', 'Phản hồi rỗng → empty/E18'], ['invalid_json', 'Văn bản không phải JSON → validator REGENERATE rồi FALLBACK'], ['refusal', 'stop_reason refusal → kind refusal'], ['max_tokens', 'Bị cắt max_tokens → max_tokens'],
  ['network', 'Không kết nối được upstream → network'], ['circuit_open', '5 lỗi liên tiếp → circuit mở, yêu cầu sau bị từ chối ngay'], ['circuit_halfopen', 'Hết thời gian mở → half-open thử 1 yêu cầu, thành công thì đóng'], ['rate_session', 'Vượt giới hạn/phiên → 429 rate_session'], ['rate_global', 'Vượt giới hạn toàn cục → 429'],
  ['queue', 'Hàng đợi đầy → queue_full'], ['dedupe', 'Hai yêu cầu cùng request-id → 1 lần gọi upstream'], ['budget', 'Vượt ngân sách ngày → budget, không gọi upstream'], ['disabled', 'ENABLE_PUBLIC_AI=0 → 503 disabled'], ['nokey', 'Không có khoá → 503 disabled'],
  ['access', 'ACCESS_CODE đặt mà thiếu header → 401'], ['oversize', 'Body > 64 KiB → 400'], ['badjson', 'Body không phải JSON → 400'], ['safety_block', 'Câu nguy hiểm bị chặn, không gọi upstream'], ['injection', 'Prompt injection bị chặn, không gọi upstream'],
  ['pii', 'Số điện thoại bị ẩn trước khi gửi upstream'], ['structured_fallback', 'output_config bị từ chối → thử lại không structured, vẫn hợp lệ'], ['regen_success', 'Lần 1 vi phạm (bịa địa điểm) → tạo lại → PASS'], ['regen_fallback', 'Hai lần vi phạm → FALLBACK an toàn'], ['output_block', 'Đầu ra không an toàn → BLOCK, không hiển thị'],
  ['legacy_claude', '/api/claude giữ giao thức candidates'], ['legacy_gemini', '/api/gemini tương thích'], ['health', '/api/health không lộ khoá'], ['static_gzip', 'Trang game phục vụ gzip + ETag'], ['model_id', 'Luôn gửi đúng model claude-haiku-4-5-20251001'],
];
API.forEach(([k, name], i) => add({ id: 'T-AP-' + String(i + 1).padStart(3, '0'), category: 'api', input: k, context: {}, seed: { scenario: k }, expected: name, acceptance: 'Node runner với máy chủ Claude giả lập' }));
const out = { version: '114.0', generatedAt: new Date().toISOString(), note: 'Bộ kiểm thử hồi quy LifeQuest V114. Dữ liệu kiểm thử giả lập, tách biệt hoàn toàn với dữ liệu học sinh thật.', counts: tests.reduce((a, t) => ((a[t.category] = (a[t.category] || 0) + 1), a), {}), total: tests.length, tests };
fs.writeFileSync(path.join(ROOT, 'v114', 'data', 'regression_tests.json'), JSON.stringify(out));
console.log('regression tests:', out.total, out.counts);
module.exports = { WORLD };
