# Checkpoint controller và B3 — 2026-12-10

## Phạm vi và nguồn

Base `28455cad65bdedf9d9a9fc34ba95b8f630fc8d79` trong `rebuild/integration`. Remote đọc ngày 10/12 trả `a1257d9` cho nhánh integration; draft PR #24 vẫn trỏ tới `28455ca`. Nhánh local `codex/harness-checkpoints` giữ bản sửa harness để base B3 không đổi. Checkout `frontend-latest-all` còn sáu file tracked sửa và một file untracked có sẵn, ngoài phạm vi. Bootstrap, mobile, push/PR và các gate hệ thống không được mở trong phiên này.

- Handoff và fixture B3 có sẵn, cập nhật `28455ca` và `efeb098`, ghi các lần timeout, scope thiếu fixture, Sandbox logon thất bại và bằng chứng chỉ xem sau lần chạy.
- B3 tái sử dụng `applyStatic`, cache/epoch trong `frontend/src/i18n.js` và capability đã được server lọc mà `frontend/src/settings.js` nhận. Dựng trên B2 và regression missing-key `55a20bb`. Trước TC-01, đối chiếu code với [nghiên cứu reference đã có](../product/REFERENCE-IMPLEMENTATIONS.md) và gate trên contract.
- [Cursor /correct](https://github.com/cursor/plugins/tree/main/pstack/skills/correct) · [Cursor /no-prose](https://github.com/cursor/plugins/tree/main/pstack/skills/no-prose) · [OpenAI Harness Engineering](https://openai.com/index/harness-engineering/) · [Codex Cookbook](https://github.com/openai/openai-cookbook/blob/main/examples/codex/iterating-development-workflows-with-codex.md) · [Anthropic long-running harness](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents).

## Thay đổi và kiểm chứng

| Sai sót đã thấy | Cơ chế |
| --- | --- |
| Handoff phụ thuộc stage/commit thủ công. Các lần đổi base và scope làm hồ sơ cũ dễ được đọc như ứng viên hiện tại. | Controller kiểm scope/index, lưu checkpoint Git với expected HEAD, xác thực receipt riêng. `resume` phân biệt dirty, commit chưa ghi nhận, mất commit và stale base. Chỉ receipt integration có candidate trong ancestry mới mở phụ thuộc. |
| B3 từng được controller cho REVIEWED từ log đúng SHA nhưng thiếu quan sát độc lập. | Mỗi criterion cần xác nhận. Các check runtime cần plan và TAP cùng signed live-witness record ràng buộc check, invocation, reviewer, output hash. Kiểm tra lại tại integration. |
| Graph cũ chép metadata và cạnh vào alignment, bootstrap hướng dẫn trái với batch đã duyệt. | CI đọc graph qua cùng validator với controller. Scope và cạnh chỉ có trong contract. Tài liệu bootstrap tiếp tục làm hồ sơ lịch sử. |

Thử synthetic ban đầu 14 pass / 2 fail / 0 skip vì chưa có đường resume/checkpoint. Sau sửa, fixture mô phỏng ngắt sau staging và dùng child process thoát sau khi cập nhật Git ref, trước receipt. Regression cũng kiểm stale base, mất commit, staged/unstaged phân kỳ, secret heuristic trước staging, diff ròng rỗng, attestation thiếu criterion và evidence thiếu/live witness lệch invocation. Node 24.17.0, `node --test --test-concurrency=1 harness/tests/*.test.cjs` đạt 19 pass / 0 fail / 0 skip. `node scripts/verify-repository.cjs` PASS. Validator đọc 6 contract. Chỉ chạy synthetic Git/fixture và static trên host.

Tài liệu luôn cần giữ quyết định chính sách về quyền, identity của người review và containment. Byte count trước/sau của file Git và working byte tại checkout lần chỉnh: `AGENTS.md` 7715 → 7484, `harness/START.md` 15693 → 5435, roadmap 4309 → 4266, graph JSON 5389 → 173. Không có đánh giá ablation đa agent. Rationale về Judge và security vẫn ở tài liệu gốc.

## B3 thực tế

`resume` thấy `COMMIT_FOUND`. `checkpoint` xác thực và ghi receipt cho `64f1614478e34859ac0545ae531c048f644bdbd5`. Lần `resume` kế tiếp thấy `CHECKPOINT_UNVERIFIED` và `integrated: false`. Code B3 vẫn ở commit ứng viên đã có. Bốn file và SHA-256 blob trước → sau:

- `frontend/src/i18n.js` `3f33f66266d33a2cbc55c36706e6266b9a160d3d2c78f3c44f5ebbde4584d995` → `b8922b34850ef6056b3599104587995f2b7032be580589c2e354f772f2ff5dfb`
- `frontend/src/settings.js` `71d708dd8fa8c726e0d0bd771956510db535fa2e8d2b65f7dece327b6820faa9` → `9068fd07c0fb0a66468fd154eff7f2f20bed38f3628e64441411919d4c4c8d61`
- `frontend/test/statement-language-runtime.test.mjs` `a1f5daf59d2dfc144715740d9d9a1412e024e8fbb34e5d9e9e6a241db1d14a3f` → `36a6a2a45420c6b7ece05e0add907a73a92d675142544055b95df49a5817988b`
- `frontend/test/ui-translation-retry.test.mjs` `e6570322ee803ac5d203ec2ac60a942e7d88f5fcfa97e76a8357736027fa2e92` → `9af17a331872cae6c9ede6722ed57b7084bfa1e256bd2881f01b74fb8ceb759f`

Trước đây controller cần kiểm scope, stage, xem index, commit và kiểm SHA qua các bước riêng. Hai lệnh `resume` và `checkpoint` gom vòng lưu, với một lần `resume` bổ sung để kiểm phục hồi. Batch trước của cùng SHA dùng một Sandbox, xuất 297 frontend, 54 backend và 1 browser pass, 0 fail/skip. Thiếu live witness khiến cả ba gate runtime vẫn BLOCKED. Lần này `evidence` xác nhận 1 PASS static, 3 BLOCKED. Sandbox launch 0 vì host thiếu quan sát độc lập đã xác minh. Quy trình batch đã chuẩn bị qua một guest; output cũ giữ để đối chiếu, không tái dùng làm bằng chứng live.

Evidence ngoài Git: `%LOCALAPPDATA%/USACO-IDE-Campaign00-2026-12-03/B3.64f1614478e34859ac0545ae531c048f644bdbd5.checkpoint.json`, các log exact-SHA trước đó trong cùng state, và `%TEMP%/usaco-checkpoints-6d3937ae-ee26-4ab4-87e0-e0f1ae83187c/harness-final.txt`. Kịch bản witness ở `m12-b3-witness-64f1614/WITNESS.md`. Chạy script trong checkout harness đính kèm với contract `B3-28455ca.bound.json`.

## Tiếp tục và rollback

Sau khi có reviewer độc lập đã xác minh khả năng quan sát live, review input và ký plan mới, chạy một batch B3 và giữ từng log/exit riêng. Chỉ tích hợp khi mọi gate qua, sau đó mới bắt đầu TC-01 nếu Judge containment đủ. Giữ hai nhánh local độc lập trong lúc chờ. Nếu dừng dùng harness mới, tiếp tục từ checkout integration ở base đã nêu và giữ receipt/bằng chứng để đối chiếu. Nếu cần hoàn tác sau khi đã đưa bản sửa harness vào lịch sử đích, revert các commit harness đã review. Không có migration hoặc hành động ghi remote trong phiên này.
