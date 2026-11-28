# LifeQuest AI V113 — Ultimate Fusion / Claude Haiku 4.5

Gói mã nguồn đầy đủ có thể tái tạo HTML V113 từ 10 phần nhị phân, không cần tải thêm mã nguồn game. Bản gốc có SHA-256 `d953bb388d353d8a9a6ea8f43b7ad9b9bb453e102a8768f5a42b4753ab75a569` (161375872 byte). Build xác minh toàn bộ dữ liệu trước khi áp các bản vá frontend: 10 đoạn liên quan AI, sửa lỗi phím Q/J, dọn giao diện (ẩn nút "V…", bỏ công trình/nhãn vẽ chồng lên bản đồ, bỏ North Trail khỏi menu bản đồ, phim giới thiệu không chồng lên màn đăng nhập) và bài kiểm tra trình độ có xem lại bài làm + làm lại. Danh sách và lý do từng bản vá nằm trong `v113/build.py`. Nội dung còn lại giữ nguyên. Đây là gói triển khai cải tiến dựa trên bản gốc và commit `cc2679b7f934c329a89907301bbf76597836c1a1`, không phải bản sao toàn bộ lịch sử Git.

## Chạy Windows
1. Giải nén toàn bộ ZIP. Cài Python 3.10+ nếu chưa có.
2. Nhấp đúp `Run_Windows.cmd`, mở địa chỉ http://127.0.0.1:10000. Game không cần AI key để khởi động.
3. Để bật AI: sao chép `.env.example` thành `.env`, điền `ANTHROPIC_API_KEY` của bạn và `ENABLE_PUBLIC_AI=1`, sau đó khởi động lại. Không chia sẻ hoặc commit `.env`.
4. Không mở HTML trực tiếp bằng file:// nếu cần AI; phải dùng HTTP server.

## GitHub và Render
Repository: https://github.com/lehuythevinh-byte/lifequest-English-town
Đưa toàn bộ file nguồn (gồm 10 phần `v113/parts/`) vào repo. Không commit `index.html` hoặc `index.html.gz` đã sinh (vượt giới hạn file GitHub). Không ghi đè lịch sử Git bằng force push.

- Runtime: Python
- Build Command: `python v113/build.py`
- Start Command: `python v113/server.py`
- Health Check Path: `/api/health`
- Environment: `ANTHROPIC_API_KEY` (key của bạn), `ENABLE_PUBLIC_AI=1` khi thực sự muốn cho phép AI.
- Không đặt HOST=127.0.0.1 trên Render. Render tự cấp PORT.
- Tương thích cấu hình cũ `node server.cjs` nếu Node và Python có sẵn: launcher tự build và chạy Python.
- `render.yaml` là mẫu cấu hình, mặc định AI tắt; không tự tạo dịch vụ hay phát sinh chi phí.

## API
Model cố định: `claude-haiku-4-5-20251001`, API Anthropic Messages. `/api/claude` là route chính; `/api/gemini` giữ giao thức cũ, chuyển sang Claude. Word Helper, NPC và các công cụ văn bản vẫn nhận envelope `candidates`. `/api/health` chỉ xác nhận cấu hình, không xác minh key/credit thật. Micro và giọng đọc trình duyệt giữ nguyên; không có tích hợp TTS Claude mới. Tài khoản/cloud save và các tài nguyên bên ngoài nếu có vẫn phụ thuộc dịch vụ gốc.

## Bảo mật và giới hạn
Không có key Anthropic thật được thêm. Mặc định AI tắt; khi bật, relay công khai, giới hạn 10 yêu cầu/phút và 500 yêu cầu/ngày trên cả dịch vụ (`AI_DAILY_LIMIT`), 3 yêu cầu đồng thời, tối đa 64 KiB/request (`AI_MAX_REQUEST_KB`), 2048 output token. `/api/health` hiển thị số yêu cầu AI đã dùng trong ngày. Nên đặt thêm giới hạn chi tiêu (spend limit) trong Anthropic Console. Có hướng dẫn an toàn cho học sinh trong system prompt; chưa phải bộ kiểm duyệt hoàn chỉnh. Cần xác thực, hạn mức theo người dùng, kiểm soát ngân sách và đánh giá quyền riêng tư trước khi mở rộng công khai. Không gửi thông tin nhạy cảm trong hội thoại. Các tên nội bộ Gemini cũ được giữ để tương thích, không có nghĩa backend tiếp tục dùng Gemini.

## Kiểm thử
`python v113/build.py` và `python -m unittest discover -s tests -v`. Test dùng phản hồi Claude giả lập, không cần API key và không phát sinh chi phí. Build gốc, SHA-256, bản vá và API HTTP giả lập đã chạy thành công trong môi trường tạo gói. Chưa xác nhận gameplay đầy đủ trong trình duyệt, AI thật, mic thật, tài khoản/cloud save hoặc deploy Render. Không có thay đổi nào được push lên GitHub trong quá trình tạo ZIP này.
# một tiếng cuối cùng không được làm gì