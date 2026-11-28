# LifeQuest V114 – Adaptive Education & AI Research Engine

Phát triển trên **LifeQuest V113 – Claude Haiku 4.5** (bản đồ, đồ hoạ pixel‑art, NPC, nhiệm vụ và gameplay giữ nguyên byte‑by‑byte; được kiểm tra SHA‑256 trước khi build). V114 thêm một "engine" giáo dục và nghiên cứu gắn vào game qua 11 điểm nối nhỏ, có điều kiện — nếu engine vắng mặt, game chạy y như V113.

- Mô hình AI: **Claude Haiku 4.5** (`claude-haiku-4-5-20251001`), gọi qua SDK chính thức `@anthropic-ai/sdk` ở **máy chủ**. Khoá API không bao giờ nằm trong HTML/JavaScript công khai.
- Không có nhà cung cấp AI dự phòng ngầm: khi Claude lỗi, game chuyển sang **chế độ ngoại tuyến có ghi rõ** ("câu soạn sẵn, không phải AI").
- Mặc định AI **tắt** (`ENABLE_PUBLIC_AI=0`); game vẫn chơi được.

> **Nền là bản V113 mới (tệp RAR)**: toàn bộ tệp V113 (`v113/`, `server.cjs`, `Run_Windows.cmd`, `render.yaml`, `README.md`, `.env.example`, `.gitignore`, `requirements.txt`, `tests/test_relay.py`) giống từng byte với bản đó và chạy **V113** (Python). Bản build V114 **đọc danh sách bản vá thẳng từ `v113/build.py`** (25 bản vá part-000 + 16 bản vá part-009: Claude, phím Q/J, ẩn nút V…, dọn bản đồ, chặn Oriaris, bài test có xem lại/làm lại), nên mọi sửa đổi sau này trong `build.py` tự có trong V114. Đã kiểm tra: `node v114/build.cjs --v113` cho ra đúng từng byte `index.html` mà Python build (SHA-256 `b918f5bb…e0c3`). V114 dùng các tệp riêng: `server_v114.cjs`, `Run_V114_Windows.cmd`, `render_v114.yaml`, `v114.env.example`, `package.json`.

## Chạy trên Windows
1. Cài **Node.js 20+** (https://nodejs.org). Không cần Python.
2. Giải nén ZIP, nhấp đúp **`Run_V114_Windows.cmd`** → tự cài SDK (lần đầu), build `dist/index.html` từ 10 phần gốc (kiểm tra SHA‑256), mở http://127.0.0.1:10000.
3. Bật AI: sao chép `v114.env.example` (hoặc `.env.example` gốc) thành `.env`, điền `ANTHROPIC_API_KEY`, đặt `ENABLE_PUBLIC_AI=1` (khuyến nghị đặt `ACCESS_CODE`), chạy lại.
4. Dùng Chrome/Edge để có micro (Web Speech API). Không mở HTML bằng `file://`.

Lệnh tương đương:
```
npm install --omit=dev
npm run build      # node v114/build.cjs  (kiểm tra SHA-256 + vá + chèn engine)
npm start          # node server_v114.cjs
npm test           # unit test (không cần API key)
npm run regression # 582 test case, chế độ mock (miễn phí)
npm run verify     # kiểm tra SHA-256 phần gốc + bản build
```

## GitHub & Render
- Đưa mã nguồn (gồm `v113/parts/*.bin`, mỗi tệp 16 MB) lên repo: `scripts/upload_github.ps1 -Repo <url> -Branch v114-adaptive-education` (kiểm tra SHA‑256, chặn `.env`, không force push, đẩy nhánh riêng để tạo Pull Request). Không commit `dist/`.
- Render (runtime **Node**): Build `npm ci --omit=dev && node v114/build.cjs` · Start `node server_v114.cjs` · Health `/api/health`. Biến môi trường: `ANTHROPIC_API_KEY` (secret), `ENABLE_PUBLIC_AI=1` khi muốn bật, `ACCESS_CODE`, `DAILY_BUDGET_USD`. Không đặt `HOST` trên Render. Mẫu: `render_v114.yaml` (render.yaml là tệp gốc V113 chạy Python).
- Nếu dịch vụ Render cũ đang dùng Python (`python v113/build.py`), cần đổi Runtime sang Node và lệnh như trên (xem `docs/ROLLBACK_VI.md` để quay lại).

## Kiến trúc
```
Trình duyệt (game V113 + engine V114)                      Máy chủ Node (server_v114.cjs)
 Học sinh nói/gõ → Mic Controller (xem lại, sửa, gửi)        /api/v114/converse
 → Lọc an toàn đầu vào (chặn/ẩn PII, không gọi AI nếu chặn)   Input validation → Safety screening
 → Context Builder (bản đồ, NPC, nhiệm vụ, toà nhà, hồ sơ)    → Context sanitize → Adaptive difficulty
 → POST /api/v114/converse ─────────────────────────────────▶ → Claude Haiku 4.5 (structured JSON)
                                                              → Response Validator (PASS/REPAIR/REGENERATE ≤2/FALLBACK/BLOCK)
 ◀── phản hồi đã kiểm định ──────────────────────────────────  → Safety validation
 → Lọc đầu ra lần 2 → Game State Validator (AI chỉ đề xuất,    Timeout · AbortController · retry/backoff (retry-after)
   chương trình quyết định hoàn thành) → thẻ sửa lỗi + ⚑      Circuit breaker · rate limit · hàng đợi · chống trùng
 → Skill DNA · sổ lỗi · từ vựng · tình huống · nhật ký        Ngân sách ngày · health monitoring · không lộ khoá
```
- `v114/shared/` – module dùng chung trình duyệt + máy chủ + test: văn bản, từ vựng, ngữ pháp cục bộ, an toàn, bảo toàn ý định, validator, độ khó, mã lỗi E01–E20, chọn nghĩa từ, bộ kiểm thử.
- `v114/server/` – `claude.cjs` (SDK, retry, circuit breaker, phân loại lỗi 400/401/402/403/404/413/429/500/529/timeout/mạng/rỗng/JSON hỏng/refusal), `limits.cjs`, `pipeline.cjs`, `prompts.cjs`, `app.cjs`.
- `v114/client/` – 25 module giao diện + `early.js` (điều phối micro/giọng đọc cho mọi module cũ) + `edu.css`.
- `v114/data/` – ngân hàng đánh giá đầu vào (160), 55 tình huống, chương trình 9 bản đồ, từ điển ngoại tuyến (417 mục), khảo sát, bảng nghiệm thu, 582 test case + báo cáo.

## Cơ sở dữ liệu quản trị + tài khoản người chơi (từ Admin Database PostgreSQL Supabase V1.2)
Tuỳ chọn. Không cấu hình thì game và AI vẫn chạy như cũ; trang `/admin` báo "chưa bật", người chơi chơi khách.
- **Quản trị (máy chủ):** `DATABASE_URL` (Supabase Session Pooler, cổng 5432) → PostgreSQL, schema riêng `lifequest_admin` (accounts, sessions, audit), không mở cho vai trò `anon`/`authenticated` của Supabase Data API. Không có `DATABASE_URL` → SQLite cục bộ (`.data/lifequest-admin.sqlite`, cần Node 22.13+) khi đặt `LQ_OWNER_PASSWORD` hoặc `LQ_ADMIN=1`. Trang `/admin`: Owner/Admin đăng nhập, đổi mật khẩu; Owner tạo/khoá Admin, xem nhật ký. Mật khẩu băm scrypt, phiên 8 giờ (cookie HttpOnly, SameSite=Strict), chặn khác origin, giới hạn số lần thử.
- **Người chơi (trình duyệt):** đăng nhập + lưu đám mây qua Supabase Auth. Game không còn gắn cứng project Supabase cũ của V113: máy chủ cấp `SUPABASE_URL` + publishable key qua `/api/config` và `/api/config.js` (chỉ khoá công khai; khoá `sb_secret_`/`service_role` bị từ chối). Chạy `v114/database/supabase-saves.sql` một lần trong SQL Editor của đúng project để tạo bảng `public.saves` có RLS (mỗi tài khoản chỉ đọc/ghi hàng của mình).
- **Biến môi trường:** xem cuối `v114.env.example` và `render_v114.yaml` (`DATABASE_URL`, `DB_POOL_MAX`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `PUBLIC_ORIGIN`, `LQ_OWNER_USERNAME`, `LQ_OWNER_PASSWORD`). Sau lần khởi động đầu và Owner đăng nhập được, xoá `LQ_OWNER_PASSWORD`. Quên mật khẩu Owner: `LQ_NEW_OWNER_PASSWORD=… node server_v114.cjs reset-owner` trên máy chủ.
- **Kiểm tra sau triển khai:** `/health` có `"database":"postgresql"` và `"cloud_accounts_enabled":true`; `/api/config` chỉ có URL + publishable key.
- **Test:** `npm run test:admin` (10 nhóm, SQLite tạm). Không chứng minh PostgreSQL/Supabase thật đã cấu hình đúng.

## Dùng trong game
- **Thứ tự vào game** (lần đầu): màn chính → đăng nhập (hoặc chơi khách) → tạo nhân vật → intro (phim "The City That Grew" + truyện tàu hoả) → bài test trình độ 8 câu → tutorial. Người chơi cũ: màn chính → đăng nhập → vào game. Loại thiết bị được tự chọn (đổi ở Menu → Cài đặt).
- **Phím Y** hoặc nút 🧠 (góc phải trên) hoặc **Menu (G) → 🧠 V114 Học tập**: Trung tâm học tập (Lộ trình, Skill DNA, Thử thách Hội, Phòng luyện nói, Tình huống thực tế, Hội thoại nhóm, Word Helper 2.0, Ôn từ vựng, Sổ tay lỗi, Cài đặt học tập (có nút xuất/xoá dữ liệu), Hỗ trợ tiếp cận; Nghiên cứu: Trung tâm thử nghiệm, Khảo sát, Dashboard, Đánh giá lỗi AI, So sánh V113–V114, Xuất minh chứng; Giáo viên: Dashboard, Hàng đợi xem xét (gắn mã E01–E20 cho báo cáo ⚑), Sinh tình huống). Các trang Mục tiêu theo bản đồ, Xem lại hội thoại, Tổng kết tuần, Dữ liệu của tôi, Quản lý nghiên cứu, Trung tâm kiểm thử, Nghiệm thu đã gỡ ở V114.1 (game dùng như V113 ở các chỗ đó).
- Trong hội thoại NPC: thẻ sửa lỗi dưới câu của học sinh (bật ✎ Teacher), nhãn kiểm định, nút ⚑ báo lỗi/yêu cầu xem xét lại, 💡 gợi ý 5 mức, thanh trạng thái micro, nhấp đúp từ để tra nghĩa theo ngữ cảnh.
- Khu vực có 🔒 cần PIN giáo viên (tạo lần đầu, lưu dạng băm trên máy).

## Bảo mật & quyền riêng tư
Khoá chỉ ở biến môi trường máy chủ · AI tắt mặc định · `ACCESS_CODE` tuỳ chọn · giới hạn 10 yêu cầu/phút/phiên, 30/phút toàn cục, 3 đồng thời, ngân sách ngày · body ≤ 64 KiB · không log nội dung học sinh trên máy chủ · ẩn PII trước khi gửi Claude · mã học sinh ẩn danh · không lưu âm thanh · dữ liệu nghiên cứu chỉ ghi khi có xác nhận đồng ý của học sinh, phụ huynh và nhà trường · học sinh có thể xem/xuất/xoá dữ liệu của mình.

## Kiểm thử (tóm tắt — chi tiết `docs/TEST_REPORT.md`)
- 582 test case (bộ phát triển): mock **582/582 PASS** (ngữ pháp 100, ý định 70, ngữ cảnh 80, Word Helper ngoại tuyến 130, an toàn 70, độ khó 52, nhiều lượt 40, API & hệ thống 40). Luật đã được chỉnh dựa trên bộ này.
- **Bộ kiểm tra độc lập v2** (75 ca, soạn riêng trước khi sửa, không dùng để chỉnh): **59/75** — Word Helper 47/50, giữ nghĩa 9/15, nhiều lượt 3/10. Đây là ước lượng trung thực nhất hiện có; lớp phát hiện lỗi nhiều lượt còn yếu.
- Bộ held-out v1 (55 ca): 55/55 sau khi sửa 7 ca ở V114.0.2 — đã dùng để chỉnh nên nay chỉ là kiểm tra hồi quy.
- Chạy: `node tests/heldout.cjs v114/data/heldout_eval_v2.json`.
- **Chế độ live (Claude thật): NOT RUN** — môi trường xây dựng không có API key. Chạy: `node tests/run-regression.cjs --live --confirm-live --max-requests 40 --budget-usd 0.20`.
- Chạy thử trong trình duyệt với máy chủ Claude **giả lập** (`tests/dev-mock-server.cjs`, chỉ để phát triển): hội thoại NPC, thẻ sửa lỗi, tình huống, phiên thử nghiệm, khảo sát, dashboard, xuất tệp; XLSX/DOCX mở được bằng Excel/Word thật.
- **Chưa đo**: FPS/1% low/frame time trên máy học sinh, micro thật, AI thật, Render thật, thử nghiệm với học sinh.

## Tài liệu
`CHANGELOG.md` · `docs/TEST_REPORT.md` · `docs/COMPARISON_V113_V114.md` · `docs/PROGRESS_50.md` · `docs/KNOWN_ISSUES.md` · `docs/PLAYTEST_GUIDE_VI.md` · `docs/ROLLBACK_VI.md` · `docs/test_cases.csv` · `docs/placement_bank.csv` · `docs/scenarios.csv` · `docs/templates/` (nhật ký thử nghiệm, phiếu khảo sát, danh sách đồng ý).
