---
name: task-execute
description: Execute an authorized Campaign task in its assigned worktree and hand off scoped changes for orchestrator commit and independent verification.
---

# Task execute

Read [the harness entry point](../../../harness/START.md) for validated commands and [the repo rules](../../../AGENTS.md).

1. Use the authorized task's exact base, branch, repository identity, dependency evidence and write scope. Check the actual worktree and scope before editing. Ask the orchestrator to bind a fresh contract if the base has advanced.
2. Keep worktree, runtime, profiles, ports and outputs task-owned. Use the project containment gate before starting app or compiler work.
3. Inspect staged, unstaged, deleted, renamed, untracked and ignored application paths. Hand off reviewed scoped paths, base SHA, checks and outstanding evidence. The orchestrator stages and commits those paths, then assigns the exact candidate SHA for independent review. A local commit remains local until delivery is authorized and verified.
