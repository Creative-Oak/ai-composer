import { contextBridge, ipcRenderer } from "electron";
import type {
  Agent,
  IntentResult,
  OrchestratorEvent,
  OrchestratorIntent,
  PreflightReport,
  UiSessionState,
  Unsubscribe,
  Workspace
} from "../shared/contracts";
import { IPC_CHANNELS, IPC_EVENTS } from "../shared/ipc";

export interface BeamApi {
  preflight: (workspacePath: string) => Promise<PreflightReport>;
  dispatchIntent: (intent: OrchestratorIntent) => Promise<IntentResult>;
  openWorkspace: (path: string) => Promise<Workspace>;
  listWorkspaces: () => Promise<Workspace[]>;
  listAgents: (workspaceId: string) => Promise<Agent[]>;
  reconcileWorkspace: (workspaceId: string) => Promise<{ ok: boolean; repairedAgents: string[] }>;
  getUiSessionState: () => Promise<UiSessionState>;
  setUiSessionState: (state: UiSessionState) => Promise<void>;
  installDependency: (dependencyId: string) => Promise<IntentResult>;
  subscribeEvents: (handler: (event: OrchestratorEvent) => void) => Unsubscribe;
  createTerminal: (pane: string) => Promise<{ sessionId: string }>;
  writeTerminal: (sessionId: string, data: string, mode?: "raw" | "line") => Promise<void>;
  resizeTerminal: (sessionId: string, cols: number, rows: number) => Promise<void>;
  closeTerminal: (sessionId: string) => Promise<void>;
  onTerminalData: (handler: (sessionId: string, data: string) => void) => Unsubscribe;
  onTerminalExit: (handler: (sessionId: string, code: number) => void) => Unsubscribe;
}

const api: BeamApi = {
  preflight: (workspacePath) => ipcRenderer.invoke(IPC_CHANNELS.PREFLIGHT, workspacePath),
  dispatchIntent: (intent) => ipcRenderer.invoke(IPC_CHANNELS.DISPATCH_INTENT, intent),
  openWorkspace: (path) => ipcRenderer.invoke(IPC_CHANNELS.OPEN_WORKSPACE, path),
  listWorkspaces: () => ipcRenderer.invoke(IPC_CHANNELS.LIST_WORKSPACES),
  listAgents: (workspaceId) => ipcRenderer.invoke(IPC_CHANNELS.LIST_AGENTS, workspaceId),
  reconcileWorkspace: (workspaceId) => ipcRenderer.invoke(IPC_CHANNELS.RECONCILE_WORKSPACE, workspaceId),
  getUiSessionState: () => ipcRenderer.invoke(IPC_CHANNELS.GET_UI_SESSION_STATE),
  setUiSessionState: (state) => ipcRenderer.invoke(IPC_CHANNELS.SET_UI_SESSION_STATE, state),
  installDependency: (dependencyId) => ipcRenderer.invoke(IPC_CHANNELS.INSTALL_DEPENDENCY, dependencyId),
  subscribeEvents: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: OrchestratorEvent) => {
      handler(payload);
    };
    ipcRenderer.on(IPC_EVENTS.ORCHESTRATOR_EVENT, listener);
    return () => ipcRenderer.removeListener(IPC_EVENTS.ORCHESTRATOR_EVENT, listener);
  },
  createTerminal: (pane) => ipcRenderer.invoke(IPC_CHANNELS.TERMINAL_CREATE, pane),
  writeTerminal: (sessionId, data, mode = "line") =>
    ipcRenderer.invoke(IPC_CHANNELS.TERMINAL_WRITE, sessionId, data, mode),
  resizeTerminal: (sessionId, cols, rows) =>
    ipcRenderer.invoke(IPC_CHANNELS.TERMINAL_RESIZE, sessionId, cols, rows),
  closeTerminal: (sessionId) => ipcRenderer.invoke(IPC_CHANNELS.TERMINAL_CLOSE, sessionId),
  onTerminalData: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { sessionId: string; data: string }) => {
      handler(payload.sessionId, payload.data);
    };
    ipcRenderer.on(IPC_EVENTS.TERMINAL_DATA, listener);
    return () => ipcRenderer.removeListener(IPC_EVENTS.TERMINAL_DATA, listener);
  },
  onTerminalExit: (handler) => {
    const listener = (_event: Electron.IpcRendererEvent, payload: { sessionId: string; code: number }) => {
      handler(payload.sessionId, payload.code);
    };
    ipcRenderer.on(IPC_EVENTS.TERMINAL_EXIT, listener);
    return () => ipcRenderer.removeListener(IPC_EVENTS.TERMINAL_EXIT, listener);
  }
};

contextBridge.exposeInMainWorld("beam", api);
