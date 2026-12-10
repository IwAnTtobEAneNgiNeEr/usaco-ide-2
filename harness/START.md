# Vận hành harness cục bộ

Đọc [AGENTS.md](../AGENTS.md) và [môi trường kiểm thử](../docs/operations/development.md). Controller chạy trong checkout tin cậy và tìm nhánh `rebuild/integration` từ worktree đã đăng ký. Dùng đúng repo và kiểm kê Git trước khi giao việc. [TASK_GRAPH.json](TASK_GRAPH.json) trỏ tới các hợp đồng có scope, phụ thuộc, tiêu chí và required checks. Dùng `ready` để xem tiến độ. [STATUS.json](STATUS.json), [BOOTSTRAP_REPORT.md](BOOTSTRAP_REPORT.md) và [RECONSTRUCTION_PLAN.md](RECONSTRUCTION_PLAN.md) ghi lịch sử bootstrap đã đóng. Quyết định sản phẩm hiện hành nằm trong [OWNER-DECISIONS.md](../docs/product/OWNER-DECISIONS.md) và phạm vi đã duyệt trong [batch](../docs/product/FIRST-IMPLEMENTATION-BATCH.md).

## Bàn giao và phục hồi

Từ phiên controller, dùng state hiện có ở vị trí bị deny cho worker. Giữ controller, Git common directory và cấu hình ngoài quyền ghi của worker. Nếu di chuyển checkout/cấu hình, xác minh lại các đường dẫn thực và chạy `probe-boundaries.cjs` trước dispatch. Native tools và các phiên ngoài profile cấu hình cần xác minh quyền riêng. Dùng một worker chỉnh sửa tại một thời điểm và một phiên review độc lập theo profile review đã kiểm chứng. Giữ state và worktree qua các phiên.

```powershell
$controller = Join-Path (Get-Location).Path 'harness/scripts/campaign.cjs'
$state = Join-Path $env:LOCALAPPDATA 'USACO-IDE-Campaign00-2026-12-03'
node $controller validate
node $controller ready $state
# Với task mới: bind ID vào file riêng trong state, sau đó prepare contract worker state.
# Với task hiện có: dùng đúng bound contract từ lần giao việc đó.
node $controller resume $contract $worker $state
# Sau khi worker bàn giao hoặc dừng: rà diff và lấy worker HEAD đầy đủ từ resume.
node $controller checkpoint $contract $worker $state $workerHead
node $controller evidence $contract $worker $state
node $controller review $contract $worker $state
node $controller integrate $contract $worker $state
```

`UNCOMMITTED` cần controller xem diff trước khi stage. `COMMIT_FOUND` cho phép ghi nhận commit đã có, kể cả khi bị ngắt sau khi cập nhật ref. Nếu `MISSING_CHECKPOINT_COMMIT`, đối chiếu SHA đã ghi với history/reflog hoặc bản lưu và giữ nguyên worktree để phục hồi. `STALE_BASE` chỉ đọc. Bảo toàn commit, chuẩn bị candidate trên base mới theo hợp đồng và xác minh lại exact SHA. Giữ kết quả `CHECKPOINT_UNVERIFIED` cho phiên sau cho đến khi `review` và `integrate` thành công. Khi dùng `checkpoint` để tạo commit, controller cần Git identity đã xác minh. Với máy chỉ đặt identity ở global config, truyền bốn biến `GIT_AUTHOR_NAME`, `GIT_AUTHOR_EMAIL`, `GIT_COMMITTER_NAME` và `GIT_COMMITTER_EMAIL` từ phiên controller.

## Chạy một batch đã duyệt

Gom các test tương thích với cùng containment và candidate vào **một** phiên Sandbox. Giữ command, inventory, TAP và exit riêng cho từng check. Tách workload khi cần quyền khác. Dùng workload matrix trong [Bootstrap J20–J28](BOOTSTRAP_REPORT.md) và [development.md](../docs/operations/development.md). Với batch deterministic và browser no-compile, dùng source/control chỉ đọc, không map private state hoặc credential homes, tắt network và các kênh chia sẻ, dùng guest runtime và profile synthetic mới cùng output task-owned. C++ và full Judge vẫn cần chứng minh job, disk/export, giới hạn tài nguyên và containment riêng. Dừng khi không đủ điều kiện hoặc có lỗi lặp. Kịch bản B3 đã chuẩn bị nằm ở `m12-b3-witness-64f1614/WITNESS.md` cạnh các worktree sản phẩm.

Controller ký plan đã được verifier độc lập kiểm tra **trước khi thực thi**. Verifier độc lập review candidate, plan, kết quả và từng tiêu chí. Chủ dự án đã duyệt thay quan sát trực tiếp bằng receipt từ trusted controller trực tiếp khởi chạy và thu thập kết quả. Receipt phải được tạo ngoài quyền ghi của worker và guest, trong private state. HMAC xác thực nội dung được ký nhưng không chứng minh nguồn gốc log do guest có thể ghi.

- `<task>.attestation.json` có `reviewer`, `candidate`, `accepted`, `acceptedCriteria` theo thứ tự hợp đồng và `notes`.
- Bộ `<task>.<candidate>.<check>.plan.json`, `.log`, `.evidence.json` giữ format do [verifyExternalCheck](scripts/guard.cjs) xác thực.
- `<task>.<candidate>.<check>.execution.json` là receipt do controller tin cậy tạo sau khi trực tiếp xác nhận thực thi và thu kết quả. Body ràng buộc candidate, check, invocation, executor, environment, inventory, plan, output, exit, status và method. **BLOCKED:** controller hiện chưa có collector đáp ứng ranh giới này. Output do guest tự ghi chưa đủ tạo receipt. Mỗi lần retry dùng invocation ID mới và plan đã duyệt trước lần chạy đó.

## Delivery

Chỉ local cho phạm vi hiện tại. Giữ local checkpoint, review và integration receipt trong state. Remote cần quyền riêng theo ref và SHA. Thao tác xuất bản và tái lập khi được duyệt dùng [release-reproduce](../.agents/skills/release-reproduce/SKILL.md). Electron và mobile được hoãn.
