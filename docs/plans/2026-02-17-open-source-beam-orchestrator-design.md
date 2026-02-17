# Open-Source Beam-Like Orchestrator Design

Date: 2026-02-17
Status: Approved for implementation planning

## Goal

Build an open-source, macOS-first desktop app that helps developers run multiple AI coding agents in parallel with a strong in-app terminal experience, shared project memory, and workspace orchestration.

This is intentionally not a terminal emulator from scratch in v1. The app will orchestrate `tmux` as the execution substrate and expose a click-first UX so users do not need to remember `tmux` commands.

## Product Direction (Locked Decisions)

1. Scope: macOS only for v1.
2. Experience: desktop app first.
3. Backend: `tmux` only for v1.
4. Terminal UX: embedded terminal in app window.
5. Stack: Electron + `xterm.js` + `node-pty`.
6. Dependency setup: app-guided install with explicit user consent.

## Problem Statement

Developers want to run several AI coding agents in parallel across one or more repositories, with persistent context and low cognitive overhead. Raw terminal multiplexers and CLI flows can do this, but they are difficult for many users to configure, remember, and recover when sessions drift.

The product should provide:

1. Parallel agent management.
2. Durable and restorable workspaces/layouts.
3. Shared per-project memory files usable by any agent.
4. A terminal experience strong enough for daily development.

## Non-Goals (v1)

1. Windows/Linux support.
2. Custom terminal emulation engine.
3. Remote/cloud execution.
4. Multi-user collaboration sync.
5. Multiple multiplex backends (`zellij` deferred to v2+).
6. Deep AI output interpretation beyond lightweight status signaling.

## Architecture Overview

The system has four primary layers:

1. Electron Desktop App
2. Local Orchestrator Service (Node process, launched by app)
3. `tmux` Runtime
4. Local State + Filesystem Memory

High-level flow:

1. User opens workspace in app.
2. App loads desired workspace state from SQLite.
3. Orchestrator reconciles desired state with actual `tmux` sessions/windows/panes.
4. Embedded terminal views attach to pane streams.
5. UI actions emit typed intents; orchestrator translates intents to idempotent `tmux` operations.

## Core Components

### 1) Desktop UI (Electron Renderer)

Responsibilities:

1. Workspace/project selection.
2. Agent cards and pane layout controls.
3. Embedded terminal tabs/panes (`xterm.js`).
4. Memory viewer/editor actions.
5. Status badges and actionable errors.

UX principle:

Users operate through buttons, menus, and context actions. Keyboard shortcuts are optional accelerators, not required for basic operation.

### 2) Orchestrator (Electron Main + Worker)

Responsibilities:

1. Lifecycle control for sessions, panes, and agents.
2. Intent handling and command execution.
3. Health checks and reconciliation loops.
4. Event publishing back to UI.
5. Bootstrap/preflight dependency checks.

Each user action is converted to an intent:

1. `CreateAgent`
2. `StartAgent`
3. `StopAgent`
4. `RestartAgent`
5. `SplitPane`
6. `AttachTerminalView`
7. `SyncWorkspace`

The orchestrator is the only component that shells out to `tmux` and provider CLIs.

### 3) PTY and Terminal Bridge

Implementation:

1. `node-pty` provides process/PTY bridge.
2. `xterm.js` renders terminal content.
3. Bridge attaches terminal views to `tmux` panes.

Terminal quality targets:

1. Correct resize behavior.
2. Stable long-running stream rendering.
3. Compatible ANSI color/control handling.
4. Copy/paste and scrollback support.

### 4) State Layer

Storage:

1. SQLite for structured app state.
2. Project-local Markdown files for shared memory.

Suggested SQLite entities:

1. `workspaces`
2. `agents`
3. `layouts`
4. `provider_profiles`
5. `events` (optional compact event history)

## Workspace and Layout Model

Persist logical topology, not pixel-perfect geometry.

A workspace includes:

1. Repository path
2. Agent definitions
3. Logical pane graph
4. Provider mapping
5. Last known runtime state

Restore flow:

1. Load workspace model.
2. Recreate or reconcile `tmux` graph.
3. Rebind terminal views.
4. Mark any unresolved panes as recoverable errors with one-click fixes.

## Agent Provider Model

v1 providers:

1. Claude Code launcher
2. Codex launcher

Provider adapter contract:

1. Binary detection (`which` and version check)
2. Launch command template
3. Environment variable policy
4. Optional startup prompt bootstrap
5. Expected readiness signals (best-effort)

Agent runtime state machine:

1. `created`
2. `starting`
3. `running`
4. `waiting_input`
5. `failed`
6. `stopped`

## Shared Memory Design

Memory is repo-local and tool-agnostic:

1. `.beam/memory/overview.md`
2. `.beam/memory/decisions.md`
3. `.beam/memory/tasks.md`

Rules:

1. App creates missing memory files on first use.
2. Provider bootstrap tells agents where memory lives.
3. Users can append notes from UI directly.
4. Files remain normal Markdown so they can be version controlled.

## Dependency Bootstrap and Install UX

The app can install dependencies, but only with explicit consent.

Preflight check on workspace open:

1. `tmux` presence/version
2. Homebrew presence
3. Provider CLI availability
4. Basic repo permissions

If missing dependencies are found:

1. Show a clear list of missing items.
2. Show exact install command before run.
3. Require user confirmation.
4. Stream install logs in-app.
5. Report success/failure per dependency.
6. Offer retry and manual instructions fallback.

Install strategy:

1. Prefer Homebrew for predictable macOS install path.
2. Never silently elevate privileges.
3. Cache successful checks to avoid repeated prompts.

## Error Handling and Recovery

Failure classes:

1. Dependency missing
2. Provider binary misconfigured
3. Pane/session drift
4. `tmux` command failures
5. App restart/crash

Recovery model:

1. Health reconciliation loop compares desired vs actual state.
2. Drift triggers recoverable actions (`Recreate Pane`, `Reattach`, `Restart Agent`).
3. App restart triggers runtime scan and rebinding without killing running agents.
4. Every error includes direct remediation from UI.

## Security and Safety Considerations

1. Run everything locally by default.
2. Scope commands to workspace context.
3. Show commands before dependency installation.
4. Avoid hidden destructive actions.
5. Log command execution metadata for debugging (without capturing sensitive terminal content unless user opts in).

## Testing Strategy

### Unit Tests

1. Intent-to-command translation.
2. State machine transitions.
3. Layout reconciliation logic.
4. Provider adapter validation.

### Integration Tests

1. Ephemeral `tmux` session lifecycle.
2. Create/start/stop/restart agent flows.
3. Workspace restore after app relaunch.
4. Missing dependency and bootstrap paths.

### UI/E2E Tests

1. New workspace flow.
2. Launch two concurrent agents.
3. Split and rearrange panes.
4. Recover from simulated pane loss.

### Soak Test

1. Run 6-10 concurrent panes over extended duration.
2. Monitor rendering stability and orchestrator memory usage.

## Phased Delivery Plan

### Phase 1: Foundation

1. Electron shell, navigation, workspace model.
2. SQLite wiring.
3. Preflight dependency checks.
4. `tmux` command adapter skeleton.

### Phase 2: Core Orchestration

1. Create/manage workspace sessions.
2. Agent lifecycle actions.
3. Basic pane graph and restoration.
4. Provider adapters for Claude/Codex.

### Phase 3: Embedded Terminal Quality

1. `xterm.js` + `node-pty` integration.
2. Resize, scrollback, copy/paste.
3. Stable attach/detach behavior.

### Phase 4: Memory + Recovery

1. `.beam/memory` management.
2. UI memory actions.
3. Drift detection and one-click remediation.
4. Crash/relaunch rehydration.

### Phase 5: Hardening

1. Integration and soak tests.
2. Error UX polish.
3. Packaging and onboarding improvements.

## Open Questions (Deferred)

1. When to add `zellij` backend support.
2. Optional external terminal attach workflows.
3. Plugin model for additional providers.
4. Telemetry policy for opt-in diagnostics.

## Success Metrics (v1)

1. Time to first parallel two-agent session under 10 minutes on fresh machine.
2. 90 percent+ successful workspace restore after restart in test suite.
3. Zero required `tmux` command knowledge for primary workflows.
4. Stable multi-hour sessions without terminal rendering degradation.

