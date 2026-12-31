# Gopher Quest

Learn Go by writing programs in a forest camp. Phase 1 has six playable World 1 missions, from a greeting to the summit signal counter. Each mission includes a lesson, a prediction question and a coding task. Retry freely. The first successful test run unlocks the next mission and awards XP.

## Browser edition

World 1 can run entirely on a static HTTPS site. A current Chrome, Firefox, Edge or Safari browser downloads a WebAssembly Go interpreter once per cache lifetime. No local Go installation or container service is needed to play. Drafts, unlocks and XP stay in local storage for this browser and site. Clearing site data resets them. Progress does not sync to the Docker version.

To build for any static host with Go 1.26 and Node 24, run from the repository root:

```sh
cd web
npm ci
npm run build:browser
node browser/test.mjs
python3 -m http.server 3000 --bind 127.0.0.1 --directory dist-browser
```

Open http://127.0.0.1:3000/ or publish the contents of `web/dist-browser/` to an HTTPS static host. Serve the files intact, including the gzip payload `go.bin` as ordinary binary data. The site needs same-origin workers and WebAssembly. In a second terminal run `npm run smoke --prefix web` from the repo root to test the game in Chrome.

The browser edition checks syntax and types with Go's parser and type checker, then executes the submitted code in Yaegi inside a new Web Worker with 128 MiB maximum WebAssembly linear memory, a five-second deadline and a 64 KiB output cap. Only fmt printing and formatting functions are available. Grading extracts World 1 input/output examples from the same test files used in Docker. Those cases can be inspected on the client. This is a learning tool. Use the separate Docker edition below for the native Go toolchain, go test and SQLite. Browser grading supports World 1's simple assertions and excludes race-enabled levels.

## Run the Docker edition on your laptop

Use macOS, Linux or Ubuntu in WSL2 with Docker Desktop integration. Run all commands in the same environment. Install Git, [Go 1.26.x](https://go.dev/dl/), [Node.js 24 LTS with npm](https://nodejs.org/en/download), and [Docker Desktop or Docker Engine](https://docs.docker.com/get-started/get-docker/) with Linux containers. SQLite is bundled with the Go driver. It requires CGO and a C compiler.

- On macOS, run `xcode-select --install` if you lack the command line tools.
- On Ubuntu or WSL2, run `sudo apt-get update && sudo apt-get install -y build-essential git`.
- Start Docker. Your current user must have access to the daemon. It must enforce cgroup v2 CPU, memory and PID limits.

Check prerequisites in a POSIX shell.

```sh
go version
node -v
npm -v
cc --version
go env CGO_ENABLED
docker info --format '{{.OSType}} {{.CgroupVersion}} {{.CgroupDriver}}'
```

Expect CGO to print `1` and Docker to print `linux 2` followed by a driver such as `systemd` or `cgroupfs`. If the driver is `none`, use a daemon with cgroup delegation. See [Docker's rootless resource limits](https://docs.docker.com/engine/security/rootless/tips/#limiting-resources).

Clone the Phase 1 branch while the PR is open. After merge, omit `--branch feat/phase-one`.

```sh
git clone --branch feat/phase-one https://github.com/AdityaKumar7777/gopher-quest.git
cd gopher-quest
go mod download
docker build -t gopher-quest:runner -f sandbox/Dockerfile .
npm ci --prefix web
npm run build --prefix web
go run .
```

Open **[http://127.0.0.1:3000](http://127.0.0.1:3000)**. The initial setup downloads dependencies and compiles the sandbox cache. Stop with Ctrl+C. For later sessions start Docker, return to the repository root and run `go run .` again. Rebuild the image after changing `sandbox/` and rebuild the frontend after changes in `web/`.

### Play

1. Read **Learn**, then predict the output in **Warm-up**. A wrong answer costs nothing.
2. Open **Task**, edit `main.go`, then choose **Run code** (Ctrl/Cmd+Enter) to see stdout and errors.
3. Choose **Run tests** (Ctrl/Cmd+Shift+Enter) to check the hidden cases. The first pass awards XP. Click **Next level** or revisit a cleared mission under **Levels**. Each 200 XP raises your player level.
4. Keep the same browser profile, hostname and cookie. The anonymous cookie identifies your SQLite record for up to one year. Clearing it disconnects that profile. The database defaults to `quest.db` in the working directory. Use `go run . -db path/to/game.db` to choose another file. Resetting code keeps XP.

**Sandbox unavailable** means the server could not start or verify the container. Check the Go server log, `docker info` and `docker image inspect gopher-quest:runner`. Rebuild with the exact tag above. The app still saves drafts. There is no host execution fallback.

## Development and verification

For hot reload, run `go run .` in one terminal and `npm run dev --prefix web` in another. Vite proxies `/api` to port 3000. Use the URL printed by Vite. The production build serves Monaco, its worker and fonts locally.

From the repository root, with the runner image built, run the same checks as GitHub Actions.

```sh
go vet ./...
go test -v ./...
QUEST_DOCKER=1 go test -count=1 -timeout=8m -v -run '^TestDocker$' ./...
npm ci --prefix web
npm run build --prefix web
```

The ordinary Go suite checks data, session isolation, saving and grading logic. The opt-in Docker suite runs **each reference and each starter** through the production runner. A starter must fail an assertion. It also checks run mode, compiler feedback, the output cap, a race-enabled test, network and resource isolation, and timeouts. For the browser check, start the built app with `go run .`, then run `npm run smoke --prefix web` in a second terminal with Chrome installed. To use a different Chromium binary set `CHROME_PATH` to its absolute path. The smoke test creates a fresh browser profile and plays through the first unlock.

### Add a level

Copy a directory under `levels/` and give it a stable, unique, zero-padded name. The server loads directories in lexical order on startup. Keep existing IDs stable because saved progress uses them.

- `level.json` contains the title, XP, story, topic, concept (under 150 words), example, output, prediction choices, zero-based correct answer, explanation, task and starter program. Wrap inline code in backticks. Add `"race": true` for concurrency tests.
- `hidden.go.txt` contains ordinary Go tests in package main. Use top-level `TestXxx` functions and include the expected value with the word `want` in assertion failures. Include boundary cases.
- `solution.go.txt` contains a complete working Go program. Both Go files use a text suffix to keep student material out of host builds.

Restart the server and run the Docker suite. No frontend or server code change is needed for another mission using this format.

### Execution model

The Go service supplies a tar stream over stdin to a new container per request. Only the submitted file and, for grading, the test file enter the sandbox. Run mode uses `go run main.go`. Grading uses `go test -json -vet=off -count=1 -timeout=4s` with optional `-race`. A successful process, a passing package and all required test pass events are necessary for XP.

Each container has no external network, no host mounts, UID/GID 65534, dropped capabilities, a read-only root filesystem, a 512 MiB disposable workspace, one CPU, 768 MiB RAM and 96 PIDs. The entrypoint checks cgroup v2 limits before reading source. Commands get 16 seconds inside the container, with a 20-second outer deadline. Output is capped at 64 KiB combined, input at 32 KiB and concurrent containers at two. A cancellation triggers forced cleanup in addition to Docker auto-removal.

Keep the service local to a trusted laptop. The server has Docker access. Hidden checks are omitted from browser responses but share the test container with the submission. They are suitable for self-study and cannot protect secrets against a determined player. A public multi-user deployment would need stronger isolation, authentication and abuse controls.

See [PROGRESS.md](PROGRESS.md) for scope, decisions and next steps.
