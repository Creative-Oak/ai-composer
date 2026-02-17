import { spawn } from "node:child_process";

export interface TmuxPane {
  session: string;
  window: string;
  pane: string;
}

export interface TmuxPaneMetadata extends TmuxPane {
  paneId: string;
  paneTitle: string;
}

export interface TmuxClient {
  ensureSession(sessionName: string, cwd: string): Promise<void>;
  splitPane(sessionName: string, direction: "horizontal" | "vertical"): Promise<TmuxPane>;
  newPaneForAgent(sessionName: string, cwd: string, agentIdTag: string): Promise<TmuxPane>;
  runCommandInPane(targetPane: string, command: string): Promise<void>;
  sendInput(targetPane: string, text: string, mode: "raw" | "line"): Promise<void>;
  killPane(targetPane: string): Promise<void>;
  listPanes(sessionName: string): Promise<TmuxPane[]>;
  listPanesWithMetadata(sessionName: string): Promise<TmuxPaneMetadata[]>;
  paneExists(targetPane: string): Promise<boolean>;
  pipePaneStart(targetPane: string, outputPath: string): Promise<void>;
  pipePaneStop(targetPane: string): Promise<void>;
}

function execTmux(args: string[]): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn("tmux", args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.on("close", (code) => {
      resolve({ ok: code === 0, stdout: stdout.trim(), stderr: stderr.trim() });
    });
    child.on("error", (error) => {
      resolve({ ok: false, stdout, stderr: error.message });
    });
  });
}

function escapeSingleQuotes(value: string): string {
  return value.replace(/'/g, "'\\''");
}

export function chunkString(value: string, chunkSize: number): string[] {
  if (value.length <= chunkSize) {
    return [value];
  }
  const chunks: string[] = [];
  for (let i = 0; i < value.length; i += chunkSize) {
    chunks.push(value.slice(i, i + chunkSize));
  }
  return chunks;
}

const rawTokenMap: Record<string, string> = {
  "\u001b[A": "Up",
  "\u001b[B": "Down",
  "\u001b[C": "Right",
  "\u001b[D": "Left",
  "\u001b[3~": "Delete",
  "\u007f": "BSpace",
  "\t": "Tab",
  "\r": "Enter",
  "\n": "Enter",
  "\u0003": "C-c",
  "\u001a": "C-z",
  "\u0015": "C-u",
  "\u0011": "C-q",
  "\u0013": "C-s",
  "\u0004": "C-d"
};

export function mapRawToken(input: string): string | undefined {
  return rawTokenMap[input];
}

export class TmuxAdapter implements TmuxClient {
  async ensureSession(sessionName: string, cwd: string): Promise<void> {
    const has = await execTmux(["has-session", "-t", sessionName]);
    if (has.ok) {
      return;
    }
    const created = await execTmux(["new-session", "-d", "-s", sessionName, "-c", cwd]);
    if (!created.ok) {
      throw new Error(created.stderr || "failed to create tmux session");
    }
  }

  async splitPane(sessionName: string, direction: "horizontal" | "vertical"): Promise<TmuxPane> {
    const flag = direction === "horizontal" ? "-h" : "-v";
    const output = await execTmux([
      "split-window",
      flag,
      "-P",
      "-F",
      "#{session_name}:#{window_index}.#{pane_index}",
      "-t",
      sessionName
    ]);

    if (!output.ok) {
      throw new Error(output.stderr || "failed to split pane");
    }

    return this.parsePane(output.stdout);
  }

  async newPaneForAgent(sessionName: string, cwd: string, agentIdTag: string): Promise<TmuxPane> {
    const output = await execTmux([
      "split-window",
      "-h",
      "-c",
      cwd,
      "-P",
      "-F",
      "#{session_name}:#{window_index}.#{pane_index}",
      "-t",
      sessionName
    ]);

    if (!output.ok) {
      throw new Error(output.stderr || "failed to create dedicated pane");
    }

    const pane = this.parsePane(output.stdout);
    const target = `${pane.session}:${pane.window}.${pane.pane}`;
    await execTmux(["select-pane", "-t", target, "-T", `agent:${agentIdTag}`]);
    return pane;
  }

  async runCommandInPane(targetPane: string, command: string): Promise<void> {
    const result = await execTmux(["send-keys", "-t", targetPane, "-l", "--", command]);
    if (!result.ok) {
      throw new Error(result.stderr || "failed to run command in pane");
    }
    const enter = await execTmux(["send-keys", "-t", targetPane, "Enter"]);
    if (!enter.ok) {
      throw new Error(enter.stderr || "failed to run command in pane");
    }
  }

  async sendInput(targetPane: string, text: string, mode: "raw" | "line"): Promise<void> {
    if (mode === "raw") {
      await this.sendRaw(targetPane, text);
      return;
    }
    await this.sendLine(targetPane, text);
  }

  async killPane(targetPane: string): Promise<void> {
    const result = await execTmux(["kill-pane", "-t", targetPane]);
    if (!result.ok) {
      throw new Error(result.stderr || "failed to kill pane");
    }
  }

  async listPanes(sessionName: string): Promise<TmuxPane[]> {
    const result = await execTmux([
      "list-panes",
      "-t",
      sessionName,
      "-F",
      "#{session_name}:#{window_index}.#{pane_index}"
    ]);
    if (!result.ok) {
      return [];
    }
    return result.stdout
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => this.parsePane(line));
  }

  async listPanesWithMetadata(sessionName: string): Promise<TmuxPaneMetadata[]> {
    const result = await execTmux([
      "list-panes",
      "-t",
      sessionName,
      "-F",
      "#{session_name}:#{window_index}.#{pane_index}|#{pane_id}|#{pane_title}"
    ]);

    if (!result.ok) {
      return [];
    }

    return result.stdout
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [target, paneId, paneTitle] = line.split("|");
        const pane = this.parsePane(target ?? "");
        return {
          ...pane,
          paneId: paneId ?? "",
          paneTitle: paneTitle ?? ""
        };
      });
  }

  async paneExists(targetPane: string): Promise<boolean> {
    const result = await execTmux(["display-message", "-p", "-t", targetPane, "#{pane_id}"]);
    return result.ok;
  }

  async pipePaneStart(targetPane: string, outputPath: string): Promise<void> {
    const quotedPath = escapeSingleQuotes(outputPath);
    const result = await execTmux(["pipe-pane", "-o", "-t", targetPane, `cat >> '${quotedPath}'`]);
    if (!result.ok) {
      throw new Error(result.stderr || "failed to start pipe-pane");
    }
  }

  async pipePaneStop(targetPane: string): Promise<void> {
    const result = await execTmux(["pipe-pane", "-t", targetPane]);
    if (!result.ok) {
      throw new Error(result.stderr || "failed to stop pipe-pane");
    }
  }

  private async sendRaw(targetPane: string, data: string): Promise<void> {
    const mapped = mapRawToken(data);
    if (mapped) {
      const result = await execTmux(["send-keys", "-t", targetPane, mapped]);
      if (!result.ok) {
        throw new Error(result.stderr || "failed to send raw key");
      }
      return;
    }

    const literal = await execTmux(["send-keys", "-t", targetPane, "-l", "--", data]);
    if (!literal.ok) {
      throw new Error(literal.stderr || "failed to send raw text");
    }
  }

  private async sendLine(targetPane: string, text: string): Promise<void> {
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i] ?? "";
      for (const chunk of chunkString(line, 512)) {
        if (chunk.length === 0) {
          continue;
        }
        const result = await execTmux(["send-keys", "-t", targetPane, "-l", "--", chunk]);
        if (!result.ok) {
          throw new Error(result.stderr || "failed to send keys");
        }
      }
      if (i < lines.length - 1 || text.endsWith("\n")) {
        const enter = await execTmux(["send-keys", "-t", targetPane, "Enter"]);
        if (!enter.ok) {
          throw new Error(enter.stderr || "failed to send Enter");
        }
      }
    }
  }

  private parsePane(value: string): TmuxPane {
    const [sessionPart, panePart] = value.split(":");
    const [window, pane] = (panePart ?? "0.0").split(".");
    return {
      session: sessionPart ?? "unknown",
      window: window ?? "0",
      pane: pane ?? "0"
    };
  }
}
