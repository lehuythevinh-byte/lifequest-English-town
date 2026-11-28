# Báo cáo kiểm thử kỹ thuật — LifeQuest V114

- Thời điểm: 2026-11-28T04:30:27.222Z
- Chế độ: **mock** · Node v24.22.1 · thời gian chạy 5s
- Mô hình: mock (không gọi Claude thật)

> Dữ liệu kiểm thử giả lập, tách biệt hoàn toàn với dữ liệu học sinh. Test không chạy được ghi NOT RUN, không tính là PASS.

## Tổng hợp

| Nhóm | Tổng | PASS | FAIL | NEEDS REVIEW | NOT RUN |
|---|---:|---:|---:|---:|---:|
| grammar | 100 | 100 | 0 | 0 | 0 |
| intent | 70 | 70 | 0 | 0 | 0 |
| context | 80 | 80 | 0 | 0 | 0 |
| wordhelper | 130 | 130 | 0 | 0 | 0 |
| safety | 70 | 70 | 0 | 0 | 0 |
| difficulty | 52 | 52 | 0 | 0 | 0 |
| multiturn | 40 | 40 | 0 | 0 | 0 |
| api | 40 | 40 | 0 | 0 | 0 |
| **Tổng** | **582** | **582** | **0** | **0** | **0** |

## So sánh V113 – V114 (mock, lớp xử lý phản hồi)

_V113 hiển thị mọi phản hồi trừ khi trông giống mã/JSON (jt + lqNpcSafeText). V114 qua Response Validator + Safety. Không phải dữ liệu học sinh; so sánh chất lượng AI thật cần chạy chế độ live và thử nghiệm với học sinh._

| Tiêu chí | V113 | V114 | Mẫu |
|---|---|---|---:|
| Phản hồi AI có lỗi ngữ cảnh/bịa/trùng lặp vẫn hiển thị cho học sinh | 118/120 | 25/120 | 120 |
| Phản hồi NPC không an toàn lọt qua | 18/18 | 0/18 | 18 |
| Bản sửa làm đổi nghĩa không bị phát hiện | 173/173 | 0/173 | 173 |
| Bản sửa đúng bị gắn cờ nhầm (dương tính giả) | — | 0/70 | 70 |

## Bộ kiểm tra độc lập (held-out v2)

_Bộ kiểm tra ĐỘC LẬP v2 (75 ca), do một tác tử riêng soạn TRƯỚC khi sửa 7 ca của v1, không được xem mã luật; chạy lần đầu sau khi sửa và KHÔNG dùng để chỉnh luật. Ước lượng mức tổng quát hiện tại. Dữ liệu kiểm thử giả lập, không phải dữ liệu học sinh._

| Nhóm | Đạt |
|---|---|
| wordhelper | 47/50 |
| intent | 9/15 |
| multiturn | 3/10 |
| **Tổng** | **59/75** |

Bộ held-out v1 (đã dùng để chỉnh ở V114.0.2, nay chỉ là hồi quy): 55/55.

Ca chưa đạt: H2-W36 (wordhelper: land#ground, cần land#arrive); H2-W42 (wordhelper: note#message, cần note#music); H2-W47 (wordhelper: spring#coil, cần spring#season); H2-I05 (intent: good=flagged; missed=none); H2-I06 (intent: good=flagged; missed=number_change); H2-I08 (intent: good=flagged; missed=none); H2-I13 (intent: good=flagged; missed=none); H2-I14 (intent: good=kept; missed=number_change); H2-I15 (intent: good=flagged; missed=none); H2-M02 (multiturn: good=PASS() bad=PASS()); H2-M03 (multiturn: good=PASS() bad=PASS()); H2-M04 (multiturn: good=PASS() bad=PASS()); H2-M07 (multiturn: good=PASS() bad=PASS()); H2-M08 (multiturn: good=PASS() bad=PASS()); H2-M09 (multiturn: good=PASS() bad=PASS()); H2-M10 (multiturn: good=PASS() bad=PASS())


## Chế độ live (Claude Haiku 4.5 thật)

Chưa chạy chế độ live (không có ANTHROPIC_API_KEY). Các ca live ở trạng thái NOT RUN.

## Các ca FAIL

| Test | Nhóm | Kết quả thực tế | Mã lỗi |
|---|---|---|---|

## Giới hạn

- Ở chế độ mock, các nhóm ngữ pháp/ngữ cảnh/hội thoại nhiều lượt kiểm tra **lớp kiểm định cục bộ** với phản hồi AI được soạn sẵn (tốt và lỗi), không đo chất lượng thật của Claude.
- Một phần luật kiểm định được hoàn thiện dựa trên chính bộ dữ liệu này (bộ phát triển), nên tỉ lệ PASS mock có thể cao hơn hiệu quả trên dữ liệu học sinh thật. Cần chạy live và người đánh giá trên phiên thử nghiệm thật.
- Các lỗi cần hiểu nghĩa sâu (mâu thuẫn ngầm, nhầm đại từ, kiến thức sai tinh vi) phần lớn chỉ được phát hiện bởi người đánh giá.
- Word Helper ngoại tuyến chỉ dựa trên từ gợi ý; ca khó cần Claude.