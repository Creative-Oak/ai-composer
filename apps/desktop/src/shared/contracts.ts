export type ProviderId = "codex" | "claude" | "opencode";

export type AgentStatus =
  | "created"
  | "starting"
  | "running"
  | "waiting_input"
  | "failed"
  | "stopped";

export interface PaneRef {
  session: string;
  window: string;
  pane: string;
}

export interface LayoutGraph {
  version: number;
  root: {
    type: "pane" | "split";
    paneId?: string;
    direction?: "horizontal" | "vertical";
    children?: LayoutGraph["root"][];
  };
}

export interface Workspace {
  id: string;
  name: string;
  repoPath: string;
  createdAt: string;
  updatedAt: string;
}

export interface Agent {
  id: string;
  workspaceId: string;
  providerId: ProviderId;
  name: string;
  status: AgentStatus;
  cwd: string;
  paneRef?: PaneRef;
  createdAt: string;
  updatedAt: string;
}

export type ListAgentsResponse = Agent[];

export interface AgentRuntime {
  agentId: string;
  paneRef?: PaneRef;
  sessionName: string;
  attached: boolean;
  lastSeenAt: string;
}

export interface UiSessionState {
  lastWorkspaceId?: string;
  selectedAgentByWorkspace: Record<string, string | undefined>;
}

export interface TerminalInput {
  sessionId: string;
  data: string;
  mode: "raw" | "line";
}

export interface PreflightDependency {
  id: "tmux" | "brew" | "codex" | "claude" | "opencode";
  installed: boolean;
  version?: string;
  installCommand?: string;
  error?: string;
}

export interface PreflightReport {
  workspacePath: string;
  dependencies: PreflightDependency[];
  ok: boolean;
  generatedAt: string;
}

export type CreateAgentIntent = {
  type: "CreateAgent";
  workspaceId: string;
  providerId: ProviderId;
  name: string;
  cwd: string;
};

export type StartAgentIntent = {
  type: "StartAgent";
  agentId: string;
};

export type StopAgentIntent = {
  type: "StopAgent";
  agentId: string;
};

export type RestartAgentIntent = {
  type: "RestartAgent";
  agentId: string;
};

export type SplitPaneIntent = {
  type: "SplitPane";
  agentId: string;
  direction: "horizontal" | "vertical";
};

export type AttachTerminalViewIntent = {
  type: "AttachTerminalView";
  agentId: string;
  viewId: string;
};

export type SyncWorkspaceIntent = {
  type: "SyncWorkspace";
  workspaceId: string;
};

export type OrchestratorIntent =
  | CreateAgentIntent
  | StartAgentIntent
  | StopAgentIntent
  | RestartAgentIntent
  | SplitPaneIntent
  | AttachTerminalViewIntent
  | SyncWorkspaceIntent;

export type AgentStateChangedEvent = {
  type: "AgentStateChanged";
  agentId: string;
  status: AgentStatus;
  paneRef?: PaneRef;
};

export type PaneAttachedEvent = {
  type: "PaneAttached";
  agentId: string;
  pane: PaneRef;
};

export type PaneDetachedEvent = {
  type: "PaneDetached";
  agentId: string;
};

export type PreflightCompletedEvent = {
  type: "PreflightCompleted";
  report: PreflightReport;
};

export type RecoverySuggestedEvent = {
  type: "RecoverySuggested";
  workspaceId: string;
  action: "RecreatePane" | "Reattach" | "RestartAgent";
  reason: string;
};

export type ReconcileCompletedEvent = {
  type: "ReconcileCompleted";
  workspaceId: string;
  repairedAgents: string[];
  orphanPanes: string[];
};

export type CommandFailedEvent = {
  type: "CommandFailed";
  command: string;
  stderr: string;
  category: "tmux" | "pty" | "provider" | "reconcile";
};

export type OrchestratorEvent =
  | AgentStateChangedEvent
  | PaneAttachedEvent
  | PaneDetachedEvent
  | PreflightCompletedEvent
  | RecoverySuggestedEvent
  | ReconcileCompletedEvent
  | CommandFailedEvent;

export type IntentResult = {
  ok: boolean;
  error?: string;
};

export type Unsubscribe = () => void;
