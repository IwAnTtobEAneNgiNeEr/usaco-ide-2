# Campaign 00 và bàn giao

Mở worktree usaco-ide-2-rebuild trên rebuild/integration. Đọc [trạng thái](STATUS.json), [báo cáo](BOOTSTRAP_REPORT.md), [kế hoạch](RECONSTRUCTION_PLAN.md), [AGENTS.md](../AGENTS.md) và [hướng dẫn môi trường](../docs/operations/development.md). Final closeout hiện là phạm vi được phép. Product reconstruction, TC-01 implementation và hướng ForgeTransfer chờ owner duyệt riêng.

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
node harness/scripts/probe-boundaries.cjs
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

Khi dispatch, chuyển nội dung bound contract chỉ đọc qua prompt, không cấp quyền đọc thư mục riêng. Controller nằm trên integration. Worker khởi đầu từ exact base của integration. Ghi nhận branch, base, SHA ứng viên và scope qua inspect từ cwd thực tế. Checkout cần sạch trước review. Không cài dependency hoặc lưu runtime trong worker worktree. Chạy app/compilers, nếu được phép, trong wrapper đã kiểm chứng với data, temp, process, port và profile riêng. Worker bàn giao source diff và base SHA. Orchestrator kiểm scope rồi stage/commit các đường dẫn được duyệt; chỉ orchestrator được sửa Git metadata. Worker không tự phê duyệt.

## Review và tích hợp

Verifier nộp attestation có bốn trường reviewer, candidate, accepted, notes cho orchestrator. Orchestrator kiểm tra độc lập nội dung trước khi lưu là TC-01.attestation.json trong thư mục riêng. Mỗi external check cần plan đã được orchestrator ký trước execution, log TAP thật và evidence cho exact candidate. Tên file dùng TC-01.<candidate>.<check> với đuôi .plan.json, .log, .evidence.json. Plan body chứa id, candidate, reviewer, command dạng argv, inventory, inventorySha256, expectedTests, format tap, environmentSha256, workerSession, reviewerSession, executor và invocationId. Evidence lặp đúng những trường đó và thêm status, exit, outputSha256, counts. Counts có tests, pass, fail, skipped, cancelled, todo. Command/inventory/môi trường phải được reviewer kiểm tra trước khi ký plan. Adapter chưa cung cấp TAP hoặc inventory được duyệt phải giữ BLOCKED. HMAC xác thực plan và receipt; việc log có thực thi đúng vẫn cần reviewer quan sát độc lập trong môi trường đã kiểm chứng.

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

## Lệnh mở công việc sau closeout

Sau khi owner cấp quyền Campaign 01 và mở khóa containment, chạy từ worktree integration.

~~~powershell
codex -C (Get-Location).Path "Đọc harness/START.md và harness/STATUS.json. Xác minh lại W0 và containment, kiểm tra owner đã duyệt product reconstruction, sau đó chỉ chuẩn bị TC-01 nếu mọi gate cần thiết đã mở."
~~~

## Security boundary và Engineering Journal

Từ closeout, worker chỉ sửa source trong assigned worktree. Git common directory thực tế và integration controller được cấu hình chỉ đọc. Khi chuyển máy hoặc vị trí repo, xác nhận lại hai đường dẫn tuyệt đối trong .codex/config.toml trước dispatch và chạy probe-boundaries. Probe dùng common directory synthetic tương đương để kiểm tra denied writes, không sửa ref thật. Không dùng profile này cho privileged Git operations. Orchestrator chạy Git từ control context đã biết, scope trước khi stage và commit. Private state bắt buộc ở vị trí đã deny trong config. Các quyền này bảo vệ shell children. Native tools hoặc phiên ngoài sandbox vẫn cần giới hạn riêng và không được coi đã cô lập.

Engineering Journal dùng object journal trong STATUS.json, key là event ID ổn định. Cập nhật cùng key khi có retry hoặc kết quả mới, không append event trùng. Mỗi event chỉ ghi decision, candidate/base, kết quả có số đếm, sanitized evidence reference và next action. Dùng BOOTSTRAP_REPORT.md cho diễn giải. Khi resume kiểm tra trạng thái Git thật trước khi dùng entry cũ. Không lưu transcript, token, key, hồ sơ hoặc dữ liệu runtime trong journal.

Mỗi checkpoint phải có review độc lập, exact candidate SHA và integrated checks trước khi cập nhật baseline. Publication cần owner duyệt ref và SHA cụ thể, rồi xác minh ls-remote và clone mới. Không suy ra readiness từ file cấu hình hoặc test bị skip. Cho tới khi tích hợp sản phẩm đầu tiên được kiểm chứng, chỉ một editing worker hoạt động. Electron là legacy tùy chọn.

## Resume sau Windows Sandbox setup

Owner đã duyệt setup Windows Sandbox và exact push của 706a3656ab1fa2ac3fdf9108509e531af846796d. Remote SHA đã khớp. Commit tài liệu sau checkpoint chỉ ghi tiến độ. Giữ candidate sản phẩm/test cố định tại SHA đã duyệt khi tạo checkout isolated.

Sau khi máy khởi động lại, mở lại chat này và worktree usaco-ide-2-rebuild. Chạy git status, git worktree list và git rev-parse HEAD, đọc Journal trong BOOTSTRAP_REPORT.md. Đối chiếu remote bằng git ls-remote origin refs/heads/rebuild/integration. Kết quả setup hệ thống nằm tại LOCALAPPDATA/USACO-IDE-Campaign00-2026-12-03/windows-sandbox-setup-706a3656ab1f/result-2.json. Kết quả cuối BLOCKED ở DISM_EDITION với admin token True, 0x80070005. Owner cần chạy DISM optional-feature trong phiên Administrator tương tác ngoài executor. Không chạy hoặc import artifact runtime như host command.

Xác nhận Containers-DisposableClientVM là Enabled và WindowsSandbox.exe hiện diện. Nếu cần reboot, báo owner lưu việc trước, chờ owner xác nhận sẵn sàng. Không dùng lịch reboot tự động. Nếu feature unavailable hoặc guest không khởi động, giữ Batch B BLOCKED, đề xuất Linux VM có disk guest giới hạn thay cho workaround full access.

Khởi động Windows Sandbox chỉ sau khi cấu hình network/clipboard/audio/video/printer/vGPU tắt, source mapping read-only và không map host user home/controller/private state. Runtime, temp, dữ liệu synthetic, browser profile ở guest. Harmless fixture phải chứng minh nguồn read-only, host canary không đọc được, network bị chặn, timeout/memory/process-tree/output riêng và giới hạn disk phù hợp trước C++ bất kỳ. Không coi Job Object hoặc MemoryInMB là đầy đủ filesystem/network isolation.

Sau gate PASS, tạo checkout/source inventory exact candidate, review lockfiles và dependencies. Cài từ lockfiles trong guest, dùng artifact/cache đã review khi network runtime tắt. Chạy frontend/backend/Judge tests, contained web app, asset HTTP/browser console, E2E và screenshot quan sát. Ghi command, môi trường, hash, exit và counts cho exact SHA. Mọi failure sản phẩm chỉ ghi backlog. Electron tùy chọn. Không mở TC-01 hoặc redesign.

Cập nhật Journal readable trong BOOTSTRAP_REPORT.md và trạng thái sau mỗi checkpoint. Commit chỉ tài liệu này khi có thay đổi. Mọi push commit mới cần owner approval riêng.

Owner command sau blocker servicing, chạy trong Windows PowerShell Administrator tương tác.

~~~powershell
Enable-WindowsOptionalFeature -FeatureName Containers-DisposableClientVM -All -Online -NoRestart
Get-WindowsOptionalFeature -Online -FeatureName Containers-DisposableClientVM
~~~

Nếu cần restart, owner lưu các công việc khác và xác nhận sẵn sàng trước. Current setup chưa bật feature và không có pending restart từ command của task. Không retry setup vô hạn từ cùng executor.

## Latest resume checkpoint after actual guest execution

Windows Sandbox has started successfully after the owner reboot. Do not repeat enable-feature setup because DISM query fails in the executor. Use the post-reboot Batch B Journal J13-J19 as current execution evidence. Both owned guest instances were terminated after results were exported.

Frozen application candidate remains 706a3656ab1fa2ac3fdf9108509e531af846796d. Frontend unit in the guest passed 239/239. Remaining hard memory, CPU, disk/export and per-job descendant cleanup gates are BLOCKED. No C++/backend/web server/browser E2E has run. Product implementation remains unauthorized.

Do not use the writable host output mapping for arbitrary untrusted jobs. Owner must select an execution environment with validated job resource/disk/export controls before those checks. The current request prohibits further harness expansion. Preserve sibling sandbox-batch-b-706a365-20261203 as evidence, read JSON/logs as data only, and never evaluate guest artifacts as host commands.

## Current workload decision

Use the workload matrix in BOOTSTRAP_REPORT.md. The prior blanket VM prerequisite is superseded. Reuse Windows Sandbox for reviewed deterministic tests and browser/UI smoke that does not invoke compiler, after their own dependency/profile preflight. Existing full Xưởng visual E2E invokes real execution and stays behind the applicable execution gate. Job Objects can enforce local resource boundaries, but do not create filesystem/network isolation. Untrusted C++ remains blocked on storage/export and job isolation. No VM provisioning or harness/product implementation is authorized by this reassessment.

## Bootstrap closed

Read Final bootstrap closure in BOOTSTRAP_REPORT.md before any next action. Remote checkpoint a1257d9848fc9343b0e4fcd501909250f4e7be4b is verified with successful CI. Available no-compile guest browser smoke ran and exported an observational screenshot; it recorded HTTP 400 for optional AI translate-ui with no key, so overall smoke is FAIL and must not be described as clean PASS.

Bootstrap work is closed. Await explicit approval of the product specification. Do not implement TC-01, reconstruct, provision VM or expand harness. Keep untrusted C++ blocked. Later local documentation commits are progress records, not authorization to push.
