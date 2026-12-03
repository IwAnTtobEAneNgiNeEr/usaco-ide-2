---
name: release-reproduce
description: Check an authorized USACO IDE release candidate from a fresh clone at its verified remote SHA.
---

# Release reproduce

Use [the harness entry point](../../../harness/START.md) for exact remote, SHA and reproduction commands. Confirm publication authority and destination separately. Read-only remote proof requires the expected SHA at the exact authorized ref.

Clone into a new owned directory, verify the checkout resolves to the candidate SHA, compare the source inventory and install through the documented lockfile commands. Confirm CSS order and actual JS, CSS, font and asset responses from the clone. Run the required containment-approved checks, including browser and Electron gates when demanded by the release contract.

Record candidate SHA, source manifest digest, dependency setup, environment and actual check outcomes. Existing worktree results may inform diagnosis. Use fresh-clone evidence to record REPRODUCED.
