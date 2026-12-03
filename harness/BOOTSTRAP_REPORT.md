# Báo cáo Campaign 00

**BOOTSTRAP_PARTIAL · LOCAL_ONLY** · 03/12/2026, Asia/Bangkok.

## Phạm vi và bảo toàn

Nguồn lịch sử frontend-latest-all tại 6af3ada657cff83d2cf9f4a3abe76d5f45f01766. Git origin đã đối chiếu với repository dự án. Báo cáo recovery và manifest 532 tệp ngày 02/12 xác nhận source tháng 9 vẫn thiếu. Mọi thay đổi ứng dụng trong commit baseline là bảy thay đổi tồn tại trước Campaign 00. Nhánh integration bắt đầu trên ancestry cục bộ.

Backup ở thư mục USACO-IDE-Campaign00-2026-12-03 dưới LOCALAPPDATA của chủ máy, ngoài repo và các worktree. Windows ACL thừa kế, owner trùng người dùng hiện tại, không thấy quyền Allow cấp cho Everyone, Authenticated Users hoặc Users ở thư mục đó. Backup gồm bundle đầy đủ ref, HEAD/index/refs/reflog sẵn có, URL origin, patch staged và unstaged qua Git ở chế độ binary, cùng source copy. Thư mục cache, dependency, runtime, hồ sơ và credential không được sao chép. Inventory ignored source thấy hai thư mục node_modules và không thấy source ứng dụng bị bỏ qua.

Khôi phục bằng clone bundle, checkout exact SHA, áp dụng patch và copy untracked. Git status khớp trạng thái gốc gồm 0 staged, 6 unstaged, 1 untracked. Đối chiếu lại bytes với bản sao để xử lý line ending của checkout. 532/532 SHA-256 trùng manifest recovery. SHA-256 của SHA256SUMS trong backup là e62ce565e52070ba205a45ee1d0957f885e54c698e7a6509e42a4dc0646718b1. Tệp restoration.json lưu kết quả. Bản thứ hai nên ở thiết bị hoặc kho mã hóa độc lập do owner duyệt. Backup hiện tại cùng ổ đĩa.

Commit bảo toàn bảy tệp là a8247e20d8894f956824adb5a6cbb2622706841e. Diff đã review, bytes trước khi stage trùng backup, và từng đường dẫn staged được đối chiếu với allowlist.

- backend/src/ai.js, backend/src/routes/ai.js, backend/src/settingsStore.js và backend/test/ai-fallback.test.js giữ fallback 429 và normalization đã có. Các phép mock chứng minh logic hẹp.
- frontend/src/features/moment.js giữ rail khi mở bài có AC trong lịch sử. Kiểm tra tĩnh phát hiện rail dùng verdict lịch sử khi Truth Core phân biệt historical và current. Ghi vào W0/W3 để xác minh bằng E2E. Đây là risk của baseline bảo toàn.
- desktop/package.json và desktop/package-lock.json giữ thay đổi format và dependency transitives. Electron chưa được smoke.

## Capability audit

| Hạng mục | Bằng chứng |
| --- | --- |
| Git, Node, npm, GCC | Git 2.52.0.windows.1, Node 24.17.0, npm 11.13.0, g++ 15.2.0 |
| Browser và Electron | Chrome 158.0.8127.38, Edge 158.0.4370.45, Electron 31.7.7 hiện diện. Chưa mở app |
| Codex và auth | CLI 0.173.0-alpha.4.1. Status báo ChatGPT login. CLI có app-server, exec, agents, sandbox và worktree. Model mặc định kế thừa subscription. Bundled catalog không xác nhận entitlement |
| Cấu hình project | PASS qua startup probe dùng Codex home tổng hợp, buộc load project layer. Workspace-write, on-request, shell network disabled, MXC, high reasoning, tối đa bốn child, V1 depth một |
| Agents và skills | 7 TOML đọc được, 4 skill được app-server nhận diện. Spawn từng named role trong cấu hình này NOT_RUN |
| Actual MXC | BLOCKED. RPC báo ready nhưng chạy echo vô hại trong profile trả native MXC is unavailable on this executor |
| Git hooks và CI | Không có hook repo active phát hiện qua core.hooksPath và thư mục hooks. CI tĩnh trên Ubuntu Node 24 |
| Phiên hiện tại | Công cụ desktop của phiên bootstrap có toàn quyền filesystem và không có approval gate. Profile project chưa được dùng cho shell của phiên này. Native dispatch dùng quyền phiên cha, quy tắc read-only trong prompt là chỉ dẫn |

Các profile phủ định một số đường dẫn credential đã biết. Profile workspace kế thừa quyền đọc ngoài workspace cho các đường dẫn khác. Bằng chứng quyền theo schema không thay cho thử thực thi. Phiên production worker vẫn bị chặn bởi MXC. Tài liệu hành vi Codex đã kiểm tra với [config](https://learn.chatgpt.com/docs/config-file/config-reference), [subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents) và [worktrees](https://learn.chatgpt.com/docs/environments/git-worktrees).

## Gate đã thực thi

| Gate | Trạng thái | Kết quả |
| --- | --- | --- |
| Manifest và restore | PASS | 532/532 |
| Checker repo baseline | PASS | 532 tệp, 361 cú pháp JavaScript, 14 JSON, 0 credential shape |
| Frontend unit | PASS | 239 pass, 0 fail, 0 skip từ npm test --prefix frontend trong clone restore |
| Backend AI fallback mock | PASS | 4 pass, 0 fail, 0 skip, data riêng, fetch mock |
| Agent-status unit | PASS | 6 pass, 0 fail, 0 skip |
| Harness fixture | PASS | 13 pass, 0 fail, 0 skip. Một lần đầu 10/11 do junction bị báo path mơ hồ; sửa đường xử lý Git directory entry và kiểm tra lại |
| Desktop child smoke | PASS | Worker thật đổi đúng counter.txt ở repo synthetic. 1 fail khi tái hiện, 1 pass sau sửa và 1 pass ở verifier độc lập. Candidate 68077de4f86dcc13792c17cc908df8ef1ea705e8, exact-SHA local integration và local bare ref trùng |
| Full compiler suite | BLOCKED | Wrapper MXC bắt buộc chưa có môi trường chạy đã xác minh |
| Browser E2E, screenshot, Electron run | BLOCKED | Cùng blocker containment. Không dùng profile cá nhân, screenshot tĩnh hay browser mock làm bằng chứng |
| Push, merge remote, fresh remote clone | NOT_RUN | Chưa có owner authorization |

Các test synthetic dùng Git thật, worktree thật và node:test. Tập ca gồm sai SHA, cycle, scope chồng, rename, file untracked, file ignore, junction, path traversal, lịch sử ngoài scope, flags che status, skip/fail, receipt sai hoặc stale, secret tổng hợp, remote SHA sai và lỗi chỉ xuất hiện khi ghép hai nhánh. Commit candidate và fixture được kiểm tra độc lập. Production CLI đã chạy validate/ready và probe. Luồng end-to-end có commit và tích hợp được chạy bằng các guard dùng chung trên fixture. Chưa chạy điều phối W1-A trên repo thật.

## Giới hạn và bàn giao

Receipt HMAC bảo vệ khỏi thay đổi sau khi ký với điều kiện private state chỉ do orchestrator nắm giữ. Verifier độc lập vẫn cần rà exact SHA, lệnh đã chạy, log, số đếm và môi trường trước khi chứng thực. Scope, inventory và bộ dò credential chỉ là kiểm tra định hướng, không cô lập process. Kiểm tra remote là đối chiếu ref và SHA, không cấp quyền push. Kế hoạch [reconstruction](RECONSTRUCTION_PLAN.md) ghi W0–W5 và provenance cho các tính năng. [START](START.md) ghi lệnh resume và định nghĩa trạng thái.

Backup, clone kiểm chứng và bằng chứng runtime riêng nằm ngoài Git. Commit harness chỉ thêm cấu hình, skill, tài liệu và công cụ, cùng một mục điều hướng AGENTS.md. Git history và bảy thay đổi ở checkout gốc giữ nguyên. Nếu cần quay lại baseline, mở worktree mới từ a8247e2 thay vì ghi đè worktree đang có. Không push, merge remote hay thay đổi GitHub settings.

Khuyến nghị sau khi owner phê duyệt. Giữ GitHub CI tĩnh đã có, bổ sung harness fixture độc lập trong job Node 24 không sử dụng secret. Chỉ đặt required check sau khi job chạy thật trên PR thử nghiệm. Bảo vệ main và nhánh release bằng pull request, required checks, chặn force-push và chặn xóa. Browser, Electron và fresh-clone cần chứng cứ từ máy chạy có containment phù hợp.

Thiết kế áp dụng checkpoint Git nhỏ và phản hồi có thể kiểm tra, dùng ràng buộc thực thi cho sai sót tái diễn. [OpenAI Harness Engineering](https://openai.com/index/harness-engineering/) · [Anthropic long-running harness](https://www.anthropic.com/research/effective-harnesses-for-long-running-agents) · [Lauren Tan](https://ai.engineer/code/2026/talks/lauren-tan)

## Campaign 00.1 · 03/12/2026

**Verdict BOOTSTRAP_PARTIAL, LOCAL_ONLY.** HEAD đầu đợt 18ffa810266f882137ee451fa2345c9c1cce02e5, baseline sản phẩm a8247e20d8894f956824adb5a6cbb2622706841e. Git worktree integration đầu đợt sạch. Hai commit đã được đối chiếu parent, danh sách toàn bộ path thay đổi và quét heuristic trên toàn lịch sử giới thiệu. Remote origin/rebuild/integration chưa hiện diện.

### Sandbox coding agent

Máy là Windows 10 Pro build 19045 x64, Codex CLI 0.173.0-alpha.4.1. Tài liệu chính thức nêu MXC được giới thiệu cho Windows 11 24H2/25H2 ở build 26100.9278/26200.9278. Một lần kiểm tra echo qua explicit MXC exit 1 với native MXC is unavailable on this executor. Elevated legacy được thử bằng profile campaign và lệnh echo exit 0. Cấu hình project đã chuyển sang windows.sandbox = elevated.

Canary dùng dữ liệu tổng hợp trên profile campaign và campaign-review. Workspace read/write của worker ALLOWED. Ghi sang thư mục controller ngoài workspace EPERM. Đọc và ghi canary controller EPERM. Đọc review.key EPERM. Reviewer đọc workspace ALLOWED, ghi workspace EPERM và đọc controller EPERM. Kết nối trực tiếp 1.1.1.1:443 EACCES. Bind 127.0.0.1 trên cổng động ALLOWED. Child node synthetic không còn tồn tại sau khi foreground thoát. Kết quả này chứng minh các đường đã thử, chưa chứng minh mọi path, proxy hoặc resource limit.

Probe Codex sau đổi cấu hình xác nhận project layer, 7 file role và 4 skill. Một smoke có giới hạn 8 giây bị timeout; tăng timeout lên 30 giây, chạy lại PASS. Lệnh elevated trực tiếp cũng exit 0. Phiên Codex ephemeral đầu tiên không spawn explorer vì thread store thiếu rollout. Phiên mới có state spawn được explorer, báo branch và SHA đúng. Phiên thứ hai spawn named verifier trong read-only session, kiểm tra độc lập đúng SHA và đúng bảy path baseline. Năm role còn lại chưa thử runtime.

### App và compiler

Frontend unit trên candidate integration trong elevated sandbox 239 PASS, 0 FAIL, 0 SKIP. Backend full suite, C++ Judge, browser E2E, Electron, asset response và screenshot vẫn BLOCKED. Elevated coding-agent sandbox chưa xác nhận giới hạn CPU/RAM/disk, data root, temp, port và profile cho app và compiler. Wrapper compiler theo tài liệu project chưa có trên máy. Không chạy C++ chưa tin cậy hoặc server.

### Thứ tự Campaign 01 và publication

Hợp đồng TC-01 đặt điều kiện mở Xưởng theo current full-suite AC trước W1-A. Luồng cần tái hiện là full AC → sửa source → STALE → reload/restart → Workshop eligibility. Backend và frontend phải thống nhất, origin direct-input vẫn hoạt động. TC-01 chưa thực thi vì gate compiler/browser chưa mở.

Candidate local chỉ công bố sau review SHA cuối, inventory source và scan toàn dải commit. Đích đề xuất là origin ref refs/heads/rebuild/integration. Chờ quyền push cụ thể từ owner. Sau quyền push cần git ls-remote bằng exact SHA, clone tươi vào thư mục độc lập, cài từ lockfile và chạy các check được containment hỗ trợ. Backup ngoài Git hiện cùng ổ đĩa; đề nghị bản thứ hai trên thiết bị hoặc kho mã hóa độc lập, loại private controller state và credential.

Nguồn compatibility và fallback: [Windows sandbox](https://learn.chatgpt.com/docs/windows/windows-sandbox). Hai báo cáo lỗi được đối chiếu như kịch bản cần thử, không suy thành nguyên nhân trên máy này: [#56333](https://github.com/openai/codex/issues/56333), [#61268](https://github.com/openai/codex/issues/61268).

## Campaign 01 initial analysis · 03/12/2026

W0 preservation gate reviewed against local history. Original checkout remains at 6af3ada with seven original changes byte-identical to its opening manifest. Integration includes those changes in a8247e2. Product files have no later modifications through candidate 4eb5d2c. Current elevated canaries prove coding-agent filesystem and network controls for the exact tested paths. Application and compiler containment remain unverified, so TC-01 runtime reproduction remains NOT_RUN.

TC-01 code analysis confirms a likely eligibility mismatch. applicationProjectStore reads historical meta.lastVerdict, while judgeState builds current eligibility using the current fingerprint and immutable attempts. The Workshop picker also includes historical lastVerdict and legacy solved status. This is a code-level risk, not a reproduced defect. The contract records source paths, negative evidence classes and direct-input preservation. W1-A remains behind the TC-01 review and integration dependency.

Remote publication attempt for the authorized candidate 4eb5d2c5709e3345599388fd807a28939412045f is waiting in Git Credential Manager. A concurrent authenticated ls-remote confirms refs/heads/rebuild/integration is absent. No remote SHA exists yet and no fresh remote clone was possible. Existing local bundle clone validated 560 tracked files and passed repository static checks, which does not satisfy remote-clone proof. Resume the waiting push only after the owner completes Git Credential Manager authentication in the active session. Do not substitute another credential source.

## Campaign 01 W0 and remote publication · 03/12/2026

Owner approved push of 4eb5d2c5709e3345599388fd807a28939412045f to origin/refs/heads/rebuild/integration. Push succeeded. git ls-remote returned that exact SHA.

Fresh remote clone: C:/Users/Dell/Documents/Codex/2026-11-28/clo/usaco-ide-2-rebuild-remote-2026-12-03. HEAD matched the remote SHA. Inventory contained 560 tracked paths, with 0 missing or extra paths. All 560 Git blobs matched candidate mode, object ID, SHA-256 and byte length. Twenty working-tree files had line-ending byte differences after checkout, while Git blob identities matched. Static repository check passed with 560 files, 365 JavaScript syntax checks, 21 JSON files and 0 detected credential shapes. The frontend suite ran in the elevated workspace sandbox and passed 239/239 with 0 failures, skips, cancellations or todo.

W0 preservation PASS. Seven preserved product changes match the preservation commit. The remote clone includes all tracked source and static assets. Static integrity confirms exact repository blobs. The frontend suite confirms the clone runs without local dependency installation. Application package installation, actual served CSS/JS/font response checks, browser screenshots, Electron and compiler remain blocked or not run because their application process containment gates have not been established.

TC-01 analysis remains code review only. Source edit, STALE projection, restart and Workshop eligibility still require isolated Judge execution and are NOT_RUN. W1-A is not bound or dispatched because its explicit dependency is TC-01 review and integration. Its base must be assigned only after that dependency advances the integration branch.
