# Hướng dẫn tổ chức thử nghiệm LifeQuest V114 với học sinh thật

## 1. Chuẩn bị (trước buổi thử nghiệm)
1. Hoàn thành `docs/templates/consent_checklist_vi.md`: cho phép của nhà trường, phiếu đồng ý của phụ huynh, giải thích cho học sinh. Lưu giấy tờ ở trường, **không** nhập họ tên vào game.
2. Lập bảng mã ẩn danh (HS-01, HS-02…). Bảng đối chiếu mã ↔ tên (nếu cần) do giáo viên giữ riêng.
3. Máy chủ: chạy `Run_V114_Windows.cmd` (một máy làm máy chủ trong lớp, các máy khác mở `http://<IP máy chủ>:10000` sau khi đặt `HOST=0.0.0.0`) hoặc dùng Render. Đặt `ENABLE_PUBLIC_AI=1`, `ACCESS_CODE`, `DAILY_BUDGET_USD`.
4. Kiểm tra `/api/health` báo `ai_ready: true`. Kiểm tra micro trên Chrome/Edge, tai nghe có micro giúp giảm ồn.
5. Giáo viên tạo PIN (Trung tâm học tập → Dashboard giáo viên) và một nghiên cứu (Quản lý nghiên cứu → mã như `STUDY-8A`).

## 2. Quy trình đề xuất (15–30 học sinh, có thể ít hơn)
| Bước | Thời lượng gợi ý | Trong game |
|---|---|---|
| Đánh giá đầu vào | 10–12 phút | Thử thách Hội → "Bắt đầu (đầu vào)" |
| Làm quen game | 5 phút | Đi lại, mở hội thoại với 1 NPC |
| Luyện hội thoại NPC | 10 phút | Tình huống thực tế trên bản đồ được chọn |
| Luyện nói | 5–10 phút | Phòng luyện nói (nói đuổi, hỏi–đáp) |
| Word Helper | 3 phút | Nhấp đúp từ trong lời NPC |
| Thực hiện nhiệm vụ | 10 phút | Bộ nhiệm vụ đã chọn trong phiên |
| Đánh giá đầu ra | 10 phút | Thử thách Hội → "Làm bài đầu ra" |
| Khảo sát | 5 phút | Tự mở khi bấm "Kết thúc & khảo sát" |

## 3. Mỗi học sinh
1. Trung tâm thử nghiệm học sinh → tích 3 ô đồng ý (+ ô lưu văn bản nếu có đồng ý) → nhập mã HS, mã nghiên cứu, nhóm, trình độ, bản đồ, bộ nhiệm vụ, phương thức nhập, **phiên bản** (V114, hoặc V113 cho nhóm đối chứng), điều kiện (thiết bị, độ ồn).
2. Bắt đầu phiên. Học sinh có thể tạm dừng; nếu trình duyệt bị đóng, phiên được khôi phục.
3. Học sinh không muốn tham gia: bấm "Không tham gia" — vẫn chơi bình thường. Muốn rút: "Rút khỏi nghiên cứu" (xoá dữ liệu phiên).
4. Kết thúc → khảo sát (được bỏ qua câu bất kỳ, không có phần thưởng).

## 4. Nhóm đối chứng (nếu có)
- Dùng "Chia nhóm cân bằng" theo trình độ đầu vào; giữ thời lượng và độ khó nhiệm vụ như nhau; nhóm đối chứng chọn phiên bản **V113**.
- Trang Quản lý nghiên cứu cảnh báo khi hai nhóm chưa tương đương.

## 5. Sau buổi thử nghiệm
1. Nếu nhiều máy: mỗi máy → Dữ liệu của tôi → "Xuất gói dữ liệu học tập"; giáo viên nhập các tệp ở Dashboard giáo viên.
2. Người đánh giá mở **Đánh giá lỗi AI**: gắn nhãn từng lượt (đúng ngữ cảnh, sửa đúng, giữ nghĩa, sửa oan, hợp trình độ, mã E01–E20). Dashboard chỉ tính các lượt đã có nhãn.
3. Xử lý **Hàng đợi xem xét** (sự cố an toàn, báo cáo ⚑ của học sinh).
4. **Xuất minh chứng** (XLSX/DOCX/PDF/CSV/JSON) — mỗi tệp ghi nguồn dữ liệu, phiên bản, thời gian và trạng thái xác minh.

## 6. Nguyên tắc trung thực
- Không tạo số liệu hay phản hồi học sinh giả; không dùng máy chủ dev‑mock cho dữ liệu nghiên cứu.
- Báo cáo mẫu số, dữ liệu thiếu và giới hạn (mẫu nhỏ, không ngẫu nhiên, thời gian ngắn).
- Kết quả AI tự chấm không phải căn cứ duy nhất: luôn có người đánh giá.
