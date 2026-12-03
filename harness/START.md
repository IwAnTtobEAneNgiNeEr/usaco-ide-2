# Campaign 00 và bàn giao

Mở worktree usaco-ide-2-rebuild trên rebuild/integration. Đọc [trạng thái](STATUS.json), [báo cáo](BOOTSTRAP_REPORT.md), [kế hoạch](RECONSTRUCTION_PLAN.md), [AGENTS.md](../AGENTS.md) và [hướng dẫn môi trường](../docs/operations/development.md). Bản tháng 9 vẫn thiếu source. Mục tiêu từ Campaign 01 là tái thiết theo yêu cầu đã duyệt với provenance riêng.

## Kiểm tra trước khi bắt đầu

Chạy từ worktree integration bằng PowerShell.

~~~powershell
node scripts/agent-status.cjs --details
node scripts/verify-repository.cjs
node --test harness/tests/guard.test.cjs
node harness/scripts/campaign.cjs validate
node harness/scripts/campaign.cjs ready
node harness/scripts/probe-codex.cjs
node harness/scripts/probe-codex.cjs --sandbox-smoke
~~~

Trên Windows 10 build 19045, MXC hiện BLOCKED. Profile elevated của Codex đã chạy lệnh thật và qua các canary đọc/ghi, network, review key và process cleanup. Điều này chưa xác nhận containment cho backend Judge, C++ hoặc browser/Electron. Các gate đó còn BLOCKED đến khi có wrapper và resource limit được chứng minh. Đọc [Codex subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents), [cấu hình](https://learn.chatgpt.com/docs/config-file/config-reference) và [worktrees](https://learn.chatgpt.com/docs/environments/git-worktrees).

## Checkpoint và dispatch sau khi owner cấp quyền

Một worker chỉnh sửa tại một thời điểm trong scheduler cục bộ. Cấu hình phiên giữ tối đa bốn child threads và depth một ở V1. Dành ít nhất 25% ngân sách cho verifier, giảm concurrency khi quota giảm và lưu checkpoint trước khi gián đoạn. Native role thừa hưởng quyền phiên cha. Với review cần giới hạn ghi, mở một phiên độc lập bằng profile campaign-review sau khi smoke pass. Với fallback, dùng hai phiên tách biệt gán worker và verifier, mỗi phiên đọc đúng prompt và role file. Cấu hình project cần được trust trong phiên Codex mới theo cơ chế client. Chỉ mở phiên khi đã xác nhận ChatGPT login và sandbox thực thi trên máy đó.

File review do orchestrator sở hữu. Không truyền key, thư mục riêng hoặc quyền ghi control plane cho worker. Nếu chạy phiên ngoài profile đã kiểm chứng, tính độc lập của signer không được bảo đảm.

~~~powershell
$controller = Join-Path (Get-Location).Path 'harness/scripts/campaign.cjs'
$state = Join-Path $env:LOCALAPPDATA 'USACO-IDE-Campaign00-2026-12-03'
# Khởi tạo một lần, bỏ qua nếu review.key đã có.
node $controller init-review $state
node $controller ready $state
$contract = Join-Path $state 'TC-01.bound.json'
node $controller bind TC-01 | Set-Content -LiteralPath $contract -Encoding utf8NoBOM
$worker = Join-Path (Split-Path (Get-Location).Path) 'usaco-harness-worktrees/tc-01'
node $controller prepare $contract $worker $state
Set-Location -LiteralPath $worker
node $controller inspect $contract $worker
~~~

Khi dispatch, chuyển nội dung bound contract chỉ đọc qua prompt, không cấp quyền đọc thư mục riêng. Controller nằm trên integration. Worker khởi đầu từ exact base của integration. Ghi nhận branch, base, SHA ứng viên và scope qua inspect từ cwd thực tế. Checkout cần sạch trước review. Không cài dependency hoặc lưu runtime trong worker worktree. Chạy app/compilers, nếu được phép, trong wrapper đã kiểm chứng với data, temp, process, port và profile riêng. Worker chỉ commit các đường dẫn được duyệt. Không tự phê duyệt.

## Review và tích hợp

Verifier nộp attestation có bốn trường reviewer, candidate, accepted, notes cho orchestrator. Orchestrator kiểm tra độc lập nội dung trước khi lưu là TC-01.attestation.json trong thư mục riêng. Các gate thực thi bên ngoài cần cặp TC-01.<candidate>.<check>.log và TC-01.<candidate>.<check>.evidence.json. JSON ghi id, candidate, reviewer, status, exit, outputSha256, command, environment. Verifier phải rà log, số test và điều kiện không skip trước khi ghi PASS. Hash ràng buộc bytes. Danh tính reviewer và nguồn gốc log vẫn phụ thuộc tách quyền và kiểm tra độc lập.

~~~powershell
# Từ cwd worker, sau khi dừng agent chỉnh sửa
node $controller inspect $contract $worker
node $controller review $contract $worker $state
Set-Location -LiteralPath (Split-Path (Split-Path $controller))
Set-Location -LiteralPath ..
node $controller integrate $contract $worker $state
node $controller ready $state
~~~

Review quét lịch sử mới và dấu hiệu secret, tự chạy checker tĩnh đã đối chiếu với baseline. Cần receipt kiểm tra độc lập cho frontend, backend, browser, Electron và fresh clone. Không chạy JS candidate trực tiếp từ controller. Tích hợp chỉ fast-forward từ exact HEAD và kiểm tra lại candidate. Checkpoint ký được ghi trước khi fast-forward, chỉ được tính hoàn tất khi commit thuộc ancestry integration. HMAC xác thực receipt do orchestrator ký. Nó không xác thực người chạy một log được nộp nếu quyền lưu file đã bị chia sẻ. Xác minh lại trạng thái thật sau mỗi lần resume. Giữ worktree và checkpoint cho tới khi owner xem xét. Sau lỗi lặp lại, ghi blocker và dừng retry.

Fixture synthetic kiểm tra cả hai nhánh riêng pass nhưng ghép lại fail. Controller chọn tích hợp nối tiếp để mỗi lần xác minh bao gồm thay đổi đã tích hợp trước đó. Nếu HEAD tiến, bind lại contract sau khi review lại và chọn branch/worktree mới phù hợp với lịch sử đã bảo toàn.

## Delivery

Các trạng thái bằng chứng theo thứ tự gồm IMPLEMENTED, TESTED, COMMITTED, REVIEWED, PUSHED, MERGED, REPRODUCED và DONE. Campaign 00 chỉ có LOCAL_ONLY. Chỉ owner duyệt hành động push cho chính xác remote và branch. Quét toàn dải commit, path, secret và dữ liệu riêng trước thao tác. Controller chỉ xác minh một ref đã được push. Không có lệnh đẩy do agent gọi tự động.

~~~powershell
# Sau khi owner duyệt push và thao tác đó thành công
$candidate = git rev-parse HEAD
node $controller verify-remote $candidate
~~~

Theo [skill tái lập release](../.agents/skills/release-reproduce/SKILL.md) để clone mới và đối chiếu exact SHA, lockfile, inventory, tải asset thực, CSS order và runtime. Dùng thực tế [skill visual](../.agents/skills/visual-regression/SKILL.md) trước khi owner duyệt golden. Trạng thái chưa có bằng chứng ghi FAIL, BLOCKED hoặc NOT_RUN tùy thực tế.

## Ưu tiên mới trước Campaign 01

[TC-01](tasks/TC-01.json) điều tra full AC → chỉnh source → STALE → reload/restart → quyền mở Xưởng. W1-A phụ thuộc TC-01. Trước khi chạy TC-01, xác minh containment của C++ Judge và browser cùng data root, temp, profile và port riêng. Nếu chưa có, giữ các check này BLOCKED và chưa dispatch product worker.

## Lệnh mở Campaign 01

Sau khi owner cấp quyền Campaign 01 và mở khóa containment, chạy từ worktree integration.

~~~powershell
codex -C (Get-Location).Path "Đọc harness/START.md và harness/STATUS.json. Xác minh lại W0 và containment, sau đó chỉ chuẩn bị W1-A nếu các gate mở."
~~~
