# E2E Smoke

Run smoke test after building desktop app:

1. `npm run build -w apps/desktop`
2. `npm run test:e2e:smoke -w apps/desktop`

The smoke test skips automatically if required binaries are missing (`tmux`, `codex`, `claude`) or if desktop build artifacts are unavailable.
