# Khôi phục phiên bản trước (V113) nếu V114 phát sinh lỗi

## Cách 1 – Tắt riêng engine V114, giữ máy chủ Node
Engine V114 gắn vào game bằng các điểm nối có điều kiện (`window.LQE && …`). Để chạy game như V113 trên cùng máy chủ (không cần Python):
1. `node v114/build.cjs --v113` → tạo `dist/index.html` = V113 gốc (đã kiểm tra SHA‑256) + 10 bản vá Claude của V113, **không** có engine V114.
2. Khởi động lại `node server_v114.cjs`. Các route `/api/claude` và `/api/gemini` vẫn phục vụ game V113 (có giới hạn tần suất, ngân sách và lọc an toàn của máy chủ mới).
3. Muốn bật lại V114: `node v114/build.cjs` rồi khởi động lại.

## Cách 2 – Quay lại máy chủ Python của V113
Thư mục `v113/` giữ nguyên `build.py` và `server.py` gốc.
1. Cài Python 3.10+.
2. `python v113/build.py` rồi `python v113/server.py` (hoặc `Run_Windows.cmd` / `node server.cjs` — các tệp gốc V113 vẫn còn nguyên trong gói).
3. Trên Render: Runtime **Python**, Build `python v113/build.py`, Start `python v113/server.py`, Health `/api/health`.

## Cách 3 – Git
- V114 được đẩy lên **nhánh riêng** (`v114-adaptive-education`) bằng `scripts/upload_github.ps1`. Nếu đã gộp vào `main` và cần quay lại: `git revert <commit gộp>` (không dùng force push).
- Trên Render: chọn lại commit/nhánh cũ trong mục Deploy → "Manual Deploy" → chọn commit trước đó.

## Dữ liệu
- Dữ liệu V114 nằm trong IndexedDB `lifequest-v114` và các khoá `lqe-*` của localStorage; không ảnh hưởng tiến trình game V113 (`english-town-*`, …).
- Trước khi gỡ: xuất minh chứng và "Xuất gói dữ liệu học tập" để không mất dữ liệu nghiên cứu.
- Xoá dữ liệu V114: Trung tâm học tập → Dữ liệu của tôi → "Xoá dữ liệu của tôi".

## Kiểm tra sau khi khôi phục
`/api/health` trả `ok: true`; mở game, nói chuyện với 1 NPC; kiểm tra Word Helper (phím H).
