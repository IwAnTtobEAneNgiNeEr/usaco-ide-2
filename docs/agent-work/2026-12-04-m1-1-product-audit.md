# Engineering Journal — M1.1 Product audit

**Ngày 04/12/2026 (Asia/Bangkok)** · **Base `ce00fb8ce8e9e9ccd0e7fce6a084027d8aadff97`** · **Nhánh `codex/m1-1-product-audit`**

Mục tiêu là ghi lại các khả năng thực, ownership, điểm gãy, phương án và quyết định cho owner. Brief M1.1 cho phép audit và commit tài liệu cục bộ. Bootstrap đã đóng. Product implementation, TC-01, bỏ feature, redesign, cloud và publish nằm ngoài phạm vi.

## Mốc và bằng chứng tiếp nối

| Checkpoint | Kết quả và nguồn |
| --- | --- |
| J00-PRESERVE, J01-REMOTE và J23-PUBLISH | Đối chiếu `a8247e2` với closure và live `a1257d9`. Checkout ban đầu có 0 staged/6 unstaged/1 untracked; 7/7 SHA-256 khớp bản preserve. Worktree audit riêng bắt đầu ở closure, worktree integration gốc sạch. |
| J20–J22 | Đối chiếu sanitized summary của guest `706a365`: 239/239 frontend và 7/7 backend deterministic/mocks. Giữ workload matrix và disk/export gate. |
| J24–J28 | Đối chiếu sanitized summary của smoke `a1257d9`: root và assets tải, một HTTP 400 không có key, tổng thể FAIL. Không dùng ảnh quan sát làm golden đã duyệt. |

Các mục Jxx là của [STATUS](../../harness/STATUS.json) và [Bootstrap Report](../../harness/BOOTSTRAP_REPORT.md). Sanity summaries `verified-summary.json` thuộc ba bộ bằng chứng riêng `sandbox-batch-b-706a365-20261203`, `sandbox-workload-reassessment-706a365` và `sandbox-browser-closeout-a1257d9`. Báo cáo recovery 02/12/2026 thuộc bộ riêng `usaco-ide-2-recovery-2026-12-02/RECOVERY.md`. Chỉ giữ đường dẫn tương đối và số liệu đã rà. Hồ sơ M1.1 tiếp nối journal bootstrap tại đây.

## Diễn tiến và các điểm đã đổi nhận định

| Thứ tự | Phát hiện, điểm chưa rõ hoặc quyết định đề xuất |
| --- | --- |
| Baseline | Tên thư mục mở ban đầu gần giống mốc tích hợp, nhưng HEAD khác nhau. Phân nguồn chính `ce00fb8`, baseline `a8247e2`, và đầu refs live. Không có recovery mới cho September. |
| So sánh PR | #4 vẫn thiếu patch lock. #17 có code tương tự một phần, nhưng current vẫn ghi bản dịch vào canonical và thiếu stale-response guard. Nhãn W0 trong bootstrap dễ bị nhầm với W0 của beta. |
| Truth Core và Xưởng | Backend Practice có projection current còn transfer dùng `lastVerdict`. Session phân tích có problem origin và input hash, project materialize từ seed. [P] Dùng provenance gắn attempt ở lát cắt trước khi quyết định chuyển code. |
| Lịch sử Applied Algorithms | Source July xác nhận backend từng tồn tại. Lát cắt `216e38d` xóa route/store, frontend/client vẫn còn ở current. [P] Hoãn phục hồi, ưu tiên một Xưởng đã có runtime path. |
| Workshop và tiến bộ | V1 Verify và v2 Checks/Evolve có quyền xác minh khác, và stale run vẫn là khả năng theo code. Journey thấy hoạt động Practice, chưa thấy link requirement evidence. [P] Hợp contract revision và đo transfer qua yêu cầu mới. |
| Khảo cổ bị giới hạn | Báo cáo 04/09 và 18/09 cùng UI/CSS/source tháng 9 thiếu. Không lặp dò archive/profile từ recovery cũ. Giữ đề xuất ownership tách khỏi claim historical parity. |
| Agent checks | CLI thử Wave A đầu dừng khi model chỉ thấy tên profile hiệu lực dạng managed. Đọc config hiệu lực xác nhận `campaign-review` là `:read-only`, network tắt, các đường dẫn bí mật bị deny, project layer active. Sandbox profile đọc đúng SHA. Lần dispatch đầu với full-history lỗi context của ephemeral parent; thử lại bằng prompt tự chứa theo vai trò. Wave A trả đủ Explorer, Architect, Frontend. Đối chiếu source trước khi bổ sung backend module thứ tư đã xóa, cancellation qua nhiều ESM instance và CTA còn handler vắng vào audit. |

Wave B khởi chạy đúng Systems, Workshop và Security. Orchestrator nhận hai phát hiện sơ bộ về capture source giữa các thao tác ghi và Checks có thể dùng run cũ. Phiên CLI chạm giới hạn sử dụng trước báo cáo đầy đủ. Hai đường code được đối chiếu trực tiếp trong [audit](../product/ARCHITECTURE-AUDIT.md). Phiên tiếp tục xác nhận HEAD các worktree và live remote còn đúng mốc trước khi thử verifier.

## Bàn giao và kiểm chứng

- Verifier đã hoàn tất rà soát độc lập bảy draft trên exact SHA, chỉ đọc. Áp dụng hiệu chỉnh về 19 route Applied Algorithms đã xóa, ba đường eligibility, cache phân tích, hệ quả stale Checks, sơ đồ runtime và compiler discovery. Verdict runtime giữ theo nguồn evidence cũ.
- `node scripts/verify-repository.cjs` với Node v24.17.0 **PASS** hai lần, 570 tệp, 366 kiểm tra cú pháp JS, 21 JSON, 0 lỗi và 0 credential-shape matches. Kiểm tra tĩnh có phạm vi heuristic. Không chạy suite ứng dụng trong M1.1.
- Kiểm 452 tệp thuộc `backend frontend desktop launcher data workspace scripts package.json`. SHA-256 manifest trước/sau khớp `37e8893a49c6b5b93e9d3ae4142d8f9ff9fe96acd28c2c1db086f7099deee7e1`. Manifest là UTF-8, mỗi dòng là SHA-256 lowercase của bytes trên đĩa, hai khoảng trắng, Git path và LF, theo thứ tự `git ls-files`.
- Phạm vi candidate là bảy file `docs/product/` liên kết ở đầu bộ audit và journal này. Commit cục bộ trên nhánh audit. Handoff kèm exact candidate SHA, staged-scope check và kết quả sau commit. Lần kiểm whitespace đầu báo dòng trắng cuối tệp mới. Chuẩn hóa LF và bỏ dòng thừa trước retry. Để rollback, review và revert commit tài liệu trên nhánh audit. Giữ worktree gốc và commit bảo toàn.
- Gate runtime chưa mở cho compiler/Judge hoặc full Xưởng E2E. Không có provider thật hay Electron run trong M1.1.
- Sau khi owner xem bộ audit, dừng ở M1.1 và chờ quyết định M1.2. Mọi push cần duyệt riêng exact SHA/ref.

[Bộ audit](../product/CURRENT-STATE.md) · [Quyết định owner](../product/OWNER-DECISIONS.md) · [Lộ trình dự thảo](../product/RECONSTRUCTION-ROADMAP-DRAFT.md)
