import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import type { TmuxClient } from "../adapters/tmux/tmuxAdapter";

export interface TerminalSession {
  id: string;
  paneTarget: string;
  outputPath: string;
  tail: ReturnType<typeof spawn>;
}

export class TerminalManager {
  private readonly sessions = new Map<string, TerminalSession>();
  private readonly outputDir: string;

  constructor(private readonly tmux: TmuxClient) {
    this.outputDir = path.join(os.tmpdir(), "ai-composer-terminal-bridge");
    fs.mkdirSync(this.outputDir, { recursive: true });
  }

  async attachToPane(
    paneTarget: string,
    onData: (sessionId: string, data: string) => void,
    onExit: (sessionId: string, code: number) => void
  ): Promise<string> {
    const id = crypto.randomUUID();
    const outputPath = path.join(this.outputDir, `${id}.log`);
    fs.writeFileSync(outputPath, "", "utf8");

    await this.tmux.pipePaneStart(paneTarget, outputPath);

    const tail = spawn("tail", ["-n", "+1", "-F", outputPath], {
      stdio: ["ignore", "pipe", "pipe"]
    });

    tail.stdout?.on("data", (chunk: Buffer) => {
      onData(id, chunk.toString("utf8"));
    });

    tail.on("close", (code) => {
      this.sessions.delete(id);
      onExit(id, code ?? 0);
    });

    this.sessions.set(id, { id, paneTarget, outputPath, tail });
    return id;
  }

  async writeToPane(sessionId: string, data: string, mode: "raw" | "line"): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return;
    }
    await this.tmux.sendInput(session.paneTarget, data, mode);
  }

  resize(_sessionId: string, _cols: number, _rows: number): void {
    // tmux panes are managed by tmux sizing rules; keep API compatibility with renderer.
  }

  async detachFromPane(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return;
    }

    try {
      await this.tmux.pipePaneStop(session.paneTarget);
    } catch {
      // best-effort cleanup
    }

    session.tail.kill();
    this.sessions.delete(sessionId);

    try {
      fs.unlinkSync(session.outputPath);
    } catch {
      // best-effort cleanup
    }
  }

  async closeAll(): Promise<void> {
    const ids = [...this.sessions.keys()];
    for (const id of ids) {
      await this.detachFromPane(id);
    }
  }
}
