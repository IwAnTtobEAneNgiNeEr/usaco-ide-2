# Judge snapshot consistency

Base `28455cad65bdedf9d9a9fc34ba95b8f630fc8d79` on `codex/judge-snapshot`. B3, TC-01 and harness candidates are separate. Judge route saves request code and then captures it in separate operations. A second save or Judge can change the source between them. In addition, ordinary file writes occur outside the lock used by `judgeSnapshot`.

This candidate moves request-source persistence into the existing problem-locked snapshot operation and serializes ordinary file writes under that lock. Tests cover multiple simultaneous submissions and a controlled save interleaving. This preserves the public `capture` and `judgeSnapshot` calls without submitted source. [DMOJ submission model, commit 6aaddea6](https://github.com/DMOJ/online-judge/blob/6aaddea6aaeabf4927b83787714509ff9fff8897/judge/models/submission.py), was consulted for the association of source and submission; no upstream code was copied.

Owner authorized implementation despite temporarily unavailable runtime. No test or compiler has been run for this candidate. In particular, actual attempt persistence, CE, restart and browser behavior remain unverified. The lock is in-process and does not provide cross-process filesystem isolation. Review and run contained regressions on the exact commit before integration. Rollback by reverting the candidate commit.
