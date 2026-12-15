# USACO IDE

[Khôi phục sau khi cài lại máy](RECOVERY.md)

A local browser IDE for C++ practice. Open a problem, edit the solution, try a custom input with **Run**, and check the saved tests with **Judge**. Attempts and compiler diagnostics are available in **History**. The first start adds a small example when the workspace is empty.

## Start Practice

Use Node.js 24 and a C++17-capable `g++` in an approved execution environment. The server runs submitted programs with its operating system privileges. Keep it on loopback and follow the [execution requirements](docs/operations/development.md#application-execution-containment). Direct execution on the borrowed Windows host is blocked.

Run `npm run setup` once per checkout or after the backend lockfile changes. The command installs locked dependencies with lifecycle scripts disabled.

In a Linux shell inside the approved environment, choose a persistent directory you own, outside the checkout.

```sh
export USACO_IDE_USER_DATA_DIR="$HOME/usaco-ide-data"
export USACO_IDE_HOST=127.0.0.1
export USACO_COMPANION_PORT=0
npm start
```

Open [http://127.0.0.1:5050](http://127.0.0.1:5050) in the same environment. Use **Run** for custom input and **Judge** for the saved test suite. Stop the server with Ctrl+C. Start it again with the same data directory to reopen the previous work. On an approved Windows system, set the same variables via PowerShell or Command Prompt before running `npm.cmd start`. The [launcher scripts](launcher/) use the same start command.

Practice works without a login or AI key. Optional AI features can send code or problem material to your selected provider. [AI configuration](docs/AIConfiguration.md).

## Source and verification

| Directory | Owner |
| --- | --- |
| `frontend/src` | Editor, saved drafts, and Practice UI. Run and Judge display the result from the backend. |
| `backend/src` | Express APIs, file storage, compiler execution, and the current verdict and attempt contracts. |
| `backend/test`, `frontend/test` | Regression tests and Chrome flows. |
| `scripts`, `harness`, `.github/workflows` | Repository checks, existing task contracts, and CI. |
| `docs` | Operations, security contracts, and historical references. |

The data directory contains `data/` (settings) and `workspace/` (problems, solutions, tests and attempts). Back it up separately from Git.

Use [`codex/personal-v1`](https://github.com/IwAnTtobEAneNgiNeEr/usaco-ide-2/tree/codex/personal-v1) as the development branch for this version. Check the exact commit in GitHub Actions when choosing a stable checkpoint. Before committing, run `npm run check:repo` and the relevant regressions. Push reviewed commits with a fast-forward when publication is authorized.

CI checks syntax, runs selected regressions, and exercises Practice in Chrome with reviewed C++ fixtures. The separate Workshop browser test uses simulated execution. `npm test` can compile and run C++, so run it only in an environment approved for that suite. See [Development and testing](docs/operations/development.md) and [Truth Core](docs/security/truth-core.md).

[License](LICENSE) · [Security](SECURITY.md) · [Contributing](CONTRIBUTING.md)
