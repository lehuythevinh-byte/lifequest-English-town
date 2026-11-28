# =============================================================================
# SCRIPT BUILD GAME LIFEQUEST V113
#
# Toàn bộ game là MỘT file HTML khổng lồ (~161 MB, gồm code + hình ảnh + âm
# thanh nhúng sẵn). GitHub không cho đẩy file lớn như vậy, nên file gốc được
# cắt thành 10 phần nhị phân trong v113/parts/ (mỗi phần 16 MB).
#
# Script này:
#   1. Kiểm tra 10 phần còn nguyên vẹn (so mã SHA-256 với bản gốc).
#   2. Vá frontend: 10 đoạn liên quan AI (chuyển game từ Google Gemini sang
#      Claude Haiku 4.5 qua server relay), sửa lỗi phím Q/J, dọn giao diện
#      (ẩn nút "V…", bỏ công trình/nhãn vẽ chồng lên bản đồ, bỏ North Trail
#      khỏi menu bản đồ, phim giới thiệu không chồng lên màn đăng nhập) và bài
#      kiểm tra trình độ có xem lại bài làm + làm lại. Mỗi bản vá có comment.
#   3. Ghép lại thành index.html (và bản nén index.html.gz) để server.py phục vụ.
#
# Chạy: python v113/build.py   (Render chạy lệnh này ở bước Build)
# =============================================================================
from pathlib import Path
import hashlib, shutil, gzip
ROOT=Path(__file__).resolve().parent.parent
# Mã SHA-256 của file HTML gốc — dùng để chắc chắn dữ liệu không bị hỏng/thiếu.
EXPECTED='d953bb388d353d8a9a6ea8f43b7ad9b9bb453e102a8768f5a42b4753ab75a569'
parts=sorted((ROOT/'v113/parts').glob('part-*.bin'))
if len(parts)!=10: raise RuntimeError('Missing original parts')
# Bản đồ Oriaris bị CHẶN HẲN (không vào được bằng bất kỳ cách nào).
# Old Oriaris — Royal Capital KHÔNG nằm trong danh sách, vẫn giữ.
REMOVED_MAPS="['oriaris-octagon','oriaris-palace','forgotten-valley']"
# Bản đồ chỉ ẨN KHỎI MENU chọn bản đồ (vẫn đi bộ vào được theo cốt truyện):
# North Trail 1–3, North Camp, Art District · Garden of the Three Marks (art-garden,
# vào từ cổng phía bắc Art District) — cộng với 2 bản đồ bị chặn ở trên.
# ET70 (english-town-past, English Town 70 năm trước) HIỆN trong menu, thay chỗ Garden.
HIDDEN_MAPS="['oriaris-octagon','oriaris-palace','art-garden','oriaris-trail-1','oriaris-trail-2','oriaris-trail-3','oriaris-camp','forgotten-valley']"

# Danh sách bản vá: (đoạn code gốc, đoạn code thay thế).
# Tất cả đều nằm trong phần đầu file (part-000), nơi chứa code JavaScript
# cấu hình AI của game.
patches=[
 # Remove Forgotten Valley from the playable registry and skip its expensive area construction.
 ("const lqValley = new ue(window.LQValleyContent.area);\n        lqValley.obstacles = window.LQValleyContent.obstacles();\n        LQPrecisePhysics.attachArea(lqValley);\n        Se.unshift(lqValley);",
  "const lqValley = Object.freeze({id:'forgotten-valley',disabled:true});"),
 # Đổi model AI mặc định từ Gemini sang Claude Haiku 4.5.
 ("MODEL: 'gemini-2.5-flash'", "MODEL: 'claude-haiku-4-5-20251001'"),
 # Frontend gửi yêu cầu AI tới route mới /api/claude của server.py.
 ("PROXY_URL: '/api/gemini'", "PROXY_URL: '/api/claude'"),
 # Bỏ việc đọc model người dùng tự lưu trong game (luôn dùng model mặc định).
 ("const current=(saved=read())=>String(saved?.geminiModel||'').trim()||defaultModel();", "const current=(saved=read())=>defaultModel();"),
 # Bỏ việc dùng API key nhập ở trình duyệt — key chỉ nằm an toàn ở server.
 ("const apiKey=(saved=read())=>String(saved?.geminiKey||window.LIFEQUEST_AI_CONFIG?.GEMINI_API_KEY||'').trim();", "const apiKey=(saved=read())=>'';"),
 # 4 bản vá dưới: sửa đoạn "dò" xem AI có sẵn sàng không (GET /api/claude).
 # Bản cũ chỉ dò 1 lần duy nhất; nếu lúc đó server chưa sẵn sàng thì AI bị
 # coi là tắt mãi. Bản mới cho phép dò lại sau mỗi 5 giây.
 ("let probe = null;", "let probe = null, probeUntil = 0;"),
 ("if (!probe)\n            probe = fetch(window.LIFEQUEST_AI_CONFIG?.PROXY_URL", "if (!probe || Date.now() > probeUntil) {\n            probeUntil = Date.now() + 5000;\n            probe = fetch(window.LIFEQUEST_AI_CONFIG?.PROXY_URL"),
 # Tăng thời gian chờ khi dò từ 2,5 s lên 8 s (server free trên Render khởi động chậm).
 ("signal: AbortSignal.timeout(2500),", "signal: AbortSignal.timeout(8000),"),
 # Đóng ngoặc } cho khối if mới mở ở trên.
 (".catch(() => false);\n          return probe;", ".catch(() => false);\n          }\n          return probe;"),
 # Tên AI hiển thị trong giao diện game.
 ("return `Gemini (${this.model})`;", "return 'Claude Haiku 4.5';"),
 # Word Helper (công cụ giải nghĩa từ): nếu AI chưa sẵn sàng thì thử kết nối
 # lại một lần trước khi báo lỗi, và thông báo lỗi rõ ràng hơn.
 ("if (!e.explain) throw Error(`The word helper requires an AI connection.`);", "if (!e.explain) e = await pr();\n          if (!e.explain) throw Error('Claude Haiku 4.5 is not connected. Check server AI settings and retry.');"),
 # SỬA LỖI PHÍM Q / J: bảng Quests (Q) và Journal (J) mở được nhưng KHÔNG đóng
 # được bằng bàn phím — code gốc bỏ qua mọi phím khi bảng đang mở, dù bảng ghi
 # "Q: close". Bảng không có nút ✕ và nhân vật cũng đứng yên -> người chơi bị kẹt.
 # Bản vá: khi bảng đang mở, nhấn lại Q/J hoặc Esc sẽ đóng bảng. Đồng thời bỏ
 # qua phím khi đang gõ chữ trong ô nhập liệu (tránh gõ "q" lại mở bảng Quests).
 ("window.addEventListener(`keydown`, (e) => {\n                  this.chat.isOpen ||\n                    this.settings.isOpen ||",
  "window.addEventListener(`keydown`, (e) => {\n"
  "                  const lqTag = e.target?.tagName?.toLowerCase();\n"
  "                  if ([`input`, `textarea`, `select`].includes(lqTag) || e.target?.isContentEditable) return;\n"
  "                  if (!this.chat.isOpen && !this.settings.isOpen && !this.briefing.isOpen && !this.helper.isOpen) {\n"
  "                    const lqKey = String(e.key || ``).toLowerCase();\n"
  "                    if (this.quests.isOpen && (lqKey === `q` || lqKey === `escape`)) { this.quests.toggle(); e.preventDefault(); return; }\n"
  "                    if (this.journal.isOpen && (lqKey === `j` || lqKey === `escape`)) { this.journal.toggle(); e.preventDefault(); return; }\n"
  "                  }\n"
  "                  this.chat.isOpen ||\n                    this.settings.isOpen ||"),
 # ẨN CÁC NÚT "V…" (V59, V61–V65) mà các module đồ hoạ tự chèn vào cuối mỗi mục
 # menu, và chip "✦ V60 · …" nổi trên HUD. Đây là nút thử nghiệm của nhà phát
 # triển, không cần cho học sinh. Chỉ ẩn bằng CSS nên không ảnh hưởng tính năng
 # khác (các bảng đó vẫn còn trong code nhưng không ai mở được từ giao diện).
 ("</head>",
  "<style id=\"lq-hide-dev-buttons\">#lq59-menu-entry,#lq61-menu-entry,#lq62-launch,#lq63-launch,#lq64-launch,#lq65-open,#lq60-chip"
  # Ẩn thêm theo yêu cầu: Passport / Herald / Replay talks (V77, nút có data-lq77-nav
  # và nút Replay trong khung chat), Field Atlas (V81) và tab Economy trong menu chính.
  ",[data-lq77-nav],#lq77-chat-replay,#lq81-open,#lq81-nav,[data-l11-page=\"economy\"]"
  "{display:none!important}</style>\n</head>"),
 # XOÁ CỎ MỌC TRONG NHÀ GA: module V91 rải búi cỏ lên mọi ô không phải đường, kể cả
 # sàn gạch của ga. Ga English Town và Minerals Town nằm ở phần dưới bản đồ, sân lát
 # gạch bắt đầu từ hàng 47 (đã đo trên trình duyệt) -> không rải cỏ từ hàng đó trở xuống.
 ("else if(hash(x,y,14)>.19)groundTile(g,x,y,k,edge!==15);}",
  "else if(hash(x,y,14)>.19&&!((a.id==='english-town'||a.id==='mining-town')&&y>=47))groundTile(g,x,y,k,edge!==15);}"),
 # Tắt phím tắt P (Passport), T (Herald), L (Replay talks) của module V77.
 ("if (baseOverlayOpen()) return;\n  const k = e.key.toLowerCase();\n  if (k === 'p')",
  "return;\n  const k = e.key.toLowerCase();\n  if (k === 'p')"),
 # PHIM GIỚI THIỆU "THE CITY THAT GREW" CHẠY CHỒNG LÊN MÀN HÌNH ĐĂNG NHẬP:
 # danh sách cửa sổ khiến phim phải đợi chưa có màn đăng nhập (lq-auth), màn
 # chào (lq-title), màn chọn thiết bị (lq-device), hộp thoại lq-cc và cảnh tàu
 # hoả mở đầu (lq-train). Thêm vào để phim chỉ chạy SAU khi các màn này đóng.
 ("for(const id of ['lq-art','lq-past','lq-intro','lq-shrine'])",
  "for(const id of ['lq-art','lq-past','lq-intro','lq-shrine','lq-auth','lq-title','lq-device','lq-cc','lq-train'])"),
 # XOÁ CÁC CÔNG TRÌNH TRANG TRÍ VẼ CHỒNG LÊN BẢN ĐỒ (Clocktower Square, Clock &
 # Flower Plaza, Market Shelter, gazebo, vườn, cổng, tháp canh…). Chúng chỉ là
 # hình vẽ không va chạm, đè lên nhà/đường có sẵn. GIỮ LẠI hố bom (crater) và
 # chiến hào (trench) vì có tường chắn thật ở chỗ khác — xoá hình sẽ thành tường vô hình.
 ("      const [kind, tx, ty, scale] = p.marks[i];\n",
  "      const [kind, tx, ty, scale] = p.marks[i];\n      if (kind !== 'crater' && kind !== 'trench') continue;\n"),
 # Bỏ luôn nhãn tên (CLOCKTOWER SQUARE, MARKET SHELTER…) hiện trên bản đồ.
 ("      if (i > 5 || !name) return;",
  "      return;"),
 # Bỏ các hiệu ứng động gắn đúng vị trí công trình đã xoá (kim đồng hồ, cờ, lửa
 # trại…), nếu không chúng sẽ lơ lửng giữa không trung. Hiệu ứng nền ở chỗ khác
 # (bướm, lá, đom đóm…) vẫn giữ.
 ("effects: p.effects, lowMotion",
  "effects: (p.effects || []).filter(([k, ex, ey]) => !p.marks.some((m) => m[1] === ex && m[2] === ey && m[0] !== 'crater' && m[0] !== 'trench')), lowMotion"),
 # XOÁ CÁC ĐỒ VẬT GẮN NHÃN "◆ …" CỦA MODULE V52 (Túi thư của Tom Brown, Giếng
 # làng, Bảng tình nguyện, Hộp thư thư viện…) — mỗi bản đồ 2 vật kèm nhãn đè
 # lên cảnh. Không tạo chúng nữa; phần còn lại của V52 (động vật, sự kiện) giữ nguyên.
 ("function addProp(sc,id,index){",
  "function addProp(sc,id,index){return;"),
 # BẢN ĐỒ ORIARIS:
 #  (1) ẩn khỏi menu chọn bản đồ / dịch chuyển nhanh: HIDDEN_MAPS (Octagon City,
 #      Palace Quarter, làng 70 năm trước, North Trail 1–3, North Camp);
 #  (2) CHẶN HẲN ở switchArea() — hàm mà mọi cổng, hội thoại, cốt truyện dùng để
 #      đổi bản đồ: chỉ REMOVED_MAPS (Octagon City, Palace Quarter);
 #  (3) save cũ đang đứng trong bản đồ bị chặn -> mở game sẽ về English Town.
 ("list: () => Se.map((a) =>",
  "list: () => Se.filter((a) => !" + HIDDEN_MAPS + ".includes(a.id)).map((a) =>"),
 # XOÁ SÂN KHẤU SỰ KIỆN "♫ Lễ hội địa phương / ♫ Cuộc gặp gỡ du khách / ♫ …" của
 # module V52 (sân khấu + nhãn + 2 khách "Khách 1/2") hiện chồng lên mọi bản đồ.
 ("if(!state.settings.ambient||!eventActive(sc))return;",
  "return;"),
 # XOÁ CÁC Ô ĐÁNH DẤU "ĐIỂM KÝ ỨC" CỦA MODULE V51 — ô vuông nhấp nhô mang ký tự
 # (L, P, 1, 3…) đặt rải trên mọi bản đồ. Đã xác nhận trên trình duyệt thật:
 # đối tượng ở quảng trường English Town là Container độ sâu 12.65 tạo từ hàm này.
 ("function markScene(sc){if(!sc?.add)return;",
  "function markScene(sc){return;"),
 ("const target=Se.find(a=>a.id===e);",
  "const target=Se.find(a=>a.id===e);if(" + REMOVED_MAPS + ".includes(e))return false;"),
 ("const startingArea = Se.some(a=>a.id===e.area) ? e.area : 'english-town';",
  "const startingArea = Se.some(a=>a.id===e.area) && !" + REMOVED_MAPS + ".includes(e.area) ? e.area : 'english-town';"),
 # BÀI KIỂM TRA TRÌNH ĐỘ ĐẸP HƠN: thêm CSS cho thẻ câu hỏi, đáp án đang chọn,
 # huy hiệu trình độ và danh sách xem lại bài làm (đúng xanh / sai đỏ).
 (".lq1122-level{font-size:46px;font-weight:800;color:#a8dbb9;margin:12px 0}</style>",
  ".lq1122-level{font-size:46px;font-weight:800;color:#a8dbb9;margin:12px 0}"
  ".lq1122-test h3{font-size:21px;line-height:1.45;background:#1b2a37;border:1px solid #3d5568;border-radius:12px;padding:16px 18px;margin:8px 0 4px}"
  ".lq1122-test progress{border-radius:8px;overflow:hidden}"
  ".lq1122-choices .lq1122-option{border-radius:10px!important;transition:background .15s,border-color .15s,transform .1s}"
  ".lq1122-choices .lq1122-option:hover{background:#2a4255!important;transform:translateY(-1px)}"
  ".lq1122-choices .lq1122-option[aria-pressed=true]{background:#2f6a52!important;border-color:#9fe0bd!important;box-shadow:0 0 0 2px #9fe0bd55}"
  ".lq1122-word-target{background:#17232e;border-radius:10px;gap:6px}"
  ".lq1122-level{display:inline-flex;align-items:center;justify-content:center;width:112px;height:112px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#3f8a69,#1d4a3b);border:3px solid #a8dbb9;color:#eafff2;box-shadow:0 6px 24px #0007}"
  ".lq1122-review{margin-top:18px;border-top:1px solid #3d5568;padding-top:12px}"
  ".lq1122-review h3{background:none;border:0;padding:0;font-size:18px}"
  ".lq1122-item{border-radius:10px;padding:10px 12px;margin:8px 0;border-left:4px solid;line-height:1.5}"
  ".lq1122-item.ok{background:#1c3329;border-color:#7fd3a4}"
  ".lq1122-item.bad{background:#3a2226;border-color:#e58a8a}"
  ".lq1122-item .q{font-weight:700}"
  ".lq1122-item .given{color:#f2b3b3}"
  ".lq1122-item .correct{color:#a8e6c2}"
  "</style>"),
]

# Bản vá cho các phần SAU part-000 — {chỉ số phần: [(gốc, thay thế), ...]}.
# Đoạn gốc phải nằm trọn trong phần đó và xuất hiện đúng 1 lần.
part_patches={
 # part-009: module V112.7 — bài kiểm tra trình độ 8 câu.
 # Thêm: lưu từng câu (đề, bạn chọn gì, đáp án đúng), màn kết quả có danh sách
 # XEM LẠI BÀI LÀM + nút LÀM LẠI BÀI TEST, và nút "Xem lại bài test gần nhất"
 # trong Cài đặt học tập — để học sinh ôn câu sai rồi làm lại, nâng trình độ.
 9:[
  # Ghi lại nội dung từng câu vào lịch sử (trước đây chỉ lưu đúng/sai).
  ("function record(t,ok){t.history.push({stage:t.stage,ok:!!ok});",
   "function record(t,ok,given){const qq=t.current;t.history.push({stage:t.stage,ok:!!ok,text:qq?qq[0]:'',given:given||'',correct:qq?(qq[3]==='order'?qq[1].join(' '):qq[1][qq[2]]):''});"),
  # Nhớ đáp án học sinh đã chọn / câu đã ghép.
  ("let answer=null,selected=[];",
   "let answer=null,selected=[],given='';"),
  ("answer=v.i===q[2];",
   "answer=v.i===q[2];given=v.text;"),
  ("answer=selected.length===q[1].length?selected.map(v=>v.word).join(' ')===q[1].join(' '):null;",
   "given=selected.map(v=>v.word).join(' ');answer=selected.length===q[1].length?given===q[1].join(' '):null;"),
  ("record(t,answer);question();",
   "record(t,answer,given);question();"),
  ("record(t,false);question();",
   "record(t,false,tr('(I don’t know)','(Tôi chưa biết)'));question();"),
  # Lưu kết quả bài test gần nhất (trình độ, điểm, từng câu) vào cài đặt.
  ("function result(){const lvl=estimate(test),n=test.history.filter(h=>h.ok).length;",
   "function result(){const lvl=estimate(test),n=test.history.filter(h=>h.ok).length;try{prefs.lastTest={level:lvl,score:n,total:LIMIT,when:new Date().toISOString(),items:test.history.map(h=>({text:h.text,given:h.given,correct:h.correct,ok:h.ok,stage:h.stage}))};save();}catch{}"),
  # Màn kết quả: thêm nút Làm lại + danh sách xem lại; định nghĩa hàm lqReview.
  # BÀI TEST BẮT BUỘC: bỏ nút "Giữ trình độ hiện tại" — trình độ chỉ được đặt theo
  # kết quả bài test ("Bắt đầu học"), hoặc làm lại bài test.
  ("btn(tr('Keep current level','Giữ trình độ hiện tại'),()=>{prefs.placed=true;save();test=null;settings();},body);}",
   "btn(tr('Retake test','Làm lại bài test'),()=>{test=newTest();question();},body);lqReview(prefs.lastTest,body);}"
   "function lqReview(r,parent){if(!r||!Array.isArray(r.items))return;const box=el('div','',parent);box.className='lq1122-review';"
   "el('h3',tr('Review your answers','Xem lại bài làm'),box);"
   "r.items.forEach((h,i)=>{const it=el('div','',box);it.className='lq1122-item '+(h.ok?'ok':'bad');"
   "el('div',(h.ok?'✓ ':'✗ ')+(i+1)+'. '+(h.text||'')+'  ·  '+(levels[h.stage]||''),it).className='q';"
   "if(!h.ok)el('div',tr('Your answer: ','Bạn chọn: ')+(h.given||'—'),it).className='given';"
   "el('div',tr('Correct answer: ','Đáp án đúng: ')+(h.correct||''),it).className='correct';});"
   "el('p',tr('Study the questions you missed, then retake the test to raise your level.','Ôn lại các câu sai rồi làm lại bài test để nâng trình độ.'),box);}"),
  # BÀI TEST BẮT BUỘC — màn chào: bỏ "Bắt đầu từ cơ bản" (tự đặt A1 không cần
  # test) và "Để sau" (bỏ qua). Chỉ còn nút làm bài test.
  ("btn(tr('Start from the basics','Bắt đầu từ cơ bản'),()=>{window.__lifequestServices?.cefr?.setLevel?.('A1');prefs.placed=true;save();close();},body);btn(tr('Find my level · 8 questions','Tìm trình độ · 8 câu'),()=>{test=newTest();question();},body);btn(tr('Later','Để sau'),close,body);}",
   "el('p',tr('Take the test to find your level, or choose “I am a beginner” to start at A1. To level up later, retake the test.','Làm bài test để biết trình độ, hoặc chọn “Tôi mới học” để bắt đầu từ A1. Muốn nâng trình độ sau này, hãy làm lại bài test.'),body);btn(tr('Find my level · 8 questions','Tìm trình độ · 8 câu'),()=>{test=newTest();question();},body);"
   # Nút "Tôi mới học": đặt nhanh trình độ A1 (dành cho người mới hoàn toàn và để
   # thuyết trình/demo nhanh). Muốn lên trình độ cao hơn vẫn phải làm bài test.
   "btn(tr('I am a beginner (A1)','Tôi mới học (A1)'),()=>{window.__lifequestServices?.cefr?.setLevel?.('A1');prefs.placed=true;save();close();},body);}"),
  # Không cho thoát bài test bằng cách bấm ra khoảng trống hoặc nhấn Esc khi chưa
  # có trình độ hoặc đang làm dở bài (trước đây bấm ra ngoài là bảng biến mất).
  # (Gộp Esc + bấm ra ngoài thành 1 đoạn vì riêng đoạn bấm-ra-ngoài cũng có ở module khác.)
  ("if(e.key==='Escape'){if(!panel.hidden){e.stopImmediatePropagation();close();}drawer.hidden=true;}},true);panel.addEventListener('click',e=>{if(e.target===panel)close();});",
   "if(e.key==='Escape'){if(!panel.hidden){e.stopImmediatePropagation();if(prefs.placed&&!test)close();}drawer.hidden=true;}},true);panel.addEventListener('click',e=>{if(e.target===panel&&prefs.placed&&!test)close();});"),
  # Sửa chữ cho khớp quy tắc mới (không còn "chọn cách bắt đầu" / "đổi trình độ sau").
  ("tr('Choose how to begin. The short test has only eight questions.','Chọn cách bắt đầu. Bài kiểm tra ngắn chỉ có 8 câu.')",
   "tr('Start with a short 8-question test.','Bắt đầu bằng bài kiểm tra ngắn 8 câu.')"),
  ("Có thể đổi trình độ sau.",
   "Muốn nâng trình độ, hãy ôn câu sai rồi làm lại bài test."),
  ("You can change your level later.",
   "To level up, review your mistakes and retake the test."),
  # Chưa làm test thì mở bảng học tập (Cài đặt) cũng ra màn bài test, không ra Cài đặt.
  ("if(first===true){welcome();}else settings();}",
   "if(first===true||!prefs.placed){welcome();}else settings();}"),
  # Nút "Thoát" giữa bài chỉ hiện khi đã có trình độ (làm lại để nâng cấp);
  # lần đầu thì phải làm hết bài.
  ("btn(tr('Exit','Thoát'),()=>{test=null;settings();},body);}",
   "if(prefs.placed)btn(tr('Exit','Thoát'),()=>{test=null;settings();},body);}"),
  # Cài đặt học tập: nút xem lại bài test gần nhất (nếu đã làm).
  ("btn(tr('Take placement test','Làm bài kiểm tra trình độ'),()=>{test=newTest();question();},body);",
   "btn(tr('Take placement test','Làm bài kiểm tra trình độ'),()=>{test=newTest();question();},body);"
   "if(prefs.lastTest&&Array.isArray(prefs.lastTest.items))btn(tr('Review last test','Xem lại bài test gần nhất')+' ('+prefs.lastTest.level+' · '+prefs.lastTest.score+'/'+prefs.lastTest.total+')',()=>{"
   "body.replaceChildren();body.classList.add('lq1122-test');el('h2',tr('Your last test','Bài test gần nhất của bạn'),body);"
   "const b=el('div',prefs.lastTest.level,body);b.className='lq1122-level';"
   "el('p',prefs.lastTest.score+'/'+prefs.lastTest.total+' · '+new Date(prefs.lastTest.when).toLocaleString(),body);"
   "const a=el('div','',body);a.className='lq1122-actions';"
   "btn(tr('Retake test','Làm lại bài test'),()=>{test=newTest();question();},a);"
   "btn(tr('Back','Quay lại'),()=>{test=null;settings();},a);"
   "lqReview(prefs.lastTest,body);},body);"),
 ],
}
# Verify the exact original before writing the patched output.
# (Kiểm tra SHA-256 của 10 phần ghép lại, đọc từng khối 1 MB để tiết kiệm RAM.)
h=hashlib.sha256()
for p in parts:
 with p.open('rb') as f:
  while chunk:=f.read(1024*1024): h.update(chunk)
if h.hexdigest()!=EXPECTED: raise RuntimeError('SHA256 mismatch')
print('V113 verified',flush=True)

# Áp bản vá vào part-000. Mỗi đoạn gốc phải xuất hiện ĐÚNG 1 lần — nếu không
# thì dừng build, tránh sửa nhầm chỗ làm hỏng game.
head=parts[0].read_bytes()
for old,new in patches:
 old,new=old.encode(),new.encode()
 if head.count(old)!=1: raise RuntimeError('Unexpected frontend patch match: '+repr(old[:80]))
 head=head.replace(old,new,1)

# Ghi ra file tạm rồi mới đổi tên thành index.html, để nếu build lỗi giữa chừng
# thì server không phục vụ một file game bị dở dang.
tmp=ROOT/'index.html.tmp'
with tmp.open('wb') as f:
 f.write(head)
 for i,p in enumerate(parts[1:],start=1):
  if i in part_patches:
   # Phần có bản vá: đọc vào RAM (16 MB), vá với cùng quy tắc "đúng 1 lần".
   data=p.read_bytes()
   for old,new in part_patches[i]:
    old,new=old.encode(),new.encode()
    if data.count(old)!=1: raise RuntimeError(f'Unexpected patch match in part {i}: '+repr(old[:80]))
    data=data.replace(old,new,1)
   f.write(data)
  else:
   with p.open('rb') as src: shutil.copyfileobj(src,f,1024*1024)
tmp.replace(ROOT/'index.html')
# Tạo thêm bản nén gzip để server gửi cho trình duyệt nhanh hơn nhiều.
with (ROOT/'index.html').open('rb') as src, gzip.open(ROOT/'index.html.gz','wb',compresslevel=5) as out: shutil.copyfileobj(src,out,1024*1024)
print('V113 Claude Haiku 4.5 frontend patch applied',flush=True)
