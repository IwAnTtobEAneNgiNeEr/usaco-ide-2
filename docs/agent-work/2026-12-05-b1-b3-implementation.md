# B1–B3 implementation journal

Date 2026-12-05. Owner approved B1–B3, local checkpoint integration, and one editing worker at a time. Remote publication is not approved. TC-01 remains outside implementation scope.

Checkpoint 56b51d88c83479dc45a4d149e81427688791b1c5 was reviewed by an independent native verifier in an effectively read-only session. Its exact named profile could not be confirmed through the child spawn interface. Review accepted the documentation-only checkpoint, identified the old TC-01 contract ordering and requested clarification that three existing executable contracts and eight planning nodes were validated separately. Integration was fast-forward from ce00fb8ce8e9e9ccd0e7fce6a084027d8aadff97.

The orchestrator added executable B1, B2 and B3 contracts in the existing graph, connected TC-01 after B3, preserved W1 dependencies and all forbidden-action gates. At 56b51d8, campaign validate PASS, 6 contracts; ready lists B1 and blocks later tasks on dependencies. The eight planning nodes were checked by a separate preflight script for unique IDs, ordered dependencies and required scope/acceptance/test/rollback/reference fields; they were not validated by the campaign controller.

Current full Judge/untrusted C++ remains BLOCKED; historic browser startup HTTP 400 FAIL is retained. No provider credentials or data copied. Task-specific actual base and evidence must be recorded at dispatch and review; a blocked check stays blocked.

## B1 · local integration

Base 4392e0bc467603c3c553c068ffdcdbc64d88d139; scoped worker candidate dd29663f341e3a359e152857027ad4d5494c18fa was rejected by independent verifier because two request-resolution assertions from PR #4 were absent. Worker restored them and candidate 1ab3ab6b5ec1e45ead471179fc4f561eff7cd88d received independent source approval.

Network-disabled Windows Sandbox, reviewed locked dependencies, source/dependencies read-only, guest temp/data. Baseline 2.0.7 reproduced 4 PASS / 2 FAIL / 0 SKIP. Initial candidate staging yielded 6 PASS but predated the signed plan and was not accepted as integration evidence. Corrected candidate ran after verifier-reviewed signed plan: 6 PASS / 0 FAIL / 0 SKIP / 0 CANCEL / 0 TODO. Plan and exact log have signed external evidence, with guest input/config hash and test inventory. repo-static and integration checks passed through existing controller. Full compiler suite BLOCKED. Worker changed backend/package-lock.json and backend/test/proxy-addr-security.test.js; lock SHA-256 4e5b988defd2bd4a9e9bba0f8ef70f5d740fbecfe616bf6fded2053f8d74f6cd before and 93119dbcb29c9774aad3b7f4196960f6734ba476d901d1eec86b701c1ca7d899 after. Test file was absent before; candidate file hash recorded in Git. Evidence remains in task-owned m12-b1-verification and m12-b1-candidate-1ab3ab6, with signed harness evidence in private controller state. Both owned guest launchers stopped. Rollback by reverting B1 commits 1ab3ab6 and dd29663.

## B2 · verifier rejection and contract update

Base 7ce4b16714574ffbdbfc629a56ffcd22c0f60e1d. Baseline regression on synthetic guest ran 29 tests: 2 PASS / 27 FAIL / 0 SKIP. Candidate 2b9465b94104dc5f7e12581b005f092811834588 passed preliminary 29/29, frontend 267/267 and backend 37/37, but independent verifier rejected it: possible draft loss, interrupted or concurrent saves, CRLF receipt invalidation, OCR races, stale AI analysis and blockquote fence validation.

Worker added 14 focused cases. Guest result on the rejected candidate was 43 tests: 29 PASS / 14 FAIL / 0 SKIP. Guest shut down itself at end; no force termination of its host launcher. Candidate 24c854c9336c94cf04bd7738b3967e5890b1e111 preserves those tests and implements scoped frontend corrections. It has not been runtime-verified or approved.

The four remaining storage and stale-analysis regressions require routes/files.js, routes/ai.js and frontend/src/api.js, plus focused endpoint tests. Contract B2 scope and acceptance were expanded under the existing owner-approved canonical-preservation task. Preserve the old candidate and worktree; bind B2 again against the new integration commit before further worker dispatch. Full Judge remains BLOCKED. No remote operations.

Candidate 7784a7630d0cb4159a2962a61cc4bce3ef208990 passed 47 focused guest checks but independent review rejected it: nested problem locking could deadlock Judge capture and related views, alongside unresolved concurrency, draft, AI and OCR risks. Regression commit bd14ffb adds a real capture test; network-disabled Windows Sandbox reproduced 47 PASS / 1 FAIL / 0 SKIP (capture exceeded 2000 ms), evidence in task-owned m12-b2-capture-red/output. The guest self-shuts down; earlier forced launcher closure may have contributed to the owner's Windows Sandbox feedback dialog, without proving its cause. B2 now includes judgeState.js for the smallest lock correction; rebind before dispatch. Full compiler and browser integration remain BLOCKED until verified.
