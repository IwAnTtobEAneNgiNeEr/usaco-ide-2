# M1.1 — Kiến trúc, ownership và mức sẵn sàng web

**Source `ce00fb8ce8e9e9ccd0e7fce6a084027d8aadff97`**. Các chỉ số và nhận định [C] đến từ source. Các biên tương lai [P] là đề xuất theo nhu cầu đã thấy.

Tên tệp frontend rút gọn tính từ `frontend/src/` và tên module backend tính từ `backend/src/`.

## Sơ đồ hệ thống hiện hành

```mermaid
flowchart LR
  UI["index.html → main.js → app.state + bus"] --> API["api.js · JSON / stream / AbortSignal"]
  API --> EX["Express · server.js → routes"]
  EX --> P["Practice · ProblemStore + JudgeState"]
  EX --> X["Xưởng · ApplicationProjectStore"]
  EX --> L["Catalog · Progress · Arena"]
  EX --> A["AI · prompts / parser / provider"]
  P --> J["judgeService"]
  J --> CPP["runCpp → g++ / process"]
  X --> CPP
  P --> D["fileStore · data/ + workspace/"]
  X --> D
  L --> D
  A --> D
  A --> N["Provider ngoài app"]
  E["Launcher / Electron"] --> EX
```

| Biên | Ownership và điểm nối |
| --- | --- |
| Boot và frontend | [C] `frontend/index.html:10–56,688` tải vendor/style/entry. `main.js:54–355,1149–1299` sở hữu app, DOM registry, problem/dirty/navigation, health/settings, feature wiring và editor mount bất đồng bộ. `layout.js`, `features/workspaces.js`, `core/session-store.js` chia quyền layout, browser preference và restore. `activity-workspace.js` dùng cấu hình do Xưởng, Lab, Rush, CoreFill và derived modules cấp. |
| API và transport | [C] `api.js` gom fetch, error envelopes, abort, streams và clients Practice, AI, Xưởng, Arena. UI cũng dùng event bus và đặt callback trên app. Query-version khác nhau cho cùng module có thể tạo nhiều instance ESM, tách `aiControllers`/`aiListeners` và làm Cancel/activity indicator thiếu request (`api.js:4–45`). `api.js` được import bởi `main.js:3` với `v=3.0`, `statement.js` với URL không version và một số consumer dùng version khác. |
| Backend | [C] `backend/server.js:58–167,179–204` áp Host check, JSON 32 MiB, health, mount routers, static fallback và lỗi, rồi mở app/Companion. Asset thiếu có thể rơi vào HTML fallback 200, nên kiểm asset cần kèm content type/nội dung (`server.js:135–151`). Có router theo domain, nhưng `routes/ai.js` tự orchestration, cache và nhiều prompt flows. `routes/judge.js` vừa chấm/lưu evidence vừa gọi Arena. |
| Persistence | [C] `config.js:22–41` tính root chung cho settings, caches, Problems, Contests và Xưởng. `fileStore.js:15–23,60–98` có lock Map trong process và ghi atomic từng file. `problemStore` ghi code/tests/meta/history, `evidenceStore` giữ attempt riêng, `applicationProjectStore` ghi `workspace/xuong/sessions/<id>/session.json` và `projects/<id>/project.json` cùng files, runs, evidence theo project. Cập nhật nhiều file có thể hoàn tất một phần; lock local không điều phối nhiều process. `readProjectDocument:235–280` có nhánh ghi starter/layout vào source cũ trong đường GET. |
| Judge và Truth Core | [C] `judgeState.capture` lọc test oracle, dựng input + fingerprint. `judgeService.compileAndJudge` quản lý compile, comparator/checker, concurrency, TLE và stop. `runCpp.js:127–206,343–402,443–559` chạy g++, binary, timeout và cap. `judgeState.contract` ghép raw/legacy history để `verifiedArtifact` tính current/historical/stale. `problemStore.toSummary`, `routes/problems.js:211–215`, `routes/files.js:35–52`, `routes/verified-artifacts.js:15–26` và full Judge `nextAction` dùng projection. Library, statement và editor hiển thị kết quả theo contract. |
| Xưởng | [C] `routes/xuong.js:10–38` gọi store. `applicationAnalysis.js:44–74,256–319` cache theo origin, code, prompt và catalog, rồi normalize đề xuất. Key nhánh problem dùng problem ID và bỏ statement; cả hai nhánh bỏ target (`applicationAnalysis.js:44–55`). Input fingerprint của session giữ các trường này riêng. Seed/arc registry quyết định nội dung, `xuongRuntime.js:148–183,245–255` chạy scenario và kiểm run, `projectVerifier.js` là verifier theo đường Verify cũ. Scenario, Demo và Verify cũ gọi `runCpp` từ `xuongRuntime.js`, `projectDemoRunner.js` và `projectVerifier.js`. `features/xuong.js` tổ chức list, picker, reference, editor và preview. |
| AI providers | [C] `ai.js:52–310` xử lý OpenAI-compatible, streaming, model fallback/retry và redact lỗi. `adapters/openai-compatible.js:45–173` có đường transport/retry riêng được `registries.js:14–25` đăng ký cùng parser fenced Markdown và analysis registry. `routes/ai.js:298–312,387–389,567–631,638–827` giữ caches và chat; `routes/moment.js:129–254` và `applicationAnalysis` có cache riêng. Nhiều caller gọi thẳng `ai.chat`. |
| UI cascade và assets | [C] 24 CSS tracked tính cả vendor, 36 font `.woff/.woff2`, 20 link stylesheet hoạt động và 1 link comment trong HTML. `main.css`, `theme.css`, polish/refine/lux/forge và `modern-ui.css` cùng ảnh hưởng component. `.btn-primary` là ví dụ tại `main.css:202`, `lux.css:71–81`, `forge.css:73–78`, `modern-ui.css:86+`. Token trong `main.css:12` và `tokens.css:36`; Xưởng có style riêng nhưng kế thừa app shell. Font sheet còn `@import` Google Fonts bên cạnh font vendored (`frontend/vendor/fonts/fonts.css:1`). Cần computed style, resize và keyboard evidence trước đổi thứ tự. |

## Định lượng và điểm sở hữu bị chồng

[C] Đếm từ `git ls-files` tại mốc audit, dòng vật lý gồm comment/dòng trống, theo newline cuối, loại vendor và test directories; hai file `.mjs` trong `frontend/src` vẫn được tính. Import graph dùng regex với ES import một dòng và literal dynamic import; require dùng literal CommonJS kể cả lazy require. Edge là cặp nội bộ khác file theo path chuẩn hóa (bỏ query), dedupe theo source. Kết quả là inventory tái lập, có thể bỏ sót re-export hoặc import không literal.

| Cụm | Tệp | LOC | Cặp phụ thuộc |
| --- | ---: | ---: | ---: |
| `frontend/src/**/*.{js,mjs}` | 73 | 25.623 | 149 |
| `backend/server.js` + `backend/src/**/*.js` | 146 | 26.297 | 438 |

[C] `main.js` 1.299 dòng và 50 import, `ai.js` 2.586 dòng, `routes/ai.js` 959 dòng, `statement.js` 1.386 dòng, `moment.js` 1.192 dòng, `applicationProjectStore.js` 644 dòng và `statement-neon-canvas.js` 2.630 dòng. 526 lần xuất hiện literal `app.state` ở frontend là phạm vi kiểm tra owner, gồm cả read/write. 38 file dưới `backend/src/routes` gồm helper. Lượt quét graph phát hiện một đường vòng qua cạnh ngược `problemStore → judgeState → problemStore` (`problemStore.js:93`, `judgeState.js:6,24`). Lazy require hoãn vòng lặp, nhưng kết hợp read projection và repository khiến list kéo compiler identity và filesystem scan. Bảy module được tham chiếu qua nhiều query signature, gồm API, editor, problems và statement.

1. **Một hợp đồng, nhiều consumer lệch.** [C] `judgeState.contract` lấy fingerprint, nhưng `xuong.js:365–366` và `applicationProjectStore.js:154–173` dùng verdict/status cũ. `problemStore.recordRun:556–586` cập nhật `lastVerdict` cho cả scratch. `progress.js:164` và `skills.js:84–91` dùng tín hiệu legacy phù hợp cho lịch sử hoạt động hơn là xác nhận hiện hành.
2. **Boundary ghi source và capture rời nhau.** [C] `routes/judge.js:8–13,27–44` lưu code gửi lên trước rồi capture bằng lock riêng. [U] Hai yêu cầu xen kẽ hoặc autosave có thể đồng thời thay đổi file trước capture. Bằng chứng lưu snapshot đã chạy. Cần test để xác nhận snapshot có luôn là source mà requester gửi hay không.
3. **Hai trục verification Xưởng.** [C] `applicationProjectStore.js:472–505,537–622` duy trì `requirements/status` và `_v2Requirements/state`. `checks` đọc `runId` và stage, `verify` chạy suite riêng, `evolve` đọc v2. `checkRun` dùng kết quả lưu và thiếu so sánh run revision với source hiện tại. Evidence Checks lưu riêng không mang run ID hoặc source revision. Run pass cũ có thể phục hồi `met` sau save khi có fail ở revision khác, rồi qua điều kiện Evolve. `runProjectScenario` cache theo revision+scenario+control nhưng không gắn toolchain/settings trong cache key đã thấy. Cần regression trước khi hợp nhất.
4. **Trùng transport và parsing không đồng nghĩa trùng nghiệp vụ.** [C] `ai.js` và adapter đều có chat/retry; Coach/Moment/WA Review/Autopsy có model dữ liệu khác. Có thể gom timeout, redaction và response mapping. Duy trì quyền AI gợi ý và quyền checker kết luận ở hai biên.
5. **Code ứng viên ít hoặc hết consumer.** [C] `initVerdictRail` vẫn export và không được boot gọi; Moment tái dùng chips. `journey-neon.css` link comment. `derived-module.js` được init nhưng các API module đã mất từ `216e38d`. Phần legacy sau `return` dòng 377 gồm entry standalone cũ. Kiểm literal/dynamic refs và usage trước khi bỏ, đặc biệt `arena`/Lab dùng lỗi và rating chung.

[P] Tái dựng ý định September về boot rõ, owner của transport/feature client và style theo surface, với lát cắt đủ nhỏ để giữ tổng CSS order. Bus, policy và session envelope có ancestry thật ở `5a1565d` → `db45bac` (tháng 6), nên kiểm và tái dùng phần hiện có trước khi dựng orchestration mới. Đơn giản hóa bằng interface hẹp giữa Practice, evidence và Xưởng trước khi chia file. Tạm bỏ mục tiêu phục dựng layout, cây thư mục hay toàn bộ route theo tư liệu 04/09 và 18/09 còn thiếu. [Đối chiếu lịch sử](CURRENT-STATE.md)

## Web-first readiness

| Biên cần thiết | Hiện trạng và điều kiện |
| --- | --- |
| Storage và ownership | [C] ID/paths và lock dựa một root; Express Host guard/local listen chưa gắn principal với Problem, attempt, session, project, provider hay telemetry. [P] Xác định owner và version cho aggregate, adapter file và export/rollback giữ bytes cũ. Khi thiết kế public, mọi read/write cần ràng buộc ownership và kiểm tra nhất quán truy cập dữ liệu. |
| Execution và job lifecycle | [C] HTTP route đợi compiler và process local, temp/binary phụ thuộc OS. Judge, Run, SPJ, helper, Lab, Arena/contests và Xưởng cùng phải nằm trong inventory execution. `/api/health` có thể chạy dò compiler driver ở `server.js:80–87` và list/detail có thể dò identity qua `judgeState.capture`/`compilerIdentity.js:40+`. Disconnect Judge truyền `shouldStop`; Run không truyền tương đương. [P] Tách thông điệp immutable job/runtime result, cancellation và policy giới hạn khỏi HTTP. Gate public cần cách ly process/filesystem/network giữa jobs, quota CPU/RAM/time/disk/output, concurrency, export, abuse và recovery được đo. |
| AI, nội dung và provider | [C] Local settings cho key/model/base URL, server gửi source/statement/evidence theo feature. Hiện có redaction và schema checks chuyên biệt, cache/chat cục bộ và endpoint ảnh. [P] Một gateway cục bộ theo explicit capability, consent và phạm vi dữ liệu, policy egress, ngân sách, timeout, cache scope và retention. Duy trì provider tùy chọn cho Practice. |
| Browser và release | [C] Boot, backup/import, filesystem launcher và Electron có giả định local. Practice mở VS Code bằng `POST P/open-in-editor` (`routes/problems.js:235–258`, P là `/api/problems/:id`), một trách nhiệm gắn máy người dùng. Telemetry nghiên cứu có participant ID/event stream. [P] UI kiểu web có thể giữ Express và ES modules; dùng browser/runtime evidence theo workload, tách chế độ local/hosted và feature nào cần auth trước khi nhận submission public. Chưa có nhu cầu tách microservices đã được đo. |

Nguồn rủi ro workload và điều kiện tái chạy. [Threat model](../security/threat-model.md) · [Bootstrap J20–J28](../../harness/BOOTSTRAP_REPORT.md)
