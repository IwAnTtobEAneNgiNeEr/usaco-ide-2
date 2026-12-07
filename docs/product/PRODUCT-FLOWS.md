# M1.1 — Năm hành trình hiện có

**Source `ce00fb8ce8e9e9ccd0e7fce6a084027d8aadff97`**. Các bước sau là [C] trừ khi ghi khác. P là `/api/problems/:id`, X là `/api/xuong`. [Giới hạn runtime](CURRENT-STATE.md)

Tên tệp frontend rút gọn tính từ `frontend/src/` và tên module backend tính từ `backend/src/`.

## A. Practice

| Trigger → frontend | API → owner | State, contract, lỗi và phục hồi |
| --- | --- | --- |
| Chọn hàng bài, `problems.js:259–299` → `app.loadProblem` (`main.js:276–320`) | `GET P/workspace` → `routes/files.js:35–52` | Meta, canonical + language variants, source, IO, tests và selected ID. Workspace lỗi được báo; dữ liệu store vẫn có thể mở lại. Boot chính có fallback textarea (`main.js:1166–1172`); Activity Workspace khóa Run/Judge nếu CodeMirror không mount (`features/activity-workspace.js:636–656`). `loadProblem` gán state sau await và không thấy guard thứ tự chọn tại hàm này. [U] Chưa tái hiện chọn hai bài nhanh. Statement banner nhận `meta.truth` và dirty. |
| Gõ hoặc save, `editor.js:23–48,163–203` + CodeMirror | `PUT P/code` → `routes/files.js:15–32`, `problemStore.setFile` | Disk và textarea/CodeMirror giữ hai trạng thái source. Dirty làm mất tin cậy của badge trước save, refresh contract sau save. Save lỗi báo lại, giữ nội dung đang sửa. |
| Run → `runner.js:459–489` | `POST P/run` → `routes/judge.js:27–35`, `compileAndRun` | Scratch snapshot + stdout/stderr/diff. Scratch completion false. Click lần hai abort fetch. Run route không có `clientGone`/stop callback như Judge, nên cần phân biệt hủy chờ phía UI và process dừng. |
| Judge → `runner.js:490+` hoặc test card trong `testcases.js:231–266` | `POST P/judge` (có thể có `onlyTestId`) → `judgeState.capture`, `judgeService.compileAndJudge` | Trusted ordered tests và effective settings/checker/toolchain/file I/O vào fingerprint. Khi chưa có testcase nào, full Judge có thể dùng input/expected scratch làm test implicit `main` do user cung cấp (`judgeState.js:8–19`). Nếu chỉ có candidate thì yêu cầu review; candidate single 409; lỗi compile lưu CE. Stop của full Judge có `shouldStop` từ disconnect, không chứng minh mọi child process bị kill. Contest có đường chấm riêng. |
| Lịch sử, output và feedback → `renderHistory/showHistoryDetail` (`runner.js:288–349`) và bus `verdict` | `GET P/history`, `GET P/attempts`, `GET P/evidence/:evidenceId` → `routes/files.js:90–98`, `routes/verified-artifacts.js:21–26` | `evidenceStore.saveRunEvidence` giữ snapshot, compile, per-test, scope và fingerprint. Có thể restore source attempt vào editor. API chỉ đánh dấu current full AC khi fingerprint khớp. Lịch sử metadata có vai trò tương thích và có thể hiển thị ít hơn toàn bộ evidence khi chỉ dùng index cũ. |

[C] Vết gãy quan trọng khi chuyển ngôn ngữ. `i18n.js:201–226` có thể ghi bản dịch vào canonical; test mẫu có provenance về statement. Judge chỉ chấm các test còn trusted nên thay đổi nguồn mẫu có thể đổi eligibility. [U] Chưa chạy trình duyệt với import/reload để xác định tần suất. [PR #17 và giới hạn](CURRENT-STATE.md)

## B. Điều tra lỗi

| Trigger → frontend | API → owner | State, contract, lỗi và phục hồi |
| --- | --- | --- |
| CE, WA, TLE → `runner.js:74–178,288–349`, `moment.js:1017–1149` | Judge/Run và evidence endpoint → `routes/judge.js`, `evidenceStore` | CE có compile stderr và source, WA có expected/actual/diff, TLE có per-test evidence nếu run tạo được. Snapshot truy lại bằng history. Context UI có `app.state.lastJudge` và badge/unpersisted draft riêng. |
| Explain/hint, AI diagnose → Moment, `hints.js`, `mini-chat.js`, CE action tại `runner.js:418–456` | `POST P/moment-diagnose` SSE, `/api/ai/explain-error,hint,chat-stream` → AI route/diagnose cache | Có streaming, abort và fallback/error. `routes/moment.js:172–254` xây context và cache; key gồm code/test identity/input/verdict. Traces tại `routes/verified-artifacts.js:29–65` lấy evidence server bằng ID. Không đồng nhất provenance khi UI gửi context trực tiếp. |
| Nhiều WA, counterexample hoặc ôn lại → `wa-review.js:58–213`, `autopsy.js:103+`, `lab.js:236+`, `mistake-book.js` | `/api/ai/review-mistakes,auto-fix`, `P/autopsy`, `P/stress/stream`, `/api/stats/mistakes,review-queue` → diagnosis, stress/shrink, recorder | Auto-fix là đề xuất. Lab dùng reference/generator/validator và có localStorage, recency/runs tùy flow. Bug Cards lưu tag/evidence; Game Review dùng event timeline. Provider/runner thất bại có retry/triage theo từng overlay. |
| Học viên sửa → save → rerun | `PUT P/code`, `POST P/run` hoặc `POST P/judge` như A | WA Review guard đổi bài trước apply/rejudge. Lần sửa tạo attempt mới và projection mới, evidence cũ giữ lại. Không coi suy đoán AI hay một test Run là fix đã xác minh. |

[P] Một entry từ attempt ID gom evidence trước, thao tác debug sau. Không cần chạy Stress Lab để mở bản đồ lỗi hoặc đọc CE.

## C. Nối Practice sang Xưởng

| Trigger → frontend | API → owner | State, contract, lỗi và phục hồi |
| --- | --- | --- |
| Mở Xưởng hoặc bấm chip sau verdict | `journey.js:528,589–591,728` → `xuong.js:365–398,923–935`; Moment tái dùng `verdict-rail.js:61–62` | Chip nhận verdict AC của Judge và Moment còn có đường dựng chip từ AC lịch sử (`moment.js:1015–1026`). Picker nhận bài có `lastVerdict === "AC"` hoặc `status === "solved"`. Statement có truth riêng. Picker có thể nhận lịch sử hoặc scratch mà backend Truth Core không xác nhận hiện hành. Có trường hợp UI cho chọn nhưng backend 409. |
| Gửi problemId để phân tích | `POST X/analyze` → `applicationProjectStore.inputContext/createAnalysisSession:154–221`, `applicationAnalysis.analyzeInput:256–319` | Backend kiểm **`meta.lastVerdict === "AC"`**, đọc current saved code/statement, và ưu tiên `body.code/input` nếu request có. Sử dụng ref dạng `problem:<id>:verdict:AC`, origin ID/title và hash input trong session. Direct-input tách riêng. Pathway cần provider hoặc cache, lỗi hiển thị retry. Cache nhánh problem chưa gắn statement hoặc target (`applicationAnalysis.js:44–55`). |
| Chọn pathway và tạo bản của em → `xuong.js:412–459` | `POST X/sessions/:id/select` → `applicationProjectStore.selectPathway:337–399`, `applicationSeedRegistry.materializeSeed:200+` | Giữ lock session và trả instance cũ nếu đã tạo; từ chối pathway ngoài C++ với 422. Source project ghi từ `seed.files` và starter task. Manifest chứa pathway/brief/seed/requirement và session giữ projectId. Không thấy accepted attempt ID/fingerprint hay codeHash lưu trong manifest, hoặc bước sửa/chèn snapshot đã AC; input hash của session là dấu vết phân tích. |

**Kết luận C.** Phân tích có thể dùng lời giải để chọn kịch bản. Source khởi đầu của project đến từ seed. Đường kiểm eligibility và đường provenance đều cần quyết định. `lastVerdict` có thể tồn tại khi source/test đổi, được cập nhật từ scratch Run hoặc qua metadata (`problemStore.js:167,556–586`). Import cũng có thể giữ AC cũ trong metadata mà không tạo attempt fingerprint (`routes/import.js:47–73`). Ngược lại scratch thất bại có thể đổi chỉ mục dù full attempt còn khớp. [U] Chuỗi AC → edit → reload → mở Xưởng chưa được tái hiện trong runtime M1.1. [H] `harness/tasks/TC-01.json` đã nêu ca cốt lõi nhưng chưa cấp quyền triển khai.

## D. Workshop

| Trigger → frontend | API → owner | State, contract, lỗi và phục hồi |
| --- | --- | --- |
| Chọn project hoặc bước reference → `xuong.js:445–459,847–935` | `GET X/projects[/:id]`, `GET X/projects/:id/reference` → store/runtime | Hành vi tham chiếu có nhãn riêng. Project có editable file và requirement schema. GET có backfill starter/layout trên project cũ, list lọc manifest thiếu v2 requirements. |
| Sửa source → workspace adapter trong `xuong.js:465–746` | `PUT X/projects/:id/files/*` → `saveProjectFile:414–437` | Cần expected content hash, 409 stale khi đụng revision khác, từ chối file read-only. Reset trạng thái met của stage đang hoạt động, lịch sử evidence còn giữ. |
| Run → preview, replay, log (`xuong.js:752–778`) | `POST X/projects/:id/run`, `GET X/projects/:id/runs/:runId/replay` → `runProjectScenario/runScenario` | Run có sourceRevision, scenario, output/events hoặc CE/runtime/timeout. Recipe điều khiển preview, dùng cache theo revision/scenario/control. Reference vẫn đọc được khi run learner thất bại. |
| Checks/Verify → `xuong.js:779–798` cho Checks | `POST X/projects/:id/checks` và API `/verify` → `checkProjectRun:472–505`, `verifyProject:537–579` | Checks yêu cầu run đã có, stage từ scenario, pass sau fail ở revision khác mới cho state met. Verify chạy suite legacy, đặt `requirements/status`. Vết gãy [C] Checks chấp nhận run cũ cùng project mà không bắt `run.sourceRevision` khớp source hiện hành, trong khi save làm requirement stale. Một pass cũ có thể khôi phục `met` sau save nếu từng có fail ở revision khác, rồi thỏa Evolve. Evidence Checks lưu riêng thiếu run ID và source revision. [U] Chưa chạy hồi quy cho chuỗi này. |
| Evolve → `xuong.js:800–824` | `POST X/projects/:id/evolve` → `evolveProject:583–623` | Đòi `_v2Requirements` stage hiện tại met, 409 nếu thiếu. Dùng arc registered và starter task để mở stage. Catalog hết arc thì trả next action giữ bản đang chạy. Legacy Verify xanh không tự mở quyền Evolve. |

## E. Tiến bộ học tập

| Trigger → frontend | API → owner | State, contract, lỗi và phục hồi |
| --- | --- | --- |
| Home, Profile, skilltree, sau verdict → `journey.js:503–701`, `dashboard.js`, `skilltree.js` | `/api/progress`, `/api/stats[/skills,/mistakes,/review-queue]` → `progress.js`, `skills.js`, `studentModel.js`, `recorder.js` | XP/streak, tập luyện, rating, timeline và skill digest từ metadata/history/event; bộ đếm có tín hiệu legacy và conceptual heuristics. Dữ liệu thô ở từng bài + các JSON file, UI cần xử lý khi không có history. |
| Gợi ý hôm nay và quiz → `journey.js`, `flash-quiz.js`, `mistake-book.js` | `/api/planner/session,quiz`, `/api/recommendations/entry`, `PUT /api/recommendations/feedback/:itemId` → planner, catalog, smartContent | Recommendation trả tối đa 3, `autoOpen:false`; dùng track/catalog, rating/feedback và có policy không tự suy ra mastery. Recommendation algorithm-module yêu entry standalone, catalog hiện sinh từ problems. |
| Xưởng run/check/evolve → cập nhật UI project và telemetry | `/api/xuong`, `/api/telemetry/event` → `applicationProjectStore`, `telemetryStore` | Có Xưởng run và evidence riêng. `core/telemetry.js:34–36` gửi funnel events, các route progress/skills/entry đọc nguồn khác. Chưa thấy pathway từ trusted requirement revision vào skill assessment/next action chung. |

**Kết luận E.** AC xác nhận một suite tại fingerprint. Run ghi chương trình đã thực thi hoặc lỗi. Requirement verification kiểm một hành vi Xưởng. Năng lực học tập cần bằng chứng lặp lại hoặc áp dụng sang tình huống mới; Journey hiện là dấu hiệu hoạt động và gợi ý. [Đề xuất lát cắt](RECONSTRUCTION-ROADMAP-DRAFT.md)
