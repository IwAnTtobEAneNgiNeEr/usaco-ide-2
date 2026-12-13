# Personal Practice

## Base

`codex/personal-v1` starts from `d164227193b3bbc0c708a3fb3f2c0044b806aeeb`. The browser evidence covers the combined Truth Core, Judge and Workshop candidate. The recorded integration reference is `28455ca`. The original B3 candidate remains `64f1614`. Its four commits were cherry-picked for verification on the Personal branch.

## Changes and verification

- Draft persistence in `frontend/src/editor.js` serializes writes for code, scratch input, expected output and notes. CodeMirror delegates Save to this owner. Navigation flushes the outgoing problem. Run and Judge bind results to the active editor document.
- The Practice browser fixture uses real g++ and checked-in synthetic examples. The existing Workshop fixture retains simulated execution. Both use the isolated CI job. Production data is outside the checkout.
- The first browser run exposed an incompatible Puppeteer method. The next run completed Run and Judge with g++ and showed the persisted attempt history. The history assertion read timestamps and verdicts together and was replaced with assertions on the verdict badges. The next run detected a startup font request to Google. The default font stylesheet now uses bundled fonts and system fallbacks.
- Use the exact commit's [GitHub Actions runs](https://github.com/IwAnTtobEAneNgiNeEr/usaco-ide-2/actions?query=branch%3Acodex%2Fpersonal-v1) for the current checkpoint and actual test status. The borrowed Windows compiler gate is separate from this workflow.

Rollback by checking out the previous verified commit in a separate worktree and using an owned copy of the data directory. The branch adds no storage migration.
