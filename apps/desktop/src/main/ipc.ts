import { BrowserWindow, ipcMain } from "electron";
import type { OrchestratorIntent, UiSessionState } from "../shared/contracts";
import { IPC_CHANNELS, IPC_EVENTS } from "../shared/ipc";
import { installDependency, runPreflight } from "./bootstrap/dependencies";
import { OrchestratorService } from "./orchestrator/service";
import { TerminalManager } from "./orchestrator/terminalManager";
import { readUiSessionState, writeUiSessionState } from "./state/uiSessionState";

export function registerIpcHandlers(
  window: BrowserWindow,
  orchestrator: OrchestratorService,
  terminalManager: TerminalManager
): void {
  ipcMain.handle(IPC_CHANNELS.PREFLIGHT, async (_event, workspacePath: string) => {
    const report = await runPreflight(workspacePath);
    window.webContents.send(IPC_EVENTS.ORCHESTRATOR_EVENT, { type: "PreflightCompleted", report });
    return report;
  });

  ipcMain.handle(IPC_CHANNELS.DISPATCH_INTENT, async (_event, intent: OrchestratorIntent) => {
    return orchestrator.dispatch(intent);
  });

  ipcMain.handle(IPC_CHANNELS.OPEN_WORKSPACE, async (_event, repoPath: string) => {
    const workspace = orchestrator.openWorkspace(repoPath);
    await orchestrator.reconcileWorkspace(workspace.id);
    return workspace;
  });

  ipcMain.handle(IPC_CHANNELS.LIST_WORKSPACES, async () => {
    return orchestrator.listWorkspaces();
  });

  ipcMain.handle(IPC_CHANNELS.LIST_AGENTS, async (_event, workspaceId: string) => {
    return orchestrator.listAgents(workspaceId);
  });

  ipcMain.handle(IPC_CHANNELS.RECONCILE_WORKSPACE, async (_event, workspaceId: string) => {
    return orchestrator.reconcileWorkspace(workspaceId);
  });

  ipcMain.handle(IPC_CHANNELS.GET_UI_SESSION_STATE, async () => {
    return readUiSessionState();
  });

  ipcMain.handle(IPC_CHANNELS.SET_UI_SESSION_STATE, async (_event, state: UiSessionState) => {
    writeUiSessionState(state);
  });

  ipcMain.handle(IPC_CHANNELS.INSTALL_DEPENDENCY, async (_event, dependencyId: string) => {
    return installDependency(dependencyId, (line) => {
      window.webContents.send(IPC_EVENTS.ORCHESTRATOR_EVENT, {
        type: "CommandFailed",
        command: `install:${dependencyId}`,
        stderr: line,
        category: "provider"
      });
    });
  });

  ipcMain.handle(IPC_CHANNELS.TERMINAL_CREATE, async (_event, paneTarget: string) => {
    try {
      const sessionId = await terminalManager.attachToPane(
        paneTarget,
        (id, data) => {
          window.webContents.send(IPC_EVENTS.TERMINAL_DATA, { sessionId: id, data });
        },
        (id, code) => {
          window.webContents.send(IPC_EVENTS.TERMINAL_EXIT, { sessionId: id, code });
        }
      );
      return { sessionId };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Terminal attach failed";
      window.webContents.send(IPC_EVENTS.ORCHESTRATOR_EVENT, {
        type: "CommandFailed",
        command: `terminal:create:${paneTarget}`,
        stderr: message,
        category: "pty"
      });
      return { sessionId: "" };
    }
  });

  ipcMain.handle(
    IPC_CHANNELS.TERMINAL_WRITE,
    async (_event, sessionId: string, data: string, mode: "raw" | "line" = "line") => {
      await terminalManager.writeToPane(sessionId, data, mode);
    }
  );

  ipcMain.handle(IPC_CHANNELS.TERMINAL_RESIZE, async (_event, sessionId: string, cols: number, rows: number) => {
    terminalManager.resize(sessionId, cols, rows);
  });

  ipcMain.handle(IPC_CHANNELS.TERMINAL_CLOSE, async (_event, sessionId: string) => {
    await terminalManager.detachFromPane(sessionId);
  });
}
