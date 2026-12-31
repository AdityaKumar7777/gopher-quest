# Gopher Quest progress

## Done in Phase 1

- Six data-driven World 1 missions cover executable syntax, variables, numeric types, booleans, branches, loops and a combined signal-counting challenge.
- Each includes a story, short lesson, example, prediction with feedback, starter, reference solution and hidden Go tests.
- The React, TypeScript, Tailwind and Vite client loads Monaco locally. It supports editing, reset, expanded view, font controls, keyboard shortcuts, program output and test feedback.
- The Go server stores drafts and completions in SQLite. Replays earn no duplicate XP. Players can revisit cleared missions.
- The Docker runner uses an offline, disposable, non-root container. Resource checks precede compilation. Common compiler diagnostics have plain-English explanations.
- GitHub Actions builds the image, tests every starter and reference, exercises runner limits, builds the web app and plays the first level in Chrome.

## Decisions

- Phase 1 ends with **The Summit Beacon**. The boss health system and world map belong to Phase 2.
- A first clear pays the configured XP. Levels award 50, 50, 75, 75, 100 and 150 XP, for 500 total. Player level increases every 200 XP.
- Prediction questions are optional practice. Only a successful hidden test run advances the player. There are no lives or attempt penalties.
- The anonymous player ID lives in an HTTP-only cookie. The same browser profile and server database are required to resume. There is no account recovery or cross-device sync.
- Grading runs standard library Go code only. A precompiled test cache is copied into each fresh workspace. Race detection is enabled by a level's race flag. There are no concurrency levels yet.
- Use the app locally for self-study. See the README for the trust boundary and exact startup commands.

## Verification

- Local checks included Go tests and vet, a production frontend build, Chromium layout checks at 390, 1024, 1280 and 1440 pixels, warm-up retries, draft recovery, editing controls and sandbox error feedback.
- The Cloud Docker daemon reports no cgroup driver. The local image build also ran out of disk space. The preview can save drafts but cannot run or grade Go submissions. No host runner was used.
- [GitHub Actions run 52871608338](https://github.com/AdityaKumar7777/gopher-quest/actions/runs/52871608338) passed all six starter/solution pairs, a race-enabled reference, compiler feedback, output limiting, and a Chrome playthrough covering first completion, XP and the next unlock after reload. The Docker suite took 11.55 seconds on that runner.
- The latest workflow also checks effective resource limits, network interfaces and an infinite loop. Check the PR status for the current revision. macOS, Windows/WSL2 and physical mobile devices have not been tested.

## Next steps

1. Phase 2 adds the world map, boss battles, daily streak and freeze, coins and tiered hints. Define how real attempts unlock solution access.
2. Phase 3 adds Worlds 2–7 and expands grading to multi-file packages and test-writing exercises.
3. Phase 4 adds Worlds 8–12, revenge battles and the concurrent URL shortener. Plan daily challenges, cosmetics, badges and formatting/vet stars with the progression systems.

## Browser edition

- Added a separate static build for free hosting after the player chose in-browser execution and local progress. The original Go, SQLite and Docker mode remains the default laptop build.
- Browser grading uses a Wasm interpreter in an isolated worker and the same World 1 input/output pairs. This edition only supports fmt printing and formatting. The grader ships to the browser and cannot keep test data secret.
- The WebAssembly test suite passed all six references, rejected every starter, checked run mode and blocked a syscall/js import. CI also exercises the static build in Chrome.
