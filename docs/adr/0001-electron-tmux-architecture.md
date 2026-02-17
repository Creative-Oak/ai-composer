# ADR 0001: Electron + tmux Architecture

## Status
Accepted

## Context

v1 targets macOS and must provide a high-quality embedded terminal while orchestrating multiple AI coding agents without requiring users to know `tmux` keybindings.

## Decision

Use Electron as desktop shell, `xterm.js` + `node-pty` for in-app terminal rendering/PTY bridge, and `tmux` as the only orchestration backend in v1.

## Consequences

- Faster delivery and lower risk versus building a custom terminal emulator.
- Reliable multiplexing and session recovery by relying on `tmux` primitives.
- Backend abstraction can add `zellij` later without changing UI contract.
