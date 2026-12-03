# Final harness closeout

Ngày 03/12/2026, Asia/Bangkok. **BOOTSTRAP_PARTIAL**. Product reconstruction và triển khai TC-01 chưa được phép. ForgeTransfer là đề xuất chưa được owner duyệt.

## Batch A và capability matrix

| Agent | Role loading và identity/handoff | Quyền đã kiểm tra |
| --- | --- | --- |
| explorer | PASS ở phiên mới trước closeout | Chỉ đọc trong smoke |
| verifier | PASS ở phiên mới trước closeout | Chỉ đọc, kiểm tra độc lập SHA và bảy path |
| architect | PASS, gọi một lần trong closeout | Chỉ đọc, báo invariant và identity |
| frontend | PASS, gọi một lần trong closeout | Smoke chỉ đọc, sửa synthetic chưa thử qua named role |
| systems | PASS, gọi một lần trong closeout | Smoke chỉ đọc, sửa synthetic chưa thử qua named role |
| workshop | PASS, gọi một lần trong closeout | Smoke chỉ đọc, sửa synthetic chưa thử qua named role |
| security | PASS, gọi một lần trong closeout | Kiểm tra độc lập trạng thái worktree |

Năm role còn lại chạy nối tiếp trên worktree integration, branch rebuild/integration, SHA e008332a4c8fcfc47d10b282f90020030d614d4b. Trong lúc smoke chỉ đọc, orchestrator chỉnh source harness. Security quan sát đúng worktree từ sạch sang có thay đổi, SHA không đổi. Kết quả này xác nhận role loading và handoff trong read-only session. Quyền sửa của từng named role chưa được kiểm tra riêng. Profile quyền thuộc phiên cha, không tự thay đổi theo tên role.

## Ranh giới bảo mật và regression

Profile coding-agent vẫn là elevated. Shared Git common directory thực tế ở usaco-ide-2-latest/.git và integration controller được cấu hình chỉ đọc. Trong worktree worker, harness, .codex, .agents, .github và AGENTS.md chỉ đọc. Credential homes và private state bị deny. Khi di chuyển checkout, bắt buộc đối chiếu lại đường dẫn và chạy canary trước dispatch.

Probe mới dùng repository/worktree tổng hợp và canary riêng. Lần đầu phát hiện metadataWrite ALLOWED. Sau khi áp dụng explicit readonly cho common directory tương đương, cả hai profile qua các phép thử. Worker đọc/ghi source ALLOWED. Ghi shared Git và controller EPERM. Đọc/ghi private credential/controller canary EPERM. Biến synthetic API key không được kế thừa. TCP external EACCES. Reviewer đọc source ALLOWED, ghi source EPERM. Thử write sử dụng nội dung sẵn có để tránh làm hỏng cả khi gate có lỗi. Không sửa protected refs thật.

Git mutation chuyển sang orchestrator. Worker bàn giao source diff và base SHA. Orchestrator kiểm tra scope, stage đúng path, commit và tích hợp nối tiếp. Native tools trong phiên ngoài sandbox vẫn có quyền riêng, nên không coi prompt readonly là một sandbox. Profile vẫn cho phép một số reads ngoài workspace theo mặc định :workspace. Kết quả canary chỉ áp dụng cho các ranh giới đã thử.

External check hiện yêu cầu plan được ký trước execution, exact candidate SHA, approved argv, inventory cùng digest, expected test count, environment digest, worker/reviewer session khác nhau, executor và invocation. Evidence phải khớp plan, log bytes, exit 0 và một footer TAP duy nhất với số pass bằng số tests, không fail/skip/cancel/todo. Adapter chưa có inventory hoặc TAP được duyệt giữ BLOCKED. Private state bị khóa vào đúng thư mục đã deny. HMAC xác nhận tính nguyên vẹn sau phê duyệt. Sự thật của một log vẫn cần reviewer độc lập quan sát và kiểm tra.

Regression synthetic đạt 14/14, 0 fail, 0 skip. Bao phủ scope/history, Windows paths và junction, metadata ẩn trong index, secret tổng hợp, evidence giả/stale, command/inventory/environment/session sai, log thiếu/summary trùng và hai nhánh pass riêng nhưng fail khi ghép. Kiểm tra sandbox native qua probe-codex PASS. Independent security reviewer đọc lại code/config và chấp nhận phạm vi hardening. Bằng chứng exact final SHA được ghi ở thư mục evidence riêng sau commit.

## Git governance và CI

Remote checkpoint đã xác minh là 4eb5d2c5709e3345599388fd807a28939412045f trên origin/refs/heads/rebuild/integration. GitHub branch endpoint báo main protected và rebuild/integration unprotected. Chi tiết protection chưa đọc được vì GitHub CLI và protection REST trả HTTP 401. Không suy trạng thái chi tiết từ tài liệu cũ.

Workflow tại checkpoint remote có push run completed/success cho Repository static checks. Candidate local bổ sung synthetic harness regression trong cùng job static. Vẫn contents: read, pinned official actions, persist-credentials false, job timeout 6 phút, không cài dependencies, không secret và không pull_request_target. PR code chạy trên runner GitHub với quyền read. Job mới đã có trong candidate 706a3656ab1fa2ac3fdf9108509e531af846796d được push sau approval. GitHub Actions API xác nhận Repository static checks cho exact SHA này completed/success, event push.

Owner cần duyệt settings sau khi new static job chạy thành công trên PR thử nghiệm. Payload đề xuất cho cả main và rebuild/integration nằm dưới đây. Bắt buộc PR, một approval độc lập, stale approvals invalidated, resolve conversations, admin enforcement, required static check, chặn force-push và xóa. Check integration/context phải được đối chiếu với run thật trước khi apply.

~~~json
{
  "required_status_checks": {"strict": true, "contexts": ["static"]},
  "enforce_admins": true,
  "required_pull_request_reviews": {
    "dismiss_stale_reviews": true,
    "require_code_owner_reviews": false,
    "required_approving_review_count": 1
  },
  "restrictions": null,
  "required_conversation_resolution": true,
  "allow_force_pushes": false,
  "allow_deletions": false
}
~~~

Đây là đề xuất review, chưa áp dụng settings và chưa được xác nhận quyền owner có thể thực hiện trên repository. Scope approval trước chỉ cho phép push exact checkpoint cũ.

## Batch B và trạng thái runtime

| Lớp kiểm tra | Trạng thái và bằng chứng |
| --- | --- |
| Coding-agent sandbox | PASS trong phạm vi canary elevated ở trên |
| App development/test isolation | BLOCKED, chưa có môi trường guest được xác minh |
| Untrusted C++ containment | BLOCKED, chưa có kiểm chứng CPU/RAM/time/output/disk và filesystem/network cho job |
| Future public hosted Judge | NOT_RUN, ngoài phạm vi |
| Full backend/compiler tests | BLOCKED |
| App HTTP, CSS/JS/fonts response và console | BLOCKED |
| Browser E2E và screenshots quan sát | BLOCKED |
| Electron | NOT_RUN, legacy tùy chọn |
| Frontend unit từ remote clone trước closeout | PASS 239/239, không fail/skip |
| Repository static của candidate harness | Kiểm tra trên exact final candidate trước bàn giao |

Máy Windows 10 Pro build 19045, RAM 7.9 GiB. CPU báo virtualization firmware, VM monitor và SLAT True. WindowsSandbox.exe, Docker, VirtualBox và VMware CLI không hiện diện ở các vị trí tiêu chuẩn. Không thấy service VM được truy vấn. Query optional features không thực hiện được từ executor hiện tại, không thay đổi hệ thống. WSL trước đó chỉ trả help/error khi liệt kê distro. Không có guest đang sẵn sàng để chạy app hoặc compiler. MXC không được retry.

Windows Sandbox là lựa chọn nhỏ nhất phù hợp với các khả năng đã phát hiện. Cần owner duyệt enable optional feature và restart nếu Windows yêu cầu. Lệnh hệ thống được đề xuất, chưa chạy, là PowerShell Administrator với Enable-WindowsOptionalFeature -FeatureName Containers-DisposableClientVM -All -Online. Sau khi setup cần xác minh guest khởi động, source host read-only, network/clipboard/device sharing tắt, runtime/temp/data/browser profiles chỉ ở guest, job/process tree termination và resource limits phù hợp. Chỉ cấu hình MemoryInMB không đủ giới hạn disk/CPU cho từng submission. Source và dependencies phải được review/hash rồi chuyển qua mapping chỉ đọc. Output export phải ở vùng owned, không được thực thi như host command.

Nếu Windows Sandbox không khởi động, chọn một Linux VM dùng đĩa guest giới hạn, network tắt, source mapping read-only và reset runtime giữa job. Cài hypervisor hay sửa permissions cần owner approval riêng. Không thay đổi hệ thống trong closeout này. Mỗi gate runtime còn thiếu giữ BLOCKED.

Tham khảo [Microsoft Windows Sandbox install](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-install), [WSB configuration](https://learn.microsoft.com/en-us/windows/security/application-security/application-isolation/windows-sandbox/windows-sandbox-configure-using-wsb-file) và [Codex permissions](https://learn.chatgpt.com/docs/permissions).

## Preservation và Engineering Journal

Nguồn gốc ban đầu 6af3ada657cff83d2cf9f4a3abe76d5f45f01766. Commit a8247e20d8894f956824adb5a6cbb2622706841e bảo toàn đúng bảy thay đổi sản phẩm. Backup đã clone/restore với 532/532 hash khớp. SHA256SUMS backup có hash e62ce565e52070ba205a45ee1d0957f885e54c698e7a6509e42a4dc0646718b1. Bản source, bundle, patch staged/unstaged và metadata nằm ngoài Git tại LOCALAPPDATA/USACO-IDE-Campaign00-2026-12-03.

Fresh remote clone checkpoint 4eb5d2c có đủ 560 Git blobs, 0 missing/extra/mismatch, 24 CSS và 36 fonts. Hai mươi working-tree files khác line ending nhưng blob SHA-256 khớp. Chỉ static inventory được chứng minh; asset response từ web server vẫn BLOCKED. Runtime/compiler chứa dữ liệu không được đưa vào Git. Original worktree và bảy thay đổi được giữ nguyên.

Journal nằm trong object journal của STATUS.json, key J00–J07 là stable event IDs. Cập nhật cùng ID thay thế kết quả cũ, tránh event trùng. Mỗi entry có kết quả, SHA khi áp dụng, và next action. Journal ghi backup/remote, MXC fail/elevated pass, role smoke, metadataWrite failure và sửa readonly, evidence regression, runtime blocker và review. Raw logs, session history, canary và key ở evidence private ngoài Git. Khi resume đọc trạng thái Git thật trước khi tin PASS cũ.

Cần independent encrypted backup trên thiết bị hoặc storage khác. Chưa có owner authorization để upload, không đưa private state/review key/credentials vào bản export. Local bundle là checkpoint trên cùng ổ đĩa.

## Kết luận bàn giao

Các thay đổi closeout chỉ chạm harness, CI, role instructions và tài liệu governance. Product behavior, CSS, application architecture và TC-01 implementation chưa thay đổi. Bảy fixes vẫn ở baseline. Worktree tạm được giữ lại để review. Rollback bằng worktree mới từ checkpoint đã xác minh, giữ history hiện tại.

READY_FOR_RECONSTRUCTION chưa đạt vì mandatory local web development/runtime gates còn BLOCKED. Việc cần owner thực hiện nhỏ nhất là duyệt bật Windows Sandbox. Exact local publication candidate và kết quả test cuối được trả trong handoff cùng manifest evidence; push candidate đó cần approval mới.

## Engineering Journal readable checkpoint · Windows Sandbox setup

Các event dưới đây là bản ghi Git-tracked đã lọc dữ liệu riêng. Event ID ổn định được cập nhật tại chỗ khi có retry. Raw evidence và key vẫn ngoài Git.

| ID | Quyết định và bằng chứng | Kết quả và bước tiếp theo |
| --- | --- | --- |
| J08-WSB-APPROVAL | Owner duyệt bật Windows Sandbox nếu edition và virtualization phù hợp, push exact SHA 706a3656ab1fa2ac3fdf9108509e531af846796d và yêu cầu thông báo trước reboot | Chỉ setup hệ thống và Batch B được phép. Product reconstruction và TC-01 implementation vẫn chưa được phép |
| J09-PUBLICATION | Bundle verify PASS, bundle SHA-256 89f16feb24dd8acaf9eb00e9ee189b4f03c01874d0bf5f28141df6d09471f02e. Quét introduced history PASS, product diff từ preservation baseline rỗng | Push thành công. ls-remote refs/heads/rebuild/integration trùng exact SHA 706a3656ab1fa2ac3fdf9108509e531af846796d. GitHub CI completed/success cho cùng SHA |
| J10-PREFLIGHT | Windows 10 Pro build 19045 x64, RAM 7.9 GiB, firmware virtualization/VM monitor/SLAT True, hypervisor hiện False. Executor hiện không elevated | Dùng Windows PowerShell và DISM optional-feature chính thức với NoRestart. Cần UAC; giữ kết quả setup để resume |
| J11-SETUP | Setup nâng quyền từ executor trả Access is denied. Lần diagnostic thứ hai xác nhận admin token True nhưng Get-WindowsEdition -Online thất bại ở stage DISM_EDITION, HRESULT -2147024891 (0x80070005). DISM_ENABLE chưa được gọi | BLOCKED tại DISM access. Feature chưa bật, restartNeeded False. Không khởi động lại. Owner cần chạy cơ chế Windows Optional Features từ phiên Administrator tương tác ngoài executor |
| J12-RESUME | Candidate ứng dụng và test sau reboot phải cố định 706a3656ab1fa2ac3fdf9108509e531af846796d, độc lập với commit tài liệu mới | Đọc START, kiểm tra Git và feature state, chạy harmless containment trước dependencies/app/C++ |

### Setup outcome và thao tác owner

Hai lần setup/diagnostic có giới hạn đã xác nhận executor không truy cập được DISM online. Không sửa ExecutionPolicy, ACL, registry, firewall hoặc Windows policies. Lần gọi file đầu tiên kết thúc không có result. Sau đó lệnh cố định đã được hash và truyền qua EncodedCommand trong PowerShell Administrator, không dùng ExecutionPolicy override; lần này ghi được lỗi access denied. Diagnostic tiếp theo xác nhận admin token True và thất bại tại Get-WindowsEdition trước bước bật feature.

Không yêu cầu reboot vì feature chưa được enable. Bước nhỏ nhất là owner mở Windows PowerShell bằng Run as administrator trực tiếp trên desktop, chạy Enable-WindowsOptionalFeature -FeatureName Containers-DisposableClientVM -All -Online -NoRestart, rồi gửi kết quả State/RestartNeeded hoặc lỗi. Nếu command thành công, chờ owner lưu công việc và xác nhận sẵn sàng trước khi restart. Nếu cùng lỗi 0x80070005 xảy ra ở phiên interactive, dừng setup và yêu cầu quản trị viên kiểm tra quyền servicing DISM; không nới ACL hay tắt bảo mật. Khi Sandbox không khả dụng, phương án kế tiếp là Linux VM đã được provision với network tắt, disk guest giới hạn và mapping chỉ đọc. Chưa cài VM.

Readiness vẫn BOOTSTRAP_PARTIAL. Batch B application/compiler/browser tests, screenshots và resource containment đều BLOCKED. Các kết quả frontend 239/239 và harness 14/14 trước đây vẫn gắn SHA cũ tương ứng, không được diễn giải thành runtime PASS sau reboot.

## Post-reboot Batch B actual execution

Ngày 03/12/2026. Máy đã reboot ngoài task, WindowsSandbox.exe hiện diện và HypervisorPresent True. DISM query qua executor vẫn trả 0x80070005 nhưng guest Windows Sandbox thực tế khởi động thành công. Không chạy lại enable feature và không yêu cầu restart thêm.

Source cố định 706a3656ab1fa2ac3fdf9108509e531af846796d được export vào staging riêng. Hai guest dùng network, clipboard, vGPU, audio/video/printer redirection Disabled, VM memory cấu hình 4096 MiB. Chỉ map input/tools/source read-only và output evidence owned writable. Không map host user home, credential hoặc controller state. Node binary có Authenticode Valid. Host output chỉ được đọc như dữ liệu với size cap; không thực thi artifact guest ở host.

| Journal ID | Thực thi và kết quả | Giới hạn và tiếp tục |
| --- | --- | --- |
| J13-GUEST | PASS. Guest WDAGUtilityAccount, Windows 10.0.19041, startup/logon script thực thi. Host hypervisor đã hoạt động | Feature query hành chính vẫn BLOCKED trong executor; guest startup là bằng chứng thực thi mới |
| J14-CONTAINMENT | Source read PASS, source write EPERM, host private synthetic canary ENOENT, host API env variables không hiện diện. External TCP ENETUNREACH | Đây là kiểm tra cụ thể cho mapping và canary, không phải đánh giá public Judge |
| J15-NETWORK-RETRY | Probe adapter đầu tiên hết thời gian hoặc không trả kết quả trong cửa sổ 10 giây. Lần hai dùng path PowerShell rõ ràng và timeout 30 giây, exit 0, active adapter count 0 | Giữ lần FAIL đầu trong evidence; không suy từ cấu hình thành PASS |
| J16-RESOURCE | VM báo 4095 MiB RAM. Harmless timeout báo ETIMEDOUT sau 715 ms. Output capture báo ENOBUFS khi thu 66560 bytes, với maxBuffer cấu hình 65536 | Có overshoot một chunk ở capture. Chưa chứng minh hard memory/CPU/disk per job hoặc descendant cleanup khi một job timeout |
| J17-FRONTEND | PASS 239/239, 0 fail/cancel/skip/todo, exit 0 trong guest thứ hai. Lệnh Node TAP tương ứng package frontend test, source read-only và data/temp trong guest | Không cần dependency install cho pure frontend suite. Full backend/Judge/browser chưa chạy |
| J18-SOURCE | Inventory đủ 561 source entries. 541 file byte-identical với Git blob, 20 file chỉ khác LF/CRLF do export. Không có mismatch khác | Giữ khác biệt line ending trong evidence, không sửa source để làm test pass |
| J19-CLEANUP | Hai guest do task tạo được kết thúc theo PID launcher/parent-child đã xác minh. Output logs được giữ | Đây là lifecycle cleanup của toàn guest, chưa chứng minh cleanup descendants per job |

Evidence ở sibling sandbox-batch-b-706a365-20261203. verified-summary.json gắn candidate, counts và SHA-256 của hai WSB config, containment result và frontend log. Frontend log SHA-256 acb62b4df96b12ff6c346cb983b1893e03125e17a1ede1b975668ddff8dabfe2. Chỉ summary sanitized được chép vào Git; raw process command line và session logs không được export.

Verdict vẫn BOOTSTRAP_PARTIAL. C++ chưa được map hoặc chạy. App server/backend/Judge/browser E2E và UI screenshot vẫn BLOCKED do resource/job gates. Không coi 4096 MiB VM config là per-process memory enforcement, không coi output capture cap là disk quota. Writable output host mapping chưa phù hợp cho arbitrary untrusted process có thể ghi trực tiếp; cần loại mapping writable trong giai đoạn untrusted execution hoặc giới hạn export được kiểm chứng.

Bước nhỏ nhất để mở remaining gates là execution environment có hard job memory/time/CPU, disk guest hữu hạn và export tách khỏi untrusted process. Windows Sandbox đơn thuần không cung cấp các per-job control này. Có thể dùng native Job Object trong guest cùng disk/export boundary đã xác minh; việc xây thêm runner sẽ vượt giới hạn không mở rộng harness hiện tại. Phương án thay thế là một Linux VM được provision có fixed virtual disk và per-job resource controls. Chưa cài hoặc cấu hình VM; cần owner quyết định môi trường trước khi tiếp tục các gate đó. Product và TC-01 implementation vẫn chưa được phép.

## Workload reassessment — existing Windows Sandbox

Đánh giá này thay thế đề nghị provision Linux VM như điều kiện chung cho mọi local check. Owner yêu cầu không mở rộng harness hoặc provision VM. Không có product source hay TC-01 implementation thay đổi. Fixture resource chỉ nằm ngoài repo trong sibling sandbox-workload-reassessment-706a365.

| Workload | Gate áp dụng và kết luận |
| --- | --- |
| Trusted development và deterministic fixtures | Windows Sandbox network-off, source read-only, dữ liệu/temp guest riêng và log/export có giới hạn đủ cho các test đã rà không gọi compiler hoặc provider thật. Frontend trước đó PASS 239/239. Lượt mới backend truth-model và ai-fallback PASS 7/7, exit 0, không fail/skip/cancel/todo. Không áp gate arbitrary-untrusted như điều kiện bắt buộc cho các pure tests này |
| Browser/UI với dữ liệu synthetic | Có thể dùng cùng Windows Sandbox cho web smoke không compile sau khi review/install dependencies và xác minh browser/profile riêng. Các việc này NOT_RUN trong lượt đánh giá này. Existing xuong-visual-e2e thực hiện run/compile nên không được diễn giải là browser-only; vẫn phải thỏa gate execution cho phần đó |
| Untrusted C++ | BLOCKED. Job Objects chỉ đóng phần process/resource. Cần thêm guest/export storage boundary ngăn ghi tùy ý ra host, disk limit enforce được và isolation giữa job. Không chạy C++ |
| Future hosted multi-user Judge | NOT_RUN và ngoài phạm vi. Local VM/job test không chứng minh readiness cho public hosting |

Windows Job Objects được thử qua fixed harmless Node fixtures trong guest. Process được tạo suspended, AssignProcessToJobObject trước ResumeThread, không mở BREAKAWAY. Extended limits đặt process memory 96 MiB và KILL_ON_JOB_CLOSE, CPU rate control HARD_CAP 2500/10000 được hệ điều hành chấp nhận. Test bình thường exit 0. Test allocating 512 MiB exit 1 dưới limit. Test timeout exit 124 ở 1808 ms và child PID đã ghi không còn sống sau job close. CPU cap được kiểm tra API chấp nhận, chưa benchmark throughput. Đây là probe, không phải production runner được cài vào harness.

Bounded storage/export cho trusted fixture được thử bằng file 262144 bytes trong guest và export TAP log chỉ khi <=65536 bytes, đồng thời parent maxBuffer 1 MiB và wall timeout 60 giây. Log thật 1839 bytes. Đây là giới hạn của producer/export code đã review, không phải OS disk quota cho code thù địch. Vì vậy có thể dùng cho trusted fixtures có inventory cố định, nhưng chưa mở gate untrusted submission. Host writable output mapping vẫn là rủi ro cho arbitrary code ghi trực tiếp.

Job Objects kết hợp Windows Sandbox cho thấy có thể đóng thêm local gaps mà không sửa product hoặc thêm framework. Chưa có bằng chứng Linux VM là bắt buộc. Không yêu cầu provisioning mới. Nếu về sau Windows Sandbox không đáp ứng hard storage/export cho untrusted jobs mà không thay đổi phạm vi, phương án dự phòng cần review riêng là Linux VM 2 vCPU, 4 GiB RAM, fixed disk 24 GiB, network off, source read-only, không shared writable host/home, cgroup v2 per-job CPU/memory/pids, guest-only quota-limited workspace và export bởi trusted collector có byte cap. Các control đó cũng phải thực thi fixture trước khi C++; chưa cài và chưa được duyệt.

Journal event J20-WORKLOAD ghi phân loại workload và gate. J21-JOB ghi resource probe và causal memory control. J22-TRUSTED-TEST ghi inventory/counts. Các entry được cập nhật tại chỗ để tránh trùng. Publication candidate mới chỉ là local cho tới owner duyệt exact SHA/ref.

### Đối chứng resource và Journal kết quả

| ID | Kết quả quan sát | Hành động tiếp theo |
| --- | --- | --- |
| J20-WORKLOAD | Tách trusted deterministic, browser không compile, untrusted C++ và hosted Judge theo matrix. Không áp yêu cầu untrusted disk quota như gate chung cho pure unit tests | Dùng lại Windows Sandbox; chưa có lý do bắt buộc provision Linux VM |
| J21-JOB | Cùng fixture Buffer.alloc 512 MiB exit 0 khi không ở Job, exit 1 khi có limit 96 MiB. Lần đối chứng timeout 1816 ms, childCreated True và childAlive False | Memory/time/descendant fixtures PASS; CPU cap API accepted, chưa benchmark throughput |
| J22-TRUSTED-TEST | truth-model và ai-fallback tổng 7 PASS, 0 FAIL/SKIP/CANCEL/TODO. Export log 1839 bytes, fixture storage 262144 bytes | Giới hạn export đã review đủ cho inventory trusted này; không coi là disk quota chống hostile writes |

Evidence sanitized verified-summary.json nằm ngoài Git tại sibling sandbox-workload-reassessment-706a365, có hash của fixture, config, kết quả và TAP. Hai guest của lượt này đã được đóng theo PID đã kiểm chứng. Không có runner/resource framework mới trong repo. Không sửa source, assertions, dependency lockfiles hoặc product configuration.

## Final bootstrap closure — await product specification

Owner đã yêu cầu đóng bootstrap sau publication và available browser smoke. Campaign đóng với verdict BOOTSTRAP_PARTIAL và restrictions rõ theo workload. Chưa đạt verdict toàn bộ product hoặc public Judge ready. Không có yêu cầu phát triển tiếp sau checkpoint này; chờ owner phê duyệt product specification. Product reconstruction và TC-01 implementation chưa được phép.

| Journal ID | Kết quả exact-SHA và quyết định | Trạng thái |
| --- | --- | --- |
| J23-PUBLISH | Owner duyệt a1257d9848fc9343b0e4fcd501909250f4e7be4b. Rà history và product diff PASS, push origin/refs/heads/rebuild/integration thành công. ls-remote trùng SHA. GitHub run 47144191903 completed/success, event push | PASS |
| J24-DEPENDENCIES | Lockfile candidate có 68 package từ registry.npmjs.org, SHA-512 integrity, không hasInstallScript. Cài staging sạch bằng npm ci --ignore-scripts --no-audit --no-fund, user/global config và cache riêng. Runtime guest network Disabled, source/dependencies read-only | PASS |
| J25-SMOKE-LAUNCH | Automatic approval review chặn command khởi tạo đầu tiên bằng blocked by policy. Không thực thi lệnh bị chặn. Phương án hẹp hơn đóng browser bằng CDP và chỉ dừng server con owned, được thực thi | FAIL lần đầu, retry hoàn tất |
| J26-BROWSER | Edge 158.0.4370.45, viewport 1600x940, profile/data/temp guest mới. Root 200, document complete, 20 CSS/77 scripts/10 fonts trả 200. Không có JS exception hoặc console error thu được. Có một fetch /api/ai/translate-ui trả HTTP 400 | Asset/UI observation PASS; smoke tổng thể FAIL |
| J27-OBSERVATION | Capture initial-ui.png là UI hiện tại với onboarding, compiler unavailable và AI chưa có key. SHA-256 ảnh 771786addf33ae1c70d0e7be52b6a4b1d5916801978000ce8aaa1e692fb5d3a0. Không Run/Judge, không C++, không provider call thành công. Guest owned đã đóng | PASS ảnh quan sát, không phải approved golden |
| J28-CLOSE | Báo cáo, STATUS và START lưu kết quả thật. Chỉ docs thay đổi sau candidate đã push. Giữ mọi restriction và dừng trước product spec approval | CLOSED, BOOTSTRAP_PARTIAL |

Smoke chạy ứng dụng candidate gốc, không mock API, patch runtime hoặc sửa source để vượt test. Startup tự gọi translate-ui; backend route /translate-ui trả 400 khi thiếu API key. Môi trường synthetic không có key. Đây là observed failure/configuration case được giữ cho backlog product, chưa tự quyết định sửa. Không đổi ngưỡng PASS để che lỗi 400.

Bằng chứng ở sibling sandbox-browser-closeout-a1257d9/verified-summary.json, chứa config/script/lockfile/result/screenshot hashes. Runtime log và PNG ngoài Git. Existing full xuong-visual-e2e gọi compilation nên NOT_RUN trong phạm vi này. Không đánh đồng initial-page browser smoke với full end-to-end workflow.

| Workload | Readiness cuối |
| --- | --- |
| Reviewed trusted development/deterministic fixtures | PASS cho các check đã chạy: frontend 239/239, backend pure/mock subset 7/7, harness 14/14. Không đại diện full compiler backend suite |
| Synthetic browser/UI không compiler | Containment/dependency/asset observation PASS. Available initial-page smoke hoàn tất với FAIL HTTP 400 ở optional AI translation; screenshot đã kiểm tra |
| Untrusted C++ | BLOCKED bởi storage/export boundary và isolation giữa job chưa chứng minh đầy đủ. Không chạy compiler |
| Hosted multi-user Judge | NOT_RUN, ngoài phạm vi |

Không provision VM hoặc mở rộng harness. Native Job Objects trong guest đã cho bằng chứng resource fixture, không thay thế filesystem/network isolation. Mọi thay đổi product cần specification được owner duyệt riêng. Local closure documentation commit chưa được push vì approval hiện chỉ áp dụng exact candidate a1257d9.
