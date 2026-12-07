# M1.2 — Batch triển khai đầu đề nghị duyệt

Base f6933528ec11434f9c32be40749abde0eec63f4d. Sau checkpoint phải bind lại integrated HEAD, scope và dependencies. Một editing worker đến khi product integration đầu được verifier xác nhận.

## B1 — PR #4 dependency

Scope backend/package-lock.json và backend/test/proxy-addr-security.test.js. Tham chiếu PR #4 a5ca3741f8f765dddca213c9305252aeb7d2c39e. Reproduce trust-subnet trên lock cũ, cập nhật resolution tương thích, kiểm IPv4-mapped, default trust proxy và lockfile. Chạy test dependency targeted và static, full compiler suite khi gate mở. Security và verifier review exact SHA. Rollback bằng revert commit.

## B2 — PR #17 canonical statement

Scope backend/src/problemStore.js, frontend/src/i18n.js, editor.js, main.js, statement.js, docs/ProblemImport.md, backend/test/statement-language-store.test.js, frontend/test/statement-language-runtime.test.mjs và test statement liên quan nếu cần. Tham chiếu PR #17 cb391716bdf7237f44e8d126d9e8f3b743148c36, giữ W2 và retry i18n hiện có. Reproduce overwrite và metadata mất. Giữ canonical qua dịch, save, clear, OCR, reload; reject late response và sample fenced sai; sửa source invalidates translation; legacy và trust receipts đọc đúng. Chạy regression store/frontend, browser synthetic mock và Truth Core phù hợp. Full compiler E2E chờ containment. Rollback revert; backup và version nếu cần migration.

## B3 — Missing-key startup

Scope frontend/src/i18n.js, frontend/src/api.js, frontend/test/ui-translation-retry.test.mjs; backend/src/routes/ai.js và route test chỉ nếu cần. Tham chiếu bootstrap J26 và B2. Reproduce startup thiếu key HTTP 400. Locale cốt lõi hoạt động, không lặp fetch lỗi khi thiếu capability, lưu key cho phép thử lại, provider lỗi và cancellation có feedback. Chạy frontend mock và browser no-compile synthetic theo gate. Rollback revert.

## Gate chung

Inspect → research → reproduce → regression → implementation nhỏ → targeted checks → review độc lập → commit → kiểm tra tích hợp. Các test compiler, full Judge và Xưởng E2E chạy chỉ khi containment workload, filesystem/network, storage/export và resource limits được chứng minh. Kiểm workload health có thể dò compiler. Ghi exact SHA, command, counts, retries và evidence trong Journal. Giữ failure J26 lịch sử. B1/B2/B3 là một batch để owner duyệt; quyền push, PR và merge cần duyệt riêng.
