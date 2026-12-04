# USACO IDE: agent entry point

## Campaign 00 harness
- On rebuild/integration, start with [harness/START.md](harness/START.md); verify actual state before resuming.
- Final closeout supersedes earlier Campaign 01 authorization. Product reconstruction and ForgeTransfer direction await explicit owner approval. Preserve the local baseline and use the scope and review gates for editing worktrees.

## Authority and scope
- The original campaign source was ZIP-derived; this checkout has Git ancestry that must be checked against its actual remote and base. Do not invent history for the ZIP or treat it as the latest implementation.
- Read README.md, docs/security/truth-core.md and docs/operations/development.md before changes. Historical docs/reference/legacy-product-direction.md and docs/HANDOVER.md are context, not competing instructions.
- For task orientation and owner-facing status, read docs/agent-work/START.md when present. Plans and research are dated context, not new authority; verify their claims against the current branch, worktrees and live PRs.
- Start at the project root. Without a Git root, Codex discovers project instructions from its working directory only; explicitly read this file when starting in a subdirectory. No nested instruction file is needed today.
- Backend: Express/CommonJS, backend/server.js and backend/src/. Frontend: vanilla ES modules in frontend/. File persistence: USER_DATA_ROOT/data and workspace. desktop/ is an optional Electron package; it was not validated in this campaign.

## Environment and commands
- Node 24 is the validated development line; package engines >=18 is historical metadata, not a current support guarantee. Reuse an available g++ and npm. Never install globally on a borrowed machine.
- Dependency setup on a trusted environment: npm ci --prefix backend --ignore-scripts. It changes node_modules; do not repeat it when working dependencies already exist.
- Safe static entry: node scripts/verify-repository.cjs (or npm run check:repo). It parses syntax/JSON and checks repository hygiene, without importing application modules, running tests, compiling C++, installing packages or accessing network.
- Runtime entry: npm start. Before starting, set USACO_IDE_USER_DATA_DIR to a new owned directory, USACO_IDE_HOST=127.0.0.1 and USACO_COMPANION_PORT=0. A fresh data root still does not isolate C++ from the OS.
- npm test runs the compiler suite. The coding-agent elevated sandbox is validated separately. Run application/compiler checks only in an execution environment with independently verified filesystem/network isolation, resource limits and owned runtime. The historical MXC wrapper is one option. Existing local runtime gates remain BLOCKED. See docs/operations/development.md.

## Truth Core invariants
- Current AC requires a full-suite accepted immutable attempt whose complete judge fingerprint matches current inputs. Source, trusted test contents/order, checker, toolchain/flags, limits and file I/O all matter.
- Editing relevant inputs makes the projection stale, retaining historical attempts. List/detail/nextAction must share the backend contract.
- AI output and sample-matching AI references are candidates, not independently trusted oracles. No auto-trust based on non-empty expected output or client verification claims. Preserve explicit review receipts and content hashes.
- Preserve exact submitted source, compiler evidence (including CE), per-test evidence and fingerprint across restart. Cancelled/single-test attempts never grant full AC.
- Validate IDs and containment before any filesystem access. Keep stdout/stderr/file-output byte caps and configured-secret redaction. These controls are not filesystem/process isolation or universal DLP.
- Keep legacy data readable. Any migration needs explicit versioning, backup and rollback; never silently rewrite historical attempts.

## Reference-driven engineering
- Before implementation, inspect relevant upstream implementation and licenses at an exact commit. Record decisions, maintenance and security implications. Verify file provenance and applicable license notices before reuse.

## Change and verification discipline (project policy)
- Inspect -> reproduce -> regression test -> implement -> verify -> refactor. Do not weaken tests to hide failures. Keep changes small and preserve current architecture.
- For multi-step or cross-session work, use a task-specific record based on docs/agent-work/TASK-TEMPLATE.md; include goals, relevant sources, progress, decisions, evidence and next steps. Keep trivial work lightweight and avoid editing another task's record.
- At task start and handoff inspect the relevant worktrees, staged, unstaged and untracked files. node scripts/agent-status.cjs is a local read-only aid; missing worktree status is unknown, ignored files and live remote state are outside its scope.
- Governance/docs changes must preserve application bytes. Functional work must reproduce defects before behavior changes and run targeted plus relevant existing tests in containment.
- Critical changes also need real browser E2E with a fresh profile and synthetic data: AC -> edit -> STALE -> WA, CE reload/restart, AI candidates excluded, Stop/import where relevant. Record actual counts, failures and retries.
- No credentials, private data, profiles, caches, node_modules, generated binaries or raw runtime evidence in Git/delivery. .gitignore does not remove already tracked data; inspect the actual index when Git is available. Heuristic scanning is not proof of absence.
- Never commit generated user data from tests. Explicitly own and check the resolved USER_DATA_ROOT; environment variables can override the test helper's default isolation.
- Keep the application execution child view of source, launcher scripts, browser commands and configuration read-only. Writable runtime/evidence must never be evaluated as host commands. A verified execution environment must grant writes only to owned runtime/temp/test-data/user-data/evidence/validation and deny credential homes; recheck these boundaries after any profile change.
- No web migration, authentication, deployment, database or framework rewrite without a separate task. Do not claim local Judge execution is safe for hosted/multi-user use.

## Permission boundaries and handoff
- Stay within the task-owned copy. Do not edit the original ZIP, protected baselines, personal profiles, credentials, global config, ACLs, Windows policies, registry, firewall or permanent PATH.
- No destructive cleanup. Inventory and propose recoverable quarantine first. Never stop an unrecognized process.
- Remote creation, push, settings/visibility changes, merge, release, history rewrite and deletion need specific owner approval. A repository URL or local test success is not that approval.
- For an authorized implementation, the orchestrator creates local commits after worker handoff and review of the exact staged paths. Workers cannot write shared Git metadata or publish. Preserve unrelated work and record unfinished checks; if identity, ownership, safety or ancestry is unresolved, report the blocker instead of inventing a commit. A local commit is not an off-machine backup.
- If Git history/auth is uncertain, stop at reconciliation; do not initialize fabricated ancestry. Never copy existing user credentials. Let the owner authenticate manually if needed.
- Handoff: source identity and before/after SHA-256, exact changed files, commands/environment, pass/fail/skip counts and evidence paths, risks/blockers, rollback, and next task. State separately whether work is uncommitted, committed locally, pushed or in a PR; do not imply a remote result that was not verified.
