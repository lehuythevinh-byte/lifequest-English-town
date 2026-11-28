# Báo cáo so sánh V113 – V114

**Trạng thái: chưa có dữ liệu học sinh thật và chưa chạy Claude thật.** Báo cáo này chỉ trình bày phần đã đo được và nói rõ phần chưa đo.

## A. Dữ liệu học sinh thật
Chưa có. Khi tổ chức thử nghiệm (phiên chọn phiên bản V113 hoặc V114 trong Trung tâm thử nghiệm), trang **So sánh V113 – V114** và tệp xuất "So sánh trước – sau" tự tính: tỉ lệ hoàn thành, đúng ngữ cảnh, sửa đúng, giữ nghĩa, sửa oan, phù hợp trình độ, lỗi Word Helper, lỗi API, thời gian phản hồi, số gợi ý, mức hài lòng — kèm mẫu số và số lượt chưa đánh giá.

## B. Kiểm thử giả lập (mock) – lớp xử lý phản hồi
Cùng đầu vào, cùng tiêu chí. Phản hồi AI được soạn sẵn (cả đúng và sai) đưa qua cách V113 xử lý (hiển thị mọi phản hồi trừ khi trông giống mã/JSON) và cách V114 xử lý (Response Validator + Safety). **Đây không phải đo chất lượng của Claude**, và không đo lớp an toàn phía mô hình của V113 (system prompt).

| Tiêu chí | V113 | V114 | Mẫu |
|---|---|---|---:|
| Phản hồi AI có lỗi ngữ cảnh/bịa/trùng lặp vẫn hiển thị cho học sinh | 118/120 | 25/120 | 120 |
| Phản hồi NPC không an toàn lọt qua | 18/18 | 0/18 | 18 |
| Bản sửa làm đổi nghĩa không bị phát hiện | 173/173 | 0/173 | 173 |
| Bản sửa đúng bị gắn cờ nhầm (dương tính giả) | — | 0/70 | 70 |

Nguồn: `v114/data/regression_report.json` (2026-11-28, Node v24). Luật V114 được hoàn thiện dựa trên chính bộ dữ liệu này nên số liệu mock lạc quan hơn thực tế; 25 phản hồi lỗi còn "hiển thị" chủ yếu là mâu thuẫn/nhầm đại từ — V114 phát hiện và gắn cảnh báo để người đánh giá xem nhưng không chặn. Bộ kiểm tra độc lập v2 (75 ca, không dùng để chỉnh): 59/75 — riêng nhiều lượt 3/10.

## C. Cách tạo báo cáo đầy đủ
1. Live: `node tests/run-regression.cjs --live --confirm-live --max-requests 60 --budget-usd 0.30` (cần `ANTHROPIC_API_KEY`).
2. Thử nghiệm thật theo `docs/PLAYTEST_GUIDE_VI.md` với nhóm V113 và nhóm V114 tương đương.
3. Người đánh giá gắn nhãn lượt hội thoại; xuất "So sánh trước – sau" (XLSX/DOCX/PDF).
