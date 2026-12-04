# M1.1 — Dự thảo lộ trình

**Source `ce00fb8ce8e9e9ccd0e7fce6a084027d8aadff97`**. Mốc dưới đây là [P]. `harness/TASK_GRAPH.json` hiện liệt kê TC-01, W1-A và W1-B, rồi W2–W5. Dự thảo nhóm theo rủi ro và hành trình đã thấy. STOP sau M1.1. Các mốc sản phẩm cần owner duyệt từng phạm vi.

| Mốc đề xuất | Phụ thuộc và bằng chứng chấp nhận |
| --- | --- |
| **M1.2 — quyết định sản phẩm** | Owner chọn D1–D6, định nghĩa transfer và tiêu chí pilot, xác nhận reference visual sẽ dùng. Ràng buộc backlog theo source thực, không lấy giả thuyết September làm starting implementation. |
| **M2 — Practice reliability** | Sau D6, xử lý canonical statement và consumer Truth Core theo từng thay đổi, đánh giá patch lock #4 độc lập. Ưu tiên contract eligibility tại TC-01 nếu được mở. Bằng chứng full AC → source/test edit → STALE → WA, CE reload/restart, candidate exclusion, Stop và import, current vs historical/legacy. Chạy nhóm tests và browser E2E trong containment workload đã qua gate. |
| **M3 — một lát cắt điều tra lỗi** | D1/D4 và attempt API ổn định. Từ CE hoặc WA với attempt đã lưu, đọc evidence/diff, xin hint tùy chọn, sửa và rerun. Tách smoke không compiler để đo UI và kiểm synthetic compute riêng. Chưa cần hợp nhất toàn bộ API hoặc khôi phục đồ họa. |
| **M4 — nối evidence vào một Xưởng** | D2/D3, Practice contract và runner gate. Một seed/arc được chọn. Storyboard tham chiếu → source learner → run → requirement fail/pass mới đúng revision → Evolve. Gate bảo toàn project cũ, bỏ trạng thái current khi source đổi và chặn replay cũ đổi requirement. Deliverable pilot là seed liên kết attempt nếu owner chọn D2. Chuyển code thực tế cần interface và kiểm chứng riêng. |
| **M5 — thử học tập và tinh giản UI** | M3/M4 cho dữ liệu. Nối đúng referent attempt/requirement vào gợi ý bước tiếp theo, chạy pilot synthetic rồi nghiên cứu được duyệt nếu cần. Đo tỷ lệ tìm được lỗi, hoàn tất yêu cầu mới và lượt quay lại. Owner quyết định đưa lại game/module/animation nào sau khi xem cost và usage. |
| **M6 — quyết định web delivery** | Theo D5 và bằng chứng M2–M5. Chứng minh consent/ownership, version/backup, operation contracts, từng gate cho compiler, AI và telemetry. Hosted Judge cần thiết kế và đánh giá độc lập về jobs/multi-user isolation. Giữ Express và frontend hiện có trong giai đoạn kiểm chứng. |

## Phần có thể chạy độc lập khi được giao

- Đối chiếu PR #4, chốt patch lock nhỏ và regression phụ thuộc. Trạng thái cần xác nhận trên SHA sau tích hợp.
- Rà test/fixtures statement cho #17. Các kiểm tra pure/mock có thể dùng gate deterministic hiện có; lifecycle browser vẫn cần profile synthetic và môi trường đã xác minh.
- Chụp inventory CSS, JS, fonts, responsive/keyboard và computed values theo exact SHA bằng workload no-compile. Dùng bằng chứng cho W1-B hoặc task UI đã duyệt.
- Viết acceptance scenarios cho provenance, requirement revision và tiến bộ. Đọc schema và samples tương thích trước khi làm migration. Giữ raw evidence trong vị trí riêng.

## Điều kiện thực thi

- Áp gate theo workload trong [Bootstrap J20–J28](../../harness/BOOTSTRAP_REPORT.md). Smoke khởi động đang **FAIL HTTP 400**. Không hạ ngưỡng chấp nhận để làm sạch baseline.
- E2E có compile và full Judge giữ **BLOCKED** đến khi storage/export boundary, per-job isolation và limits được chứng minh. Không dùng HTTP loopback, Job Object hay data root riêng làm bằng chứng đầy đủ.
- Static và deterministic là hai loại evidence riêng. CI static và mock không đủ để xác nhận lifecycle project, provider thật hay public readiness.
- Giữ app byte-preservation và rollback theo từng candidate; remote actions cần phê duyệt ref và SHA trước. [Development](../operations/development.md)
