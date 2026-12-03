# Kế hoạch tái xây dựng USACO IDE 2.0

Campaign 00 chuẩn bị công cụ và bằng chứng. Chỉ mở Campaign 01 khi chủ dự án giao việc. Mỗi task thực thi phải xác nhận lại SHA tích hợp, worktree, điều kiện tiên quyết và phạm vi ghi trước khi bắt đầu.

## Nguồn gốc và lựa chọn W0

| Loại bằng chứng | Kết quả trên máy ngày 03/12/2026 | Cách dùng |
| --- | --- | --- |
| Cây Git hiện hành đã đọc | `frontend-latest-all` tại `6af3ada657cff83d2cf9f4a3abe76d5f45f01766`. Commit bảo toàn bảy thay đổi cục bộ `a8247e20d8894f956824adb5a6cbb2622706841e` trên `rebuild/integration` | Mốc duy nhất để mở task và tạo diff |
| Đo baseline có thực thi | Frontend 239 PASS. AI fallback 4 PASS với provider mock rõ ràng. Compiler, ứng dụng, browser và Electron chưa chạy | Số đo mới cần gắn với SHA. Kiểm tra runtime vẫn mở |
| Recovery tháng 9 | Báo cáo 02/12 và manifest 532 tệp ghi 0 tệp tháng 9 phục hồi được | Recovery BLOCKED. Giữ các mốc và hashes để kiểm tra nguồn mới nếu xuất hiện |
| Báo cáo triển khai lịch sử | `docs/HANDOVER.md` ghi lần thử Xưởng tháng 7 và số 825 backend, 210 frontend. `docs/XUONG-API-CONTRACT.md` mô tả hợp đồng C0 tháng 7 | Chọn đối chiếu cho các bề mặt và hành vi. Xác nhận lại bằng mã và test hiện hành |
| Đề xuất lịch sử và yêu cầu tái xây dựng | Tách boot/transport/feature client, quyền sở hữu CSS, Project Hub, Exercise Library, tên file Xưởng, responsive tabs và requirement evidence | Chốt phạm vi theo task. Chưa có provenance xác nhận toàn bộ đã được triển khai tháng 9 |

Cây hiện hành dùng `frontend/src/main.js` và `frontend/src/api.js`. Ba đường dẫn nhận diện source tháng 9, `frontend/src/app/main.js`, `frontend/src/shared/api.js` và `frontend/src/shared/api-clients/`, không hiện diện trong mốc baseline. Tránh suy ra trạng thái của các bề mặt tháng 9 từ tên module, số test hoặc tài liệu thiết kế.

**Quyết định W0 cần ghi lại trước khi chọn visual target.** Chủ dự án xác nhận các màn hình hiện hành nào sẽ giữ làm ảnh đối chiếu, bề mặt nào được phép thay đổi và ảnh tham chiếu nào được chấp nhận. Nếu thiếu ảnh hoặc source gốc, ghi phần chưa xác định. Mỗi baseline hình phải ghi SHA, trạng thái UI, fixture và môi trường chụp. Thay đổi dễ thấy như Project Hub hoặc Exercise Library cần mô tả hành vi và tiêu chí riêng trước khi mở task triển khai.

**Vấn đề review ưu tiên cao cho W0.** `backend/src/applicationProjectStore.js` đọc `problemStore.readMeta()` và so sánh `lastVerdict` khi mở Xưởng qua bài đã giải. `frontend/src/features/xuong.js` lọc bài theo `lastVerdict` hoặc `status === "solved"`. Đây là metadata hoặc projection lịch sử có thể khác quy tắc Truth Core về full-suite AC hiện hành. W0 phải ghi quyết định giữ baseline để tái hiện và sửa trong W3, hoặc ưu tiên một task Truth Core riêng trước các thay đổi UI phụ thuộc. Kiểm chứng AC → chỉnh sửa → STALE → thử mở Xưởng sau reload/restart. Giữ origin direct-input với hợp đồng riêng. Phát hiện hiện tại dựa trên đọc mã, chưa có kết quả E2E.

Nguồn trong repo gồm [Truth Core](../docs/security/truth-core.md), [feature map](../docs/agent-work/feature-map.md), [Xưởng contract](../docs/XUONG-API-CONTRACT.md), [handover lịch sử](../docs/HANDOVER.md) và [định hướng lịch sử](../docs/reference/legacy-product-direction.md).

## Bản đồ quyền sở hữu

| Bề mặt | Tệp đang chi phối | Ranh giới cần giữ |
| --- | --- | --- |
| Boot, shell, điều hướng | `frontend/index.html`, `frontend/src/main.js`, `frontend/src/layout.js`, `frontend/src/features/workspaces.js`, `frontend/src/features/activity-workspace.js` | Giữ lệnh điều hướng mới của người dùng khi restore bất đồng bộ. Chủ sở hữu Shell xử lý entrypoint và global state |
| Transport | `frontend/src/api.js`. Có HTTP/SSE helpers và direct stream fetch cho Gauntlet và AI chat | Một chủ sở hữu cho error shape, tín hiệu hủy, framing, URL và thời điểm fallback. Feature client sở hữu tham số và kết quả nghiệp vụ |
| CSS và asset | `frontend/index.html` điều khiển thứ tự. Cascade bắt đầu bằng fonts, `main.css`, `features.css`, `theme.css` rồi các lớp khác. `tokens.css`, `workspaces.css`, `modern-ui.css` được nạp muộn | `tokens.css` đã tồn tại. Ghi các token vẫn được khai báo ở lớp cũ và đo computed style. Giữ asset CodeMirror, KaTeX, Geist và JetBrains Mono trên checkout sạch |
| IDE, Settings và Coach | `frontend/src/{editor,editor-cm,problems,statement,runner,settings}.js`, `features/{moment,mini-chat}.js`, `hints.js`. Backend `routes/{ai,settings}.js`, `ai.js`, `settingsStore.js`, `secretRedaction.js`, `testGeneration.js` | Bảo toàn mã, câu lệnh Stop, dấu hiệu lỗi và lưu cài đặt. Khóa API contract trước khi tách client. Tác vụ Coach phối hợp với AI worker về hủy, 429 và giới hạn |
| Judge, persistence và Truth Core | `judgeService.js`, `judgeState.js`, `judgeFingerprint.js`, `truthModel.js`, `verifiedArtifact.js`, `problemStore.js` trong `backend/src` | Backend quyết định AC hiện hành từ attempt bất biến và fingerprint. Không tự tin cậy test do AI tạo. Giữ evidence cũ, cơ chế stale và khả năng đọc dữ liệu cũ |
| Xưởng và bằng chứng | `frontend/src/{features/xuong,features/xuong-preview,core/xuong-model,core/xuong-v2-model}.js`, `frontend/styles/xuong.css`. Backend `routes/xuong.js`, `applicationProjectStore.js`, `xuongRuntime.js`, `xuongScenarioRegistry.js`, `projectVerifier.js` | Current routes phân biệt reference, run, replay, checks, verify và evolve. Chỉ verifier hợp lệ tạo evidence. File sửa làm evidence cũ mất hiệu lực. Giữ red-before-green và revision nguồn trong từng bước |
| Electron và đóng gói | `desktop/main.js`, các manifest desktop và launcher. `backend/server.js` phục vụ frontend | Backend con, loopback, thư mục dữ liệu và profile do phiên sở hữu. Đối chiếu danh mục app assets và lockfiles từ gói mới trong môi trường cô lập |

Mục tiêu sản phẩm là `Problem → Full Judge AC → ForgeTransfer → Workshop → Run → Verify → Evolve`. ForgeTransfer là tên mốc giao tiếp dự kiến trong backlog. Đối chiếu luồng tích hợp hiện có với hợp đồng AC và Xưởng trước khi chọn ranh giới triển khai.

### 16 trách nhiệm, 7 lớp agent

| Lớp | Trách nhiệm |
| --- | --- |
| Explorer | 1. Kiểm kê source và tài sản. 2. Tìm phụ thuộc, test và rủi ro provenance |
| Architect | 3. Sở hữu hợp đồng và viết task. 4. Điều phối thứ tự phụ thuộc và phương án rollback |
| Frontend worker | 5. CSS, token và asset. 6. Shell và điều hướng. 7. IDE và CodeMirror. 8. Settings và Coach UI |
| Systems worker | 9. Backend và AI. 10. Judge và persistence. 11. Electron |
| Workshop worker | 12. Điều kiện mở Xưởng, lifecycle và ForgeTransfer. 13. Scenario, preview và evidence |
| Verifier | 14. Xem xét candidate độc lập và chạy check. 15. Tái lập cài đặt, browser/Electron và ảnh |
| Security reviewer | 16. Kiểm soát secrets, containment, ranh giới đường dẫn và quyền xuất bản |

## Waves và điều kiện thông qua

| Wave | Phụ thuộc | Đầu ra và gate |
| --- | --- | --- |
| W0 — Baseline | Campaign 00 | Xác nhận bản backup khôi phục đủ bảy thay đổi, baseline SHA, trạng thái các gate đã chạy và danh mục asset. Ghi quyết định về phạm vi visual và xử lý rủi ro Workshop/Truth Core. Nếu containment chưa có, ghi BLOCKED riêng cho compiler, browser và Electron. Giữ baseline cục bộ thay cho mọi lần lấy remote |
| W1 — Frontend/API và CSS | W0 | Chốt hợp đồng boot và transport trước khi chuyển client. Kiểm tra event điều hướng, URL, HTTP status, frame SSE, hủy, error shape và các entrypoint cũ. Inventory CSS/asset theo thứ tự nạp và xét computed style theo theme/viewport. Tích hợp nối tiếp khi cả hai task cần `index.html` |
| W2 — Shell, IDE, Settings và Coach | W1 | Chia quyền sở hữu shell, IDE và Settings/Coach theo đường dẫn. Bảo toàn resume, import, editor, Stop, lỗi 429/hủy và ngôn ngữ. Kiểm tra viewport hẹp/rộng và tab khi có dữ liệu rỗng, dữ liệu dài và lỗi. Sản phẩm UI mới cần tiêu chí W0 đã xác nhận |
| W3 — Workshop, AI, storage và Truth Core | W1, W2 | Chứng minh current full AC sau reload/restart, stale sau edit, CE tồn tại và AI candidate bị loại. Kiểm tra điều kiện mở Xưởng theo provenance, tên file thật, execution/user-source khác reference, requirement checks/evolve và evidence revision. Test 429, hủy và giới hạn generation với mock minh bạch và E2E thích hợp. Dùng dữ liệu giả và containment đã xác minh |
| W4 — Electron, E2E và hình ảnh | W2, W3 | Chạy browser và Electron thật với profile mới. Ghi OS/browser/Electron, fonts, viewport, theme, chế độ animation và seed. Xác nhận HTTP response asset, thứ tự CSS, gói desktop, tiến trình sở hữu và log lỗi. Chủ dự án duyệt golden trước khi dùng |
| W5 — Tích hợp, bảo mật và release tái lập | W4 | Tích hợp nối tiếp. Chạy gate trên kết quả gộp. Kiểm tra toàn bộ commit đưa vào và asset profile sạch. Khi có quyền publish, đối chiếu `git ls-remote` đúng ref và SHA, clone vào thư mục mới, cài từ lockfile, chạy lại gate và so danh mục. Nếu chưa publish, trạng thái chỉ LOCAL_ONLY |

### Hợp đồng mở wave đầu

W0 cần hai task có thể xem xét độc lập. Task bảo toàn xác nhận SHA, diff bảy tệp, hashes, tính độc lập của bản restore và inventory ignored/untracked. Task ghi nhận baseline lưu kết quả thực thi, trạng thái containment, danh mục CSS/JS/fonts và các quyết định W0 còn mở. Giữ workspace đã xác minh của Campaign 00 làm nguồn cho hai task. Một hợp đồng đã mất SHA base phải được cấp lại trước khi dispatch.

W1 chuẩn bị hợp đồng boot/transport và CSS inventory sau khi W0 được duyệt. Với boot/transport, khai báo chính xác đường dẫn cũ và đường dẫn định thêm cùng tệp test riêng. Với CSS, so thứ tự khai báo và computed values trước khi thay đổi. Khi hai hợp đồng cùng cần `index.html`, chọn một task sở hữu tệp và chốt thứ tự tích hợp. Các bước W2–W5 chờ SHA thực của dependency đã tích hợp.

## Gate hiện có và bằng chứng cần nối thêm

- Static và kiểm kê. Dùng `node scripts/verify-repository.cjs` và `node scripts/agent-status.cjs`. CI hiện có chạy static Node 24, không cung cấp bằng chứng runtime.
- Frontend unit. Dùng `npm test --prefix frontend` từ checkout riêng có fixture tracked `frontend/test/fixtures/xuong-preview-snapshots.json`. Tắt `UPDATE_PREVIEW_SNAPSHOTS`, kiểm tra fixture trước/sau và ghi số pass, fail, skip.
- Backend AI mock. Dùng `node --test backend/test/ai-fallback.test.js` với data root riêng. Ghi rõ phạm vi mock. Chạy suite compiler và server theo wrapper xác minh trong [development](../docs/operations/development.md).
- Browser và desktop. Dùng `frontend/test/e2e/xuong-visual-e2e.cjs` theo preflight hiện có. Xác nhận trải nghiệm trên candidate gốc và lưu ảnh ngoài cây source. Cài đặt và smoke desktop theo `desktop/package.json` sau khi xác minh điều kiện môi trường.
- Xác minh độc lập. Người review kiểm tra base, candidate SHA, patch và test. Điều kiện chấp nhận gồm bằng chứng thực thi đúng SHA, kết quả tích hợp và danh mục source. Bất kỳ thay đổi candidate nào cũng cần bằng chứng mới.
- An toàn release. Giữ CI static bắt buộc trên nhánh đích sau khi owner duyệt quyền chỉnh settings. Bổ sung gate harness/scope thử nghiệm trên synthetic repo trước khi mở gate compiler hoặc desktop. Cài từ lockfile bằng quy trình tái lập của release. Snapshot, log thô, profile, credential và dữ liệu runtime ở ngoài Git.

Từng task ghi PASS, FAIL, BLOCKED hoặc NOT_RUN cho mỗi kiểm tra. Kết thúc Campaign 00 dừng ở báo cáo harness. Các mục trên thuộc backlog đến khi chủ dự án mở chiến dịch kế tiếp.

## Ưu tiên Campaign 00.1

[TC-01](tasks/TC-01.json) là hợp đồng đầu tiên của Campaign 01. Backend và frontend phải kiểm tra điều kiện mở Xưởng từ full AC hiện hành sau khi source thay đổi và qua reload/restart. Giữ origin direct-input độc lập. W1-A chỉ bắt đầu sau TC-01 được review và tích hợp. Hợp đồng TC-01 được lập từ rà mã, chưa có tái hiện runtime do compiler containment còn BLOCKED.

## Final closeout overrides earlier authorization

Product reconstruction and TC-01 implementation are paused pending owner approval. ForgeTransfer is an unapproved historical proposal. Earlier wave tables are context for future planning. No product decision is approved by the harness. Electron is optional legacy delivery and does not block the local web development gate. Mandatory local web runtime and C++ containment checks remain BLOCKED until validated.
