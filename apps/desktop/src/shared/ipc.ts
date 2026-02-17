export const IPC_CHANNELS = {
  PREFLIGHT: "beam:preflight",
  DISPATCH_INTENT: "beam:dispatch-intent",
  OPEN_WORKSPACE: "beam:open-workspace",
  LIST_WORKSPACES: "beam:list-workspaces",
  LIST_AGENTS: "beam:list-agents",
  RECONCILE_WORKSPACE: "beam:reconcile-workspace",
  GET_UI_SESSION_STATE: "beam:get-ui-session-state",
  SET_UI_SESSION_STATE: "beam:set-ui-session-state",
  INSTALL_DEPENDENCY: "beam:install-dependency",
  EVENTS_SUBSCRIBE: "beam:events-subscribe",
  TERMINAL_CREATE: "beam:terminal-create",
  TERMINAL_WRITE: "beam:terminal-write",
  TERMINAL_RESIZE: "beam:terminal-resize",
  TERMINAL_CLOSE: "beam:terminal-close"
} as const;

export const IPC_EVENTS = {
  ORCHESTRATOR_EVENT: "beam:event",
  TERMINAL_DATA: "beam:terminal-data",
  TERMINAL_EXIT: "beam:terminal-exit"
} as const;
