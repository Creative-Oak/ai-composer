import fs from "node:fs";
import path from "node:path";
import { app } from "electron";
import type { UiSessionState } from "../../shared/contracts";

const defaultState: UiSessionState = {
  selectedAgentByWorkspace: {}
};

function stateFilePath(): string {
  return path.join(app.getPath("userData"), "ui-session-state.json");
}

export function readUiSessionState(): UiSessionState {
  const file = stateFilePath();
  if (!fs.existsSync(file)) {
    return defaultState;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8")) as Partial<UiSessionState>;
    return {
      lastWorkspaceId: parsed.lastWorkspaceId,
      selectedAgentByWorkspace: parsed.selectedAgentByWorkspace ?? {}
    };
  } catch {
    return defaultState;
  }
}

export function writeUiSessionState(state: UiSessionState): void {
  const file = stateFilePath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(state, null, 2), "utf8");
}
