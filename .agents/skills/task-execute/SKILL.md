---
name: task-execute
description: Execute an authorized Campaign task in its assigned worktree and produce a commit for verification.
---

# Task execute

Read [the harness entry point](../../../harness/START.md) for validated commands and [the repo rules](../../../AGENTS.md).

1. Use the authorized task's exact base, branch, repository identity, dependency evidence and write scope. Check the actual worktree and scope before editing. Ask the orchestrator to bind a fresh contract if the base has advanced.
2. Keep worktree, runtime, profiles, ports and outputs task-owned. Use the project containment gate before starting app or compiler work.
3. Inspect staged, unstaged, deleted, renamed, untracked and ignored application paths. Commit only the reviewed scoped paths and report the exact candidate SHA, checks and outstanding evidence to the orchestrator. A local commit remains local until delivery is authorized and verified.
