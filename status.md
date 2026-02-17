Implemented the milestone plan end-to-end.

What was added:

Terminal input fidelity
Raw/line input envelope support (mode: "raw" | "line").
Raw key mapping (arrows, backspace, tab, enter, delete, ctrl combos) and chunked paste handling.
Terminal reattach retry behavior after attach/exit failures.
Files:
tmuxAdapter.ts
terminalManager.ts
TerminalPane.tsx
UI session persistence + restore
Added UiSessionState and persisted last workspace + selected agent.
Added IPC for get/set UI session state and file-backed storage in main process.
Startup bootstrap now restores previous workspace and preferred selected agent.
Files:
contracts.ts
ipc.ts
index.ts
ipc.ts
uiSessionState.ts
App.tsx
state.ts
Playwright smoke E2E scaffolding
Added Playwright config, smoke spec, and npm script.
Smoke test includes skip conditions for missing binaries/build artifacts.
Added data-testid hooks for stable selectors.
Files:
playwright.config.ts
smoke.spec.ts
README.md
package.json
AgentList.tsx
CreateAgentForm.tsx
Alpha artifact/documentation updates
Release workflow now uploads tag assets to GitHub Releases.
Added private alpha install section and cask deferral note.
Files:
release-macos.yml
README.md
homebrew-cask.md
Test coverage additions
Added tests for tmux key mapping/chunking and UI session restore helpers.
Updated preload/orchestrator tests for new APIs.
Files:
tmux-input.test.ts
renderer-state.test.ts
preload-api.test.ts
orchestrator-intents.test.ts
Validation run:

npm run typecheck -w apps/desktop passed.
npm run test -w apps/desktop passed (8 files, 13 tests).
Note:

I added lightweight local type stubs for Playwright at playwright-stubs.d.ts so typecheck works even before Playwright is installed in constrained environments.
To execute smoke E2E for real, run:
npm install
npm run build -w apps/desktop
npm run test:e2e:smoke -w apps/desktop
