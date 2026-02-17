import { spawn } from "node:child_process";
import type { IntentResult, PreflightDependency, PreflightReport } from "../../shared/contracts";

export const dependencyInstallMap: Record<string, string> = {
  tmux: "brew install tmux",
  codex: "brew install codex",
  claude: "brew install claude",
  opencode: "brew install opencode"
};

function runCapture(command: string, args: string[]): Promise<{ ok: boolean; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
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

async function detectBinary(id: PreflightDependency["id"]): Promise<PreflightDependency> {
  if (id === "brew") {
    const result = await runCapture("brew", ["--version"]);
    return {
      id,
      installed: result.ok,
      version: result.ok ? result.stdout.split("\n")[0] : undefined,
      error: result.ok ? undefined : result.stderr
    };
  }

  const result = await runCapture("which", [id]);
  if (!result.ok) {
    return {
      id,
      installed: false,
      installCommand: dependencyInstallMap[id],
      error: result.stderr || `${id} not found`
    };
  }

  const versionResult = await runCapture(id, ["--version"]);
  return {
    id,
    installed: true,
    version: versionResult.ok ? versionResult.stdout.split("\n")[0] : "installed",
    installCommand: dependencyInstallMap[id]
  };
}

export async function runPreflight(workspacePath: string): Promise<PreflightReport> {
  const deps: PreflightDependency["id"][] = ["brew", "tmux", "codex", "claude", "opencode"];
  const dependencies = await Promise.all(deps.map((dep) => detectBinary(dep)));
  return {
    workspacePath,
    dependencies,
    ok: dependencies.every((dep) => dep.installed),
    generatedAt: new Date().toISOString()
  };
}

export async function installDependency(
  dependencyId: string,
  onLog: (line: string) => void
): Promise<IntentResult> {
  const command = dependencyInstallMap[dependencyId];
  if (!command) {
    return { ok: false, error: `Unsupported dependency: ${dependencyId}` };
  }

  const child = spawn("/bin/zsh", ["-lc", command], { stdio: ["ignore", "pipe", "pipe"] });

  return new Promise((resolve) => {
    child.stdout.on("data", (chunk: Buffer) => {
      onLog(chunk.toString("utf8"));
    });
    child.stderr.on("data", (chunk: Buffer) => {
      onLog(chunk.toString("utf8"));
    });
    child.on("close", (code) => {
      resolve(code === 0 ? { ok: true } : { ok: false, error: `Install failed with code ${code ?? -1}` });
    });
    child.on("error", (error) => {
      resolve({ ok: false, error: error.message });
    });
  });
}
