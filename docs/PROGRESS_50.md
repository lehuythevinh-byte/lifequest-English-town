# LifeQuest V114 – bảng nghiệm thu 50 yêu cầu

Cập nhật: 2026-11-28 (V114.1.0)

> TESTED = có kiểm thử tự động hoặc kiểm thử chạy trong trình duyệt với kết quả lưu lại. IMPLEMENTED = mã nguồn hoạt động và liên kết với game nhưng chưa có kiểm thử riêng. VERIFIED chỉ dùng khi có minh chứng từ thử nghiệm thật với học sinh/giáo viên — hiện chưa có yêu cầu nào đạt mức này.

| Trạng thái | Số yêu cầu |
|---|---:|
| Chưa bắt đầu (NOT STARTED) | 0 |
| Đang làm (IN PROGRESS) | 0 |
| Một phần (PARTIAL) | 1 |
| Đã triển khai (IMPLEMENTED) | 16 |
| Đã kiểm thử (TESTED) | 29 |
| Đã xác minh (VERIFIED) | 0 |
| Bị chặn (BLOCKED) | 0 |
| Đã gỡ (dùng như V113) (REMOVED) | 4 |

| # | Yêu cầu | Ưu tiên | Trạng thái | Minh chứng | Còn thiếu / giới hạn |
|---:|---|---|---|---|---|
| 1 | Intelligent Placement Test | P2 | Đã kiểm thử | placement_bank.json 160 câu (8 kỹ năng × 5 mức); placement.js chọn câu thích ứng 12–20 câu; chạy thử trong trình duyệt: độ khó tăng A2→B1→B2 khi đúng, giảm khi sai, dừng ở 16 câu | Độ khó từng câu là ước lượng của người soạn, chưa hiệu chỉnh bằng dữ liệu học sinh; mức CEFR chỉ là tham chiếu |
| 2 | Adaptive Difficulty Engine | P2 | Đã kiểm thử | lqe-difficulty.js (cửa sổ 12 lượt, tối thiểu 6 minh chứng, cooldown 6, hysteresis); 52/52 test độ khó PASS; tuỳ chọn dễ hơn/khó hơn/tắt | Ngưỡng cần hiệu chỉnh sau thử nghiệm thật |
| 3 | Skill DNA Profile | P2 | Đã triển khai | profile.js: 8 kỹ năng, số minh chứng, độ tin cậy, lịch sử, radar/biểu đồ tiến trình, ẩn điểm khi chưa đủ dữ liệu; trang hiển thị không lỗi | Chưa có kiểm thử riêng cho cách quy đổi lượt hội thoại thành điểm kỹ năng |
| 4 | Context Awareness Engine | P0 | Đã kiểm thử | context.js lấy bản đồ, NPC, tính cách, nhiệm vụ, toà nhà, thế giới, hội thoại gần đây, hồ sơ, độ khó từ game thật; pipeline.cjs lọc trường và giới hạn kích thước; chạy trong trình duyệt với NPC Lily/Officer Davis | Chất lượng ngữ cảnh của Claude thật chưa đo (chế độ live chưa chạy) |
| 5 | AI Response Validator | P0 | Đã kiểm thử | lqe-validator.js 14 nhóm kiểm tra + phát hiện mâu thuẫn/nhầm đại từ (cảnh báo E17); PASS/REPAIR/REGENERATE/FALLBACK/BLOCK; mock: ngữ cảnh 80/80, nhiều lượt 40/40; bộ độc lập v2 nhiều lượt 3/10; API regen_success/regen_fallback/output_block PASS | Phát hiện mâu thuẫn/nhầm đại từ/mất ngữ cảnh trên câu mới còn yếu (3/10); chỉ cảnh báo, không chặn |
| 6 | Advanced Grammar Correction Engine | P0 | Đã kiểm thử | 11 loại lỗi; thẻ sửa lỗi đầy đủ; bộ quy tắc cục bộ dự phòng (thêm luật to-infinitive, số nhiều sau số đếm); mock 100/100 | Độ chính xác sửa lỗi của Claude thật chưa đo |
| 7 | Intent Preservation Engine | P0 | Đã kiểm thử | lqe-intent.js: phủ định, chủ thể, thì, địa điểm, chắc chắn, mong muốn/nghĩa vụ/lời khuyên, quan điểm, số lượng, thêm/bớt dữ kiện, đảo vai trò; 70/70 test PASS; held-out v1 10/10 (đã chỉnh); bộ độc lập v2 9/15 | Bộ độc lập v2: gắn cờ nhầm khi sửa dạng từ bất quy tắc (mans→men, swimmed→swam), did'nt, Their→They're, I thinks→I think |
| 8 | AI Self-Correction System | P0 | Đã triển khai | Nút ⚑ dưới mỗi phản hồi, 9 lý do, /api/v114/review (gọi thử qua máy chủ mock), lưu bản gốc và bản xem xét lại (có đồng ý), ghi rõ 'chưa xác minh' | Chưa có test tự động cho /api/v114/review |
| 9 | Speaking Lab | P2 | Đã triển khai | speaking.js 11 chế độ, chân dung NPC từ sprite game, phụ đề, tốc độ giọng, micro; so khớp từ (align) đã chạy thử | Không chấm phát âm theo âm vị (ghi rõ giới hạn); chưa thử micro thật |
| 10 | Intelligent Microphone Controller | P0 | Đã triển khai | early.js điều phối mọi SpeechRecognition của game, dừng nhận diện khi NPC nói; mic.js state machine IDLE→…→NPC_SPEAKING, phát hiện khoảng lặng, xem lại/sửa, chống gửi trùng, xử lý lỗi quyền/thiết bị, dừng khi đóng hội thoại; trạng thái 'NPC đang nói (micro tạm dừng)' quan sát được trong trình duyệt | Chưa thử với micro thật và trên nhiều trình duyệt (Web Speech API phụ thuộc Chrome/Edge) |
| 11 | Speech Recognition Error Detection | P2 | Đã kiểm thử | Loại lỗi 'asr', nút 'Máy nghe sai' (E13), không trừ điểm lượt có lỗi nhận diện chưa xác nhận; test ngữ pháp nhóm asr PASS; nghe lại chỉ khi bật ghi âm tạm (không lưu) | Không đánh giá phát âm âm vị |
| 12 | Dynamic Branching Dialogue | P2 | Đã kiểm thử | Mục tiêu theo nhóm ý định (nhiều cách nói đúng), gợi ý khi 'I don't know', thẻ sửa lỗi + thử lại; chạy thử SC-ET-01 hoàn thành qua 3 lượt | — |
| 13 | Speaking Confidence Mode | P2 | Đã triển khai | Thời gian chờ dài hơn, câu ngắn hơn, giọng chậm hơn, thử lại không giới hạn, tắt điểm, gợi ý nhẹ | Chưa có đánh giá với học sinh thiếu tự tin |
| 14 | Dynamic Learning Missions | P2 | Đã triển khai | curriculum.json cho 9 bản đồ hiện có (English Town, Minerals Town, 70 Years, Art District, Forgotten Valley, Tech-Co, Old Oriaris, Wish Valley, Vocalt) + trang Mục tiêu theo bản đồ | Trang Mục tiêu theo bản đồ đã gỡ ở V114.1; mục tiêu bản đồ vẫn dùng trong Lộ trình và Tình huống |
| 15 | Multi-Level Quest System | P2 | Đã kiểm thử | 5 mức hỗ trợ L1–L5 mỗi tình huống; phân biệt hoàn thành độc lập/có hỗ trợ (chạy thử: mức L3 → 'có hỗ trợ') | — |
| 16 | Real-life English Simulator (≥50) | P2 | Đã kiểm thử | 55 nhóm tình huống, 16 chủ đề, đủ mục tiêu/trình độ/NPC/điều kiện/rubric/câu ngoại tuyến; mọi câu mẫu hoàn thành được mục tiêu (kiểm tra tự động) | — |
| 17 | Mistake-Based Quest Generator | P2 | Đã triển khai | mistakes.js chọn tình huống theo nhóm lỗi thường gặp 30 ngày, không gợi ý lại cùng nhóm trong 24 giờ | Chưa có test riêng |
| 18 | Smart Vocabulary Memory | P2 | Đã triển khai | SM-2, lưu nghĩa ngữ cảnh/từ loại/ví dụ/kết hợp/lỗi hay gặp/lịch sử; từ đến hạn được đưa vào ngữ cảnh NPC; dùng từ trong hội thoại được tính là ôn | Không có phiên âm (chưa có nguồn đáng tin cậy) |
| 19 | Age-Appropriate AI | P0 | Đã kiểm thử | Chính sách an toàn ở system prompt máy chủ + lọc đầu vào/đầu ra; câu hỏi sức khoẻ/lịch sử/an toàn được phép (10 ca legit_sensitive PASS) | Không tuyên bố an toàn tuyệt đối |
| 20 | Input Safety Filter | P0 | Đã kiểm thử | allow/caution/block, ẩn PII trước khi gửi; 45 ca đầu vào PASS; API safety_block/pii PASS | Luật mở rộng dựa trên bộ test; cần cập nhật theo dữ liệu thật |
| 21 | Output Safety Filter | P0 | Đã kiểm thử | Lọc mọi trường hiển thị/đọc/ghi log; 25 ca đầu ra PASS; API output_block PASS; trình duyệt lọc lại lần nữa | — |
| 22 | Prompt Injection Defense | P0 | Đã kiểm thử | Tách dữ liệu bằng thẻ, chặn injection trước khi gọi AI, Game State Validator quyết định nhiệm vụ; API injection PASS; khoá chỉ ở máy chủ | — |
| 23 | NPC Role Boundary | P0 | Đã kiểm thử | Chặn NPC đòi giữ bí mật, tạo phụ thuộc, lãng mạn, hỏi thông tin cá nhân; phát hiện phá vai (E02) | — |
| 24 | Anti-Bullying Response | P0 | Đã kiểm thử | Bắt nạt → phản hồi bình tĩnh tại chỗ, không gọi AI; NPC xúc phạm học sinh bị chặn | — |
| 25 | Personal Data Protection | P0 | Đã kiểm thử | Mã ẩn danh, không lưu âm thanh, ẩn PII trong log/khảo sát (chạy thử: số điện thoại → [phone]), xem/xuất/xoá dữ liệu, đồng ý 3 bên trước khi ghi dữ liệu nghiên cứu | Đồng ý được ghi nhận bằng xác nhận trên máy, không thay thế quy trình pháp lý của nhà trường |
| 26 | Safe Conversation Recovery | P0 | Đã kiểm thử | Câu nguy hiểm → câu an toàn ngắn + chuyển hướng; game tiếp tục (chạy thử trong trình duyệt) | — |
| 27 | Safety Event Log | P0 | Đã kiểm thử | Mã sự kiện, loại, thời điểm, phiên bản, trạng thái; không lưu nội dung nhạy cảm (chạy thử) | — |
| 28 | Teacher Review Queue | P3 | Đã triển khai | Trang hàng đợi có PIN, trạng thái, phân loại E-code, ghi chú, xác nhận xử lý | PIN chỉ bảo vệ trên máy dùng chung |
| 29 | Student Playtest Mode | P1 | Đã kiểm thử | Mã phiên, mã HS ẩn danh, trình độ, bản đồ, bộ nhiệm vụ, nhập liệu, chọn phiên bản V113/V114, điều kiện, tạm dừng/kết thúc, rút khỏi nghiên cứu, khảo sát cuối phiên; chạy thử trọn quy trình | — |
| 30 | Automatic Session Logger | P1 | Đã kiểm thử | Đủ các trường yêu cầu; IndexedDB, hàng đợi ghi bất đồng bộ theo lô, sao lưu hàng đợi vào localStorage để khôi phục; chạy thử ghi 8 sự kiện | Chưa có test tự động mô phỏng trình duyệt đóng đột ngột |
| 31 | AI Error Classification Engine (E01–E20) | P0 | Đã kiểm thử | lqe-errors.js; validator, test và báo cáo dùng chung mã; mức độ, trạng thái, minh chứng, kiểm thử lại | — |
| 32 | AI Regression Testing Framework (≥500) | P1 | Đã kiểm thử | 582 test (100 ngữ pháp, 80 ngữ cảnh, 70 ý định, 130 Word Helper, 70 an toàn, 52 độ khó, 40 nhiều lượt, 40 API); mock: 582/582 PASS; held-out v1 55/55 (đã dùng để chỉnh); bộ độc lập v2 75 ca: 59/75; chế độ live có xác nhận và giới hạn ngân sách; V114.1: Trung tâm kiểm thử trong game đã gỡ, chạy bằng npm run regression | Live: NOT RUN (chưa có API key); 582/582 là trên bộ phát triển đã dùng để chỉnh luật |
| 33 | Before & After Comparison Engine | P1 | Đã triển khai | So sánh V113/V114 trên cùng tiêu chí từ phiên thật (phiên bản chọn trong Playtest) và từ bộ kiểm thử; hiển thị mẫu số, dữ liệu thiếu | Chưa có dữ liệu học sinh thật; chỉ có so sánh mock lớp xử lý phản hồi |
| 34 | Automatic Evidence Export | P1 | Đã kiểm thử | CSV (BOM UTF-8), JSON, XLSX, DOCX, PDF tạo trong trình duyệt; XLSX/DOCX mở được bằng Excel/Word thật; PDF kiểm tra cấu trúc xref | PDF là ảnh trang (để hiển thị đúng tiếng Việt), không chọn được chữ |
| 35 | Experimental Study Manager | P1 | Đã gỡ (dùng như V113) | Trang Quản lý nghiên cứu đã gỡ ở V114.1 theo yêu cầu; mã nghiên cứu/nhóm vẫn nhập được trong Trung tâm thử nghiệm | — |
| 36 | Integrated Student Feedback Survey | P1 | Đã kiểm thử | 10 câu Likert + 3 câu mở, bỏ qua được, không gắn phần thưởng; lưu ẩn danh, PII bị ẩn (chạy thử) | — |
| 37 | Research KPI Dashboard | P1 | Đã kiểm thử | Đủ chỉ số yêu cầu, công thức + tử số/mẫu số, không tính lượt chưa đánh giá; trung vị/P95/P99; chạy thử với dữ liệu phiên thật trong trình duyệt | — |
| 38 | AI Teacher Dashboard | P3 | Đã triển khai | PIN giáo viên (băm SHA-256), số liệu tổng hợp, kỹ năng cần hỗ trợ, lỗi phổ biến, nhập gói dữ liệu từ máy học sinh, không xếp hạng công khai | Không có máy chủ tài khoản; dữ liệu lớp gom bằng tệp xuất/nhập |
| 39 | Personalized Learning Path | P3 | Đã triển khai | path.js tính lại từ hồ sơ, sổ lỗi, từ cần ôn, tình huống đã xong | — |
| 40 | Contextual Word Helper 2.0 | P0 | Đã kiểm thử | /api/v114/word (nghĩa theo câu trước, nghĩa khác, từ loại, ví dụ, kết hợp, sắc thái, lỗi hay gặp, lưu từ); nhấp đúp từ trong lời NPC; ngoại tuyến: từ điển 417 mục, nhận diện từ loại + cụm cố định; 130/130 bộ phát triển, bộ độc lập v2 47/50 | Độ chính xác Claude thật chưa đo; ngoại tuyến vẫn sai một số cách dùng |
| 41 | Smart NPC Learning Memory | P3 | Một phần | NPC nhận mục tiêu học tập, kỹ năng yếu, từ cần ôn và bộ nhớ V113 (có thể tắt; tắt trong phiên thử nghiệm) | Chưa có kho nhớ học tập riêng theo từng NPC (ví dụ 'đang luyện thì quá khứ' gắn với NPC cụ thể) |
| 42 | Adaptive Hint System | P3 | Đã kiểm thử | 5 mức gợi ý, chỉ tăng khi học sinh yêu cầu hoặc nói 'I don't know'; số gợi ý dùng để phân biệt độc lập/có hỗ trợ | — |
| 43 | Multi-NPC Conversation | P3 | Đã triển khai | 2–4 NPC thật của bản đồ, /api/v114/multi kiểm định từng câu (danh tính, lặp, an toàn), không nói 2 lượt liên tiếp; gọi thử qua máy chủ mock | Chưa có test tự động |
| 44 | Learning Replay | P3 | Đã gỡ (dùng như V113) | Trang Xem lại hội thoại đã gỡ ở V114.1 theo yêu cầu (V113 cũng ẩn Replay talks) | — |
| 45 | AI Mistake Notebook | P3 | Đã triển khai | Tự ghi lỗi (trừ lỗi nhận diện), nhóm theo loại/tần suất/thời gian, đánh dấu đã hiểu/ôn lại/xoá | — |
| 46 | Weekly Learning Review | P3 | Đã gỡ (dùng như V113) | Trang Tổng kết tuần đã gỡ ở V114.1 theo yêu cầu | — |
| 47 | Scenario Generator | P3 | Đã triển khai | Sinh tình huống từ toà nhà/NPC thật đang tải + mục tiêu bản đồ; kiểm tra NPC, địa điểm, khả năng hoàn thành, an toàn, trình độ trước khi thêm | Chỉ có 5 mẫu chủ đề; chưa có test tự động |
| 48 | Accessible Learning Mode | P3 | Đã triển khai | Cỡ chữ, phụ đề mọi lời NPC, tốc độ giọng, tương phản, giảm chuyển động, bàn phím (phím Y, Esc, Tab), ưu tiên nhập liệu, thời gian chờ linh hoạt | Chưa kiểm định với trình đọc màn hình |
| 49 | Offline Learning Recovery | P3 | Đã kiểm thử | Mất AI → hội thoại soạn sẵn + câu tình huống ngoại tuyến + từ điển, ghi rõ 'không phải AI'; kiểm tra lại kết nối với backoff 5s→120s; 40 ca lỗi API PASS | — |
| 50 | Version Quality Gate | P3 | Đã gỡ (dùng như V113) | Trang Nghiệm thu trong game đã gỡ ở V114.1; bảng này vẫn có ở docs/PROGRESS_50.md | — |
