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
