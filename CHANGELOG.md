# CHANGELOG

## V114.2.0 (2026-11-28) – ghép Admin Database PostgreSQL/Supabase V1.2
- Máy chủ V114 có cơ sở dữ liệu quản trị tuỳ chọn (v114/server/database.cjs, admin.cjs): PostgreSQL qua DATABASE_URL (schema riêng lifequest_admin) hoặc SQLite cục bộ; tài khoản Owner/Admin, phiên, nhật ký; trang /admin (v114/admin/admin.html); reset-owner chạy trên máy chủ. Không cấu hình/không kết nối được → game và AI vẫn chạy, /api/admin trả 503.
- Đăng nhập người chơi + lưu đám mây: thay project Supabase cũ gắn cứng trong V113 bằng cấu hình từ máy chủ (/api/config, /api/config.js; điểm nối build supabaseConfig). Chỉ trả khoá công khai; từ chối sb_secret_/service_role. Kèm v114/database/supabase-saves.sql (bảng public.saves + RLS).
- Thêm thư viện pg 8.23.1; Render dùng Node 22; Run_V114_Windows.cmd tự cài khi thiếu.
- Không lấy game/part-00.bin của gói patch (thuộc bản game khác, không khớp V113 của dự án); không có admin.html/admin.tail gốc nên /admin/game chưa có.
- Test: npm run test:admin 10/10 (SQLite); thử DATABASE_URL không kết nối được → quản trị tự tắt, không lộ mật khẩu. Chưa thử PostgreSQL/Supabase thật.
- Thứ tự khởi động (v114/client/startup.js, chèn vào <head>): màn chính → đăng nhập → tạo nhân vật (tên + ngoại hình) → intro (phim "The City That Grew", rồi truyện tàu hoả) → bài test trình độ → tutorial. Trước đây các màn này tự bật theo bộ hẹn giờ riêng nên thứ tự là ngẫu nhiên: bài test có thể hiện đè lên màn đăng nhập, và khi truyện tàu hoả chạy trước thì phim bị mất hẳn. Màn chọn thiết bị không còn chen vào: tự chọn loại thiết bị mà màn đó đề xuất (đổi được ở Menu → Cài đặt; ?device=ask vẫn hỏi). Không sửa tệp V113: chỉ bọc các hàm công khai LQDevice.ask, LQAuth.start, LQIntro.isPlaying, LQ1126Intro.isPlaying. Đã chạy thử trong trình duyệt: người chơi mới đúng 7 bước; người chơi cũ chưa làm test → test hiện sau đăng nhập.

## V114.1.0 (2026-11-28) – chỉ giữ phần V114 đã chọn, còn lại theo V113 mới
- Nền V113 thay bằng bản mới (RAR): `v113/build.py` (25 + 16 bản vá: Claude, phím Q/J, ẩn nút V…, bỏ công trình/nhãn/đồ vật vẽ chồng bản đồ, chặn Oriaris, phim giới thiệu, bài test trình độ bắt buộc có xem lại + làm lại), `v113/server.py` (giới hạn `AI_DAILY_LIMIT`, `AI_MAX_REQUEST_KB`), README/.env.example/render.yaml/Run_Windows.cmd/server.cjs/tests có chú thích. 10 phần game `.bin` không đổi.
- `v114/build.cjs` không còn bản sao riêng các bản vá V113: đọc thẳng từ `v113/build.py` (`v114/v113-patches.cjs`). `--v113` cho ra đúng từng byte bản Python build (SHA-256 b918f5bb…e0c3).
- Giữ: máy chủ AI Claude, học tập (đánh giá đầu vào, Skill DNA, độ khó, thẻ sửa lỗi, Phòng luyện nói, micro, 55 tình huống, gợi ý, Word Helper, SM-2, sổ lỗi, lộ trình, hội thoại nhóm, sinh tình huống, hỗ trợ tiếp cận), nghiên cứu/giáo viên (thử nghiệm có đồng ý, nhật ký, khảo sát, dashboard, đánh giá lỗi E01–E20 + hàng đợi xem xét, so sánh, xuất tệp, dashboard giáo viên) và các thuật toán.
- Gỡ (game như V113 ở các chỗ này): Mục tiêu theo bản đồ, Xem lại hội thoại, Tổng kết tuần, Dữ liệu của tôi (nút xuất/xoá dữ liệu chuyển vào Cài đặt học tập), Quản lý nghiên cứu, Trung tâm kiểm thử trong game, trang Nghiệm thu. Engine nhẹ hơn: 2162 KB → 1111 KB (không còn nhúng 582 test và bảng nghiệm thu vào HTML; vẫn chạy bằng `npm run regression`).
- Máy chủ V114 dùng cùng biến và mặc định với V113: `AI_DAILY_LIMIT` (500 yêu cầu/ngày), `AI_MAX_REQUEST_KB` (64 KiB, 4–128); `/api/health` có `ai_requests_today`, `ai_daily_limit`.
- Kiểm tra: unit 7/7; 582/582 (mock); bộ độc lập v2 59/75; mở 20 trang còn lại trong trình duyệt không lỗi; màn bài test bắt buộc của V113 mới hiện đúng.

## V114.0.3 (2026-11-28)
- Trả 8 tệp khung về đúng bản gốc trong ZIP V113 (khớp từng byte): `server.cjs`, `Run_Windows.cmd`, `render.yaml`, `README.md`, `.env.example`, `.gitignore`, `requirements.txt`, `tests/test_relay.py`. Các tệp này chạy V113 (Python).
- Tệp chạy V114 đổi tên: `server_v114.cjs`, `Run_V114_Windows.cmd`, `render_v114.yaml`, `README_V114.md`, `v114.env.example`; `npm start` → `node server_v114.cjs`.
- `scripts/upload_github.ps1` thêm loại trừ cục bộ `node_modules/`, `dist/`, `.data/` (vì .gitignore gốc không có) và chặn nếu chúng bị thêm vào commit.

## V114.0.2 (2026-11-28)
- Sửa 7 ca sai của bộ held-out v1 bằng luật tổng quát: danh từ số nhiều bất quy tắc (loaf/loaves, child/children, city/cities…) và từ ghép viết liền/tách (school yard ↔ schoolyard) không bị coi là đổi nghĩa; mốc thời gian viết bằng chữ ("fifteen minutes", "twenty-five", "a couple of") và so khớp "in 15 minutes" = "fifteen minutes"; Word Helper: "kind of you" = tốt bụng, "turn/keep left" = hướng, "two tickets left" = còn lại, so khớp gốc từ "scored" ~ "score".
- Held-out v1 → 55/55, nhưng vì đã dùng để chỉnh nên chuyển thành bộ hồi quy.
- Thêm **bộ kiểm tra độc lập v2** (75 ca, v114/data/heldout_eval_v2.json), soạn trước khi sửa bởi một tác tử không xem mã luật: **59/75** (Word Helper 47/50, giữ nghĩa 9/15, nhiều lượt 3/10). Không chỉnh luật theo bộ này.
- Bộ phát triển vẫn 582/582; unit 7/7.

## V114.0.1 (2026-11-28)
- Bộ kiểm định: so khớp tên vật phẩm/địa điểm chặt hơn; khẳng định tuyệt đối có số liệu ("every … size 9") cần nguồn xác minh; phát hiện mâu thuẫn với câu NPC đã nói (phủ định, hướng/thời gian ngược, đổi số liệu sau "No,") và nhầm đại từ khi hội thoại có hai đồ vật — gắn cảnh báo E17 để người đánh giá xem.
- Bảo toàn ý định: nhận "did→made", "wanna/gonna/gimme", cụm lịch sự "as soon as possible" không phải mốc thời gian; thêm "should" vào câu là đổi ý.
- Ngữ pháp cục bộ: thiếu "to" sau want/need/decide…, danh từ số nhiều sau số đếm.
- Word Helper ngoại tuyến: nhận diện từ loại theo vị trí, cụm cố định (phrases), từ liền kề có trọng số cao hơn; bổ sung từ gợi ý cho 19 nghĩa (scripts/dictionary_enrich.cjs).
- Bộ test chặt hơn: phản hồi "tốt" không được mang cùng mã lỗi (không thể đạt bằng cách gắn cờ bừa).
- Kết quả: 582/582 PASS (mock, bộ phát triển); bộ kiểm tra độc lập mới 48/55 (tests/heldout.cjs, v114/data/heldout_eval.json).

## V114.0 – Adaptive Education & AI Research Engine (2026-11-28)
Nền: LifeQuest V113 – Claude Haiku 4.5 (SHA‑256 `d953bb38…a569`, 161 375 872 byte). Không thay đổi bản đồ, đồ hoạ, NPC, nhiệm vụ hay gameplay.

### Backend (P0)
- Chuyển máy chủ sang Node.js + SDK chính thức `@anthropic-ai/sdk` 1.14.0; model cố định `claude-haiku-4-5-20251001`.
- Route mới `/api/v114/converse`, `/word`, `/multi`, `/review`; giữ `/api/claude`, `/api/gemini` (giao thức cũ) và thêm `/health`.
- Structured JSON output (tự lui về kiểm tra trong mã nếu tài khoản không hỗ trợ), timeout + AbortController, retry có backoff và tôn trọng `retry-after`, circuit breaker, rate limit theo phiên/toàn cục, hàng đợi đồng thời, chống yêu cầu trùng, ngân sách token/USD theo ngày, theo dõi độ trễ P50/P95/P99, mã truy cập lớp học tuỳ chọn.
- Response Validator: 14 nhóm kiểm tra, PASS/REPAIR/REGENERATE(≤2)/FALLBACK/BLOCK.
- Lọc an toàn đầu vào/đầu ra, ẩn PII trước khi gửi AI, chống prompt injection, Game State Validator.

### Frontend
- 11 điểm nối có điều kiện vào game V113 (respond, afterReply, micro, mở/đóng chat, Word Helper, thẻ từ, nhãn phiên bản…).
- Điều phối micro toàn game (chặn thu giọng NPC), Intelligent Microphone Controller với state machine và bước xem lại.
- Thẻ sửa lỗi chi tiết, nút báo lỗi/xem xét lại, gợi ý 5 mức, Word Helper 2.0 theo ngữ cảnh (sửa lỗi Word Helper hỏng khi probe proxy thất bại lúc khởi động).
- Skill DNA, Adaptive Difficulty, Placement Test (160 câu), Speaking Lab (11 chế độ), 55 tình huống thực tế, mục tiêu theo 9 bản đồ, SRS từ vựng, sổ tay lỗi, lộ trình cá nhân, xem lại, tổng kết tuần, hội thoại nhóm, sinh tình huống, hỗ trợ tiếp cận.
- Nghiên cứu: Playtest mode (đồng ý 3 bên, mã ẩn danh, chọn V113/V114), session logger IndexedDB (ghi theo lô, khôi phục sau khi đóng đột ngột), khảo sát Likert, quản lý nghiên cứu, dashboard KPI minh bạch, đánh giá lỗi AI E01–E20, so sánh V113–V114, xuất CSV/JSON/XLSX/DOCX/PDF, dashboard giáo viên + hàng đợi xem xét, trung tâm kiểm thử, bảng nghiệm thu.

### Kiểm thử
- 582 test case (mock 523 PASS / 59 FAIL), 7 unit test, 40 test API với máy chủ Claude giả lập. Live: chưa chạy.

### Đã biết
Xem `docs/KNOWN_ISSUES.md`.
