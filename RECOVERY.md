# Khôi phục USACO IDE sau khi cài lại máy

```sh
git clone --branch codex/recovery-20261215 https://github.com/IwAnTtobEAneNgiNeEr/usaco-ide-2.git
cd usaco-ide-2
npm run setup
```

Tiếp tục theo [Start Practice](README.md#start-practice) trong môi trường thực thi đã được xác minh. Dùng Node.js 24 và g++ hỗ trợ C++17. Practice mở ở http://127.0.0.1:5050. Workspace mới có bài mẫu và có thể nhập lại đề. Dữ liệu bài tập cũ, khóa ký, token và log riêng không nằm trong GitHub.

| Phần | Mốc |
| --- | --- |
| Practice đã kiểm thử bằng Chrome và g++ thật | `5f53f45a0e9db354065c906b8a7fa9ad09b3a49c` ([CI](https://github.com/IwAnTtobEAneNgiNeEr/usaco-ide-2/actions/runs/49114904232)) |
| Harness của bản Practice | [harness](harness/) |
| Candidate harness checkpoint và execution receipts | `e6896c5`, có trong lịch sử. Dùng `git switch -c local/harness-checkpoints e6896c5` trong checkout riêng để xem. |
| B3, TC-01, Judge và Workshop riêng | `64f1614`, `8b6927c`, `2b84e22`, `624a547` đều truy xuất được sau clone. |

Nhánh khôi phục giữ nguyên mã ứng dụng Practice. Merge lưu trữ đưa các commit ứng viên vào lịch sử theo đúng SHA. Tài liệu mobile đã bỏ đường dẫn máy cá nhân, mã kiểm tra trạng thái CI được giữ trong nhánh. Nhánh này không thay đổi trạng thái xác minh hay quyền tích hợp của ứng viên.

## Windows

[tools/recovery/windows-practice](tools/recovery/windows-practice/) chứa launcher và cấu hình dựng VM QEMU/Alpine từng dùng trên máy Windows. Đây là nguồn dựng lại, nên clone chưa có QEMU hay đĩa VM. Có thể chạy trên Linux trong môi trường được phép theo README. Nếu dựng lại VM, kiểm chứng ranh giới thực thi trước khi dùng compiler.

Mẫu VM dùng Alpine 3.23 x86_64 BIOS cloud-init, QEMU portable 11.1 và ghim mốc Practice đã kiểm chứng trong `seed/user-data`. Sau khi lấy QEMU và image Alpine từ nguồn chính thức, xác minh checksum và chuẩn bị `qemu/` cùng `alpine-base.qcow2` bên cạnh launcher. Tạo `seed.iso` với `make-seed.ps1` trong PowerShell được phép, và dùng `qemu-img create -f qcow2 -F qcow2 -b alpine-base.qcow2 practice.qcow2 8G`. Khởi động lần đầu có seed ISO và mạng để cài gói. Guest sẽ tự tắt sau khi cài. Sau đó dùng `Open Practice.cmd`, tạo shortcut Desktop tới file đó nếu muốn. Launcher hằng ngày chỉ chuyển tiếp cổng loopback và chạy với `restrict=on`. Không dùng cấu hình cấp phát với dữ liệu thật.

[Nguồn QEMU](https://www.qemu.org/download/) · [Image Alpine](https://alpinelinux.org/cloud/) · [Yêu cầu containment](docs/operations/development.md#application-execution-containment)

## Định hướng khi tiếp tục phát triển

Yêu cầu sử dụng mới nhất là một IDE C++ gọn như USACO IDE ban đầu. Luồng chính là **tạo bài → dán đề → viết C++ → Run với stdin → xem stdout hoặc lỗi biên dịch → tự nộp lên OJ**. Ô Expected là tùy chọn. Judge, AC/WA và Xưởng là chức năng có sẵn ngoài luồng chính. Tài khoản, AI, Electron và public hosting nằm ngoài phạm vi Practice cá nhân.

Ưu tiên sửa lỗi đã tái hiện trong editor, lưu nháp, input/output và việc mở lại bài. Dùng frontend, backend và bài kiểm thử đã có. Kiểm thử với g++ thật trong môi trường đã được phép trước khi công nhận một mốc Practice dùng được. Harness đang đóng băng. Các candidate harness và sản phẩm giữ nguyên trạng thái kiểm chứng trước đó.

| Tài liệu | Vai trò |
| --- | --- |
| [Bàn giao Personal Practice](docs/agent-work/2026-12-13-personal-practice.md) | Mốc đã kiểm chứng và thay đổi thực tế |
| [Quyết định sản phẩm](docs/product/OWNER-DECISIONS.md), [bản nháp sản phẩm](docs/product/PRODUCT-SPEC-DRAFT.md) | Bối cảnh quyết định theo từng đợt |
| [Roadmap nháp](docs/product/RECONSTRUCTION-ROADMAP-DRAFT.md), [batch đầu](docs/product/FIRST-IMPLEMENTATION-BATCH.md), [implementation tham chiếu](docs/product/REFERENCE-IMPLEMENTATIONS.md) | Kế hoạch lịch sử. Đối chiếu với yêu cầu Practice mới nhất trước khi dùng. |
| [Kế hoạch harness](harness/RECONSTRUCTION_PLAN.md), [task graph](harness/TASK_GRAPH.json) | Trạng thái và kế hoạch của bản harness đi cùng Practice |
| [Ghi chú checkpoint B3](https://github.com/IwAnTtobEAneNgiNeEr/usaco-ide-2/blob/e6896c5/docs/agent-work/2026-12-10-checkpoint-b3.md), [bằng chứng thực thi tự động](https://github.com/IwAnTtobEAneNgiNeEr/usaco-ide-2/blob/e6896c5/docs/agent-work/2026-12-10-automated-evidence.md) | Có trong lịch sử clone tại candidate e6896c5. Chưa xác minh đầy đủ để tích hợp. |
