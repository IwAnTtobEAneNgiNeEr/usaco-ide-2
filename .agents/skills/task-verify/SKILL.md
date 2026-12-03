---
name: task-verify
description: Independently review a Campaign candidate and record exact-SHA check evidence for the orchestrator.
---

# Task verify

Read [the harness entry point](../../../harness/START.md) for verification commands and policy.

1. Use a reviewer context independent of the editing session. Confirm contract base, candidate SHA, changed paths and dependency receipts with actual Git state. Keep the candidate read-only.
2. Inspect acceptance criteria and assertions before running approved checks. Use owned synthetic runtime and the operating procedures for containment. Record actual counts and how any mock was scoped.
3. Require PASS evidence for every required check before recommending integration. Missing containment or inputs are BLOCKED. Explicitly record tests that were NOT_RUN and any check that failed or skipped. Inspect combined integration behavior and preserve evidence for its own candidate SHA.
