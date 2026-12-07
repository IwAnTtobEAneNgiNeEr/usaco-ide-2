# M1.1 — Hiện trạng sản phẩm

**Ngày 04/12/2026 (Asia/Bangkok)** · **Source audit `ce00fb8ce8e9e9ccd0e7fce6a084027d8aadff97`** · Bootstrap **CLOSED / BOOTSTRAP_PARTIAL**. Phạm vi là đánh giá để owner quyết định M1.2.

[Danh mục](FEATURE-MATRIX.md) · [Kiến trúc](ARCHITECTURE-AUDIT.md) · [Hành trình](PRODUCT-FLOWS.md) · [Phương án](RECONSTRUCTION-OPTIONS.md) · [Quyết định](OWNER-DECISIONS.md) · [Lộ trình](RECONSTRUCTION-ROADMAP-DRAFT.md) · [Journal](../agent-work/2026-12-04-m1-1-product-audit.md)

## Đánh giá điều hành

[C] USACO IDE là ứng dụng luyện C++ chạy cục bộ, có editor, thư viện bài, bộ chấm lưu bằng chứng và một Xưởng theo kịch bản. Lợi thế có thể kiểm chứng bằng code là **quay lại lần chấm với đúng source và bằng chứng**, rồi dùng Xưởng để học cách sửa chương trình khi yêu cầu đổi. Luồng nối hai phần hiện chỉ phân tích lời giải và chọn seed. Điều kiện vào Xưởng lệch khỏi Truth Core và Applied Algorithms có UI gọi API vắng mặt. Các kết luận này đặt giới hạn cụ thể cho tuyên bố về ForgeTransfer và tiến bộ học tập. [Luồng C, D, E](PRODUCT-FLOWS.md)

[P] Dùng một hành trình ngắn để thử giá trị sản phẩm. Chọn bài → chấm → điều tra một lỗi bằng evidence → đạt AC hiện hành → mở một Xưởng có liên kết tới attempt → sửa source Xưởng → chứng minh yêu cầu mới bằng Checks → nhận một bước tiếp theo có lý do. Đặt web-first là ràng buộc thiết kế biên, còn public execution là quyết định có gate riêng. [Các phương án](RECONSTRUCTION-OPTIONS.md)

## Mốc Git và bảo toàn

| Mốc | Xác minh |
| --- | --- |
| Remote tại thời điểm audit | `git ls-remote --heads` trên origin đã cấu hình trả `main=216e38dd618f01661270f19b28ad84aac8bce2c4` và `rebuild/integration=a1257d9848fc9343b0e4fcd501909250f4e7be4b`. |
| Đóng bootstrap và source đọc | `rebuild/integration` cục bộ sạch tại `ce00fb8ce8e9e9ccd0e7fce6a084027d8aadff97`. Ba file harness tài liệu/trạng thái đổi sau remote. Worktree audit riêng bắt đầu ở đúng SHA này. |
| Preservation | `a8247e20d8894f956824adb5a6cbb2622706841e` là tổ tiên của closure. Diff trong backend, frontend, desktop, launcher, scripts, data, workspace và root package từ preservation tới closure rỗng. |
| Checkout ban đầu | `frontend-latest-all` ở `6af3ada657cff83d2cf9f4a3abe76d5f45f01766`. Có 0 staged, 6 unstaged, 1 untracked và 0 stash. Nội dung cả bảy file khớp SHA-256 với bản đã preserve trong worktree integration. Bản clone verification riêng vẫn ở `4eb5d2c5709e3345599388fd807a28939412045f`, khác live ref. |

## Mức bằng chứng

[R] Dành cho runtime của lần audit được quan sát trực tiếp. [C] Là kết quả đọc code hoặc cây Git tại SHA trên. [H] Là báo cáo, kiểm chứng runtime hoặc code của mốc cũ. [P] Là đề xuất. [U] Là thiếu chứng cứ hoặc đang bị chặn. Dẫn chiếu `file:dòng` và tên symbol mặc định dùng source audit, ngoại trừ hàng ghi SHA khác.

| Kiểm chứng | Kết quả và giới hạn |
| --- | --- |
| [H] CI remote và startup browser | Bootstrap J23–J28, mốc `a1257d9`. CI static run 47144191903 thành công. Summary được đối chiếu ghi root 200, 20 CSS / 77 script / 10 font, 0 JS exception và 1 fetch lỗi. Smoke tổng thể **FAIL**, `/api/ai/translate-ui` trả 400 khi thiếu key. Quan sát một màn hình, profile guest synthetic, không build source học viên. Health có thể dò compiler driver trong một môi trường đã cấu hình compiler. |
| [H] Guest deterministic | Summary mốc `706a3656ab1fa2ac3fdf9108509e531af846796d` ghi frontend 239 PASS / 0 FAIL / 0 SKIP. Hai file backend `truth-model.test.js` và `ai-fallback.test.js` ghi 7 PASS / 0 FAIL / 0 SKIP. Diff các đường dẫn ứng dụng và test đến mốc audit rỗng. Suite đã chạy ở SHA nêu trên. |
| [U] Runtime hành trình | M1.1 kiểm tra tĩnh và đọc bằng chứng bootstrap. Một số trường tổng quát trong STATUS và bảng cũ vẫn ghi BLOCKED; dùng kết quả J26 riêng cho smoke no-compile đã chạy. Full compiler/backend suite, Practice AC → edit → STALE → WA, CE sau restart, full Xưởng E2E, provider thật và Electron còn thiếu bằng chứng hiện hành. Gate untrusted C++ giữ BLOCKED theo J20–J28. |
| [C] Ai sở hữu lỗi startup | `frontend/src/main.js:1149–1228` gọi `initLanguage`. `frontend/src/i18n.js:62–159` quét DOM tiếng Anh, gọi dịch động và có retry; `api.js:415` gửi POST. `backend/src/routes/ai.js:154–167` kiểm key và trả 400 trước provider. Dịch UI và dịch statement có route và dữ liệu riêng. |

[Trạng thái bootstrap](../../harness/STATUS.json) · [Báo cáo bootstrap](../../harness/BOOTSTRAP_REPORT.md) · [Hợp đồng Truth Core](../security/truth-core.md)

## Khảo cổ và PR

| Giai đoạn | Kết luận |
| --- | --- |
| Tháng 7 đến tháng 8 | [H/C] `64cdfb0`, `56fed19`, `aeae707` và `bd73f8d` cung cấp source lịch sử thật của derived artifacts và module workspace. `216e38d` xóa `backend/src/routes/modules.js`, `derivedArtifactStore.js`, `standaloneModuleStore.js` và `moduleWorkspaceContract.js` và bỏ 10 handler derived cùng 9 handler module (kể cả mô phỏng Route Planner), đối chiếu `backend/src/routes/verified-artifacts.js` và `backend/src/routes/modules.js` ở parent của `216e38d`. Client còn sót gọi API sẽ gặp JSON 404 (`server.js:135–138`). Evidence và ba trace endpoint vẫn hiện diện. `docs/HANDOVER.md` ghi demo-first từng chạy canonical, đồng thời ghi lỗi envelope, trộn reference/run và thiếu mapping code AC → component. Đây là bằng chứng lịch sử theo handover. `docs/reference/legacy-product-direction.md` có cả đề xuất và prototype. |
| 04/09, 18/09 và thiết kế UI tháng 9 | [U] Git log của các refs và reflog kiểm tra không có commit ngày 25/08–30/09. Báo cáo recovery 02/12 đã kiểm 12 SHA thiếu và tìm được 0 file. Thiếu báo cáo structural ownership 04/09, báo cáo flow 18/09, source/layout workspace, CSS và biên bản verification tháng 9 đủ để đối chiếu. Các đường dẫn nhận diện `frontend/src/app/main.js`, `shared/api.js` và `shared/api-clients/` vắng mặt. Project Hub và Exercise Library kiểu tháng 9 chưa xác nhận. Có thể đánh giá ý tưởng phân quyền từ source hiện tại, còn parity chưa biết. |
| Tháng 10 | [C] `d995d98` và `59e7681` đưa evidence bất biến và chính sách local vào ancestry. Các nhánh PR #2, #3, #4, #17, #18, #19 cho thấy hơn một hướng tích hợp. Query GitHub theo ngày tìm thấy các PR này và #20–#22. Đọc live metadata thấy cả chín đều open; #3 và #4 đang thường, các PR còn lại là draft. Head #2, #3, #18 và #19 là tổ tiên của mốc audit; trạng thái open của PR vẫn giữ nguyên trên GitHub. |
| Tháng 11 | [C/H] `2c047cb` và `6af3ada` ghi playbook/feature map trên các nhánh khác nhau. `595e5d1` đưa cấu hình Xưởng E2E vào ancestry. [START](../agent-work/START.md) và [feature map](../agent-work/feature-map.md) phản ánh bối cảnh lúc viết. |
| Tháng 12 | [C/H] `a8247e2` bảo toàn bảy thay đổi. `a1257d9` khóa mốc remote và `ce00fb8` ghi kết quả browser FAIL. `harness/RECONSTRUCTION_PLAN.md` và `TASK_GRAPH.json` mô tả wave cũ. Quyền M1.1 lấy từ brief ngày 04/12. |

- **PR #4** [C/H] Đang open, head `a5ca3741f8f765dddca213c9305252aeb7d2c39e`, base `962f209`. Commit đổi transitive `proxy-addr` sang 2.0.8 và thêm `backend/test/proxy-addr-security.test.js`. Mốc audit vẫn khóa **2.0.7** ở `backend/package-lock.json:570–575` và thiếu regression của PR. PR báo 857/857 trên head của nó. Express trên mốc audit không bật trust proxy, nên báo cáo package và mức tiếp xúc của app cần được đánh giá riêng. [PR #4](https://github.com/IwAnTtobEAneNgiNeEr/usaco-ide-2/pull/4)
- **PR #17** [C/H] Đang open/draft, head `cb391716bdf7237f44e8d126d9e8f3b743148c36`, base `d8d6d2f` của #3. Mốc audit có file ngôn ngữ và patch metadata, nhưng `i18n.js:201–226` vẫn ghi bản dịch vào canonical `statement.md`. Diff cho thấy các guard của PR về late response, fenced samples, cập nhật canonical khi sửa nguồn và invalidation bản dịch vắng mặt. `problemStore.js:26–80,167–179` thiếu trường trong `defaultMeta`, cho dù route update có thể ghi. Hai file regression riêng của PR cũng vắng. PR báo 62 PASS trên head của nó, browser E2E chưa chạy. [PR #17](https://github.com/IwAnTtobEAneNgiNeEr/usaco-ide-2/pull/17)
- [C] Cả hai head nằm ngoài ancestry của mốc audit. Nhãn `w0: PASS` trong bootstrap đi cùng bảo toàn source, CI và provenance. W0 của PR #17 là một sửa lỗi sản phẩm riêng với tên trùng.
