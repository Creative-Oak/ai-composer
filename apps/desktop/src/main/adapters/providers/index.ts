import type { ProviderId } from "../../../shared/contracts";

export interface ProviderCommand {
  binary: string;
  args: string[];
  env: Record<string, string>;
}

export function buildProviderCommand(providerId: ProviderId, cwd: string): ProviderCommand {
  const memoryHint =
    "Read and update .beam/memory/overview.md, .beam/memory/decisions.md, and .beam/memory/tasks.md when relevant.";

  if (providerId === "codex") {
    return {
      binary: "codex",
      args: ["--cwd", cwd, "--prompt", memoryHint],
      env: {}
    };
  }

  if (providerId === "claude") {
    return {
      binary: "claude",
      args: ["code", "--cwd", cwd, "--append-system-prompt", memoryHint],
      env: {}
    };
  }

  return {
    binary: "opencode",
    args: ["--cwd", cwd, "--instruction", memoryHint],
    env: {}
  };
}
