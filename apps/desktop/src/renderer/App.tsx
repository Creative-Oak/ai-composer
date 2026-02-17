import { useEffect, useMemo, useState } from "react";
import type {
  Agent,
  OrchestratorEvent,
  OrchestratorIntent,
  PreflightReport,
  UiSessionState,
  Workspace
} from "../shared/contracts";
import { PreflightPanel } from "./components/PreflightPanel";
import { TerminalPane } from "./components/TerminalPane";
import { AgentList } from "./components/AgentList";
import { CreateAgentForm } from "./components/CreateAgentForm";
import { applyEventToAgents } from "./state";

function paneTarget(agent: Agent | undefined): string | undefined {
  if (!agent?.paneRef) {
    return undefined;
  }
  return `${agent.paneRef.session}:${agent.paneRef.window}.${agent.paneRef.pane}`;
}

function mergeSessionState(
  current: UiSessionState,
  workspace: Workspace | undefined,
  selectedAgentId: string | undefined
): UiSessionState {
  if (!workspace) {
    return current;
  }
  return {
    lastWorkspaceId: workspace.id,
    selectedAgentByWorkspace: {
      ...current.selectedAgentByWorkspace,
      [workspace.id]: selectedAgentId
    }
  };
}

export function App(): JSX.Element {
  const [workspacePath, setWorkspacePath] = useState("");
  const [workspace, setWorkspace] = useState<Workspace | undefined>(undefined);
  const [report, setReport] = useState<PreflightReport | undefined>(undefined);
  const [events, setEvents] = useState<OrchestratorEvent[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string | undefined>(undefined);
  const [uiSessionState, setUiSessionState] = useState<UiSessionState>({ selectedAgentByWorkspace: {} });
  const [bootstrapped, setBootstrapped] = useState(false);

  const loadAgents = async (workspaceId: string, preferredAgentId?: string): Promise<void> => {
    const snapshot = await window.beam.listAgents(workspaceId);
    setAgents(snapshot);

    if (preferredAgentId && snapshot.some((agent) => agent.id === preferredAgentId)) {
      setSelectedAgentId(preferredAgentId);
      return;
    }

    setSelectedAgentId(snapshot[0]?.id);
  };

  const openWorkspaceByPath = async (repoPath: string, preferredAgentId?: string): Promise<void> => {
    const opened = await window.beam.openWorkspace(repoPath);
    setWorkspace(opened);
    setWorkspacePath(opened.repoPath);
    await window.beam.reconcileWorkspace(opened.id);
    await loadAgents(opened.id, preferredAgentId);
  };

  useEffect(() => {
    const unsubscribe = window.beam.subscribeEvents((event) => {
      setEvents((prev) => [event, ...prev].slice(0, 30));
      setAgents((prev) => applyEventToAgents(prev, event));

      if (event.type === "PreflightCompleted") {
        setReport(event.report);
      }

      if (event.type === "ReconcileCompleted" && workspace && event.workspaceId === workspace.id) {
        void loadAgents(workspace.id, selectedAgentId);
      }
    });
    return unsubscribe;
  }, [workspace, selectedAgentId]);

  useEffect(() => {
    if (!selectedAgentId && agents.length > 0) {
      const [firstAgent] = agents;
      setSelectedAgentId(firstAgent?.id);
      return;
    }
    if (selectedAgentId && !agents.some((agent) => agent.id === selectedAgentId)) {
      setSelectedAgentId(agents[0]?.id);
    }
  }, [agents, selectedAgentId]);

  useEffect(() => {
    let canceled = false;

    const bootstrap = async (): Promise<void> => {
      const session = await window.beam.getUiSessionState();
      if (canceled) {
        return;
      }
      setUiSessionState(session);

      if (!session.lastWorkspaceId) {
        setBootstrapped(true);
        return;
      }

      const workspaces = await window.beam.listWorkspaces();
      const last = workspaces.find((entry) => entry.id === session.lastWorkspaceId);
      if (!last) {
        setBootstrapped(true);
        return;
      }

      const preferred = session.selectedAgentByWorkspace[last.id];
      try {
        await openWorkspaceByPath(last.repoPath, preferred);
      } catch {
        // ignore bootstrap failure and allow manual open
      } finally {
        if (!canceled) {
          setBootstrapped(true);
        }
      }
    };

    void bootstrap();

    return () => {
      canceled = true;
    };
  }, []);

  useEffect(() => {
    if (!bootstrapped) {
      return;
    }
    setUiSessionState((current) => {
      const next = mergeSessionState(current, workspace, selectedAgentId);
      void window.beam.setUiSessionState(next);
      return next;
    });
  }, [bootstrapped, workspace, selectedAgentId]);

  const selectedAgent = useMemo(
    () => agents.find((agent) => agent.id === selectedAgentId),
    [agents, selectedAgentId]
  );

  const selectedPaneTarget = paneTarget(selectedAgent);

  const openWorkspace = async (): Promise<void> => {
    if (!workspacePath) {
      return;
    }
    await openWorkspaceByPath(workspacePath);
  };

  const runPreflight = async (): Promise<void> => {
    if (!workspacePath) {
      return;
    }
    const result = await window.beam.preflight(workspacePath);
    setReport(result);
  };

  const installDependency = async (id: string): Promise<void> => {
    await window.beam.installDependency(id);
    await runPreflight();
  };

  const dispatch = async (intent: OrchestratorIntent): Promise<void> => {
    const result = await window.beam.dispatchIntent(intent);
    if (!result.ok) {
      setEvents((prev) => [
        {
          type: "CommandFailed",
          command: intent.type,
          stderr: result.error ?? "Unknown error",
          category: "tmux"
        },
        ...prev
      ]);
    }
  };

  const createAgent = async (input: { providerId: Agent["providerId"]; name: string; cwd: string }): Promise<void> => {
    if (!workspace) {
      return;
    }
    await dispatch({
      type: "CreateAgent",
      workspaceId: workspace.id,
      providerId: input.providerId,
      name: input.name,
      cwd: input.cwd
    });
    await loadAgents(workspace.id, selectedAgentId);
  };

  return (
    <main className="app">
      <header className="header">
        <h1>AI Composer</h1>
        <p>tmux-backed multi-agent orchestration for Codex, Claude, and OpenCode.</p>
      </header>

      <section className="panel controls">
        <label htmlFor="workspacePath">Workspace path</label>
        <div className="row">
          <input
            id="workspacePath"
            data-testid="workspace-path-input"
            value={workspacePath}
            onChange={(event) => setWorkspacePath(event.target.value)}
            placeholder="/path/to/repository"
          />
          <button type="button" data-testid="open-workspace-btn" onClick={openWorkspace}>
            Open workspace
          </button>
          <button type="button" onClick={runPreflight}>
            Run preflight
          </button>
        </div>
        {workspace ? <p data-testid="workspace-name">Workspace: {workspace.name}</p> : null}
      </section>

      <PreflightPanel report={report} onInstall={installDependency} />

      <section className="panel controls">
        <h2>Create agent</h2>
        <CreateAgentForm defaultCwd={workspace?.repoPath ?? workspacePath} onCreate={createAgent} />
      </section>

      <section className="panel controls">
        <h2>Agents</h2>
        <AgentList agents={agents} selectedAgentId={selectedAgentId} onSelect={setSelectedAgentId} />
        <div className="row actions">
          <button
            type="button"
            disabled={!selectedAgent}
            onClick={() => (selectedAgent ? dispatch({ type: "StartAgent", agentId: selectedAgent.id }) : undefined)}
          >
            Start
          </button>
          <button
            type="button"
            disabled={!selectedAgent}
            onClick={() => (selectedAgent ? dispatch({ type: "StopAgent", agentId: selectedAgent.id }) : undefined)}
          >
            Stop
          </button>
          <button
            type="button"
            disabled={!selectedAgent}
            onClick={() =>
              selectedAgent ? dispatch({ type: "RestartAgent", agentId: selectedAgent.id }) : undefined
            }
          >
            Restart
          </button>
          <button
            type="button"
            disabled={!selectedAgent}
            onClick={() =>
              selectedAgent
                ? dispatch({ type: "SplitPane", agentId: selectedAgent.id, direction: "horizontal" })
                : undefined
            }
          >
            Split pane
          </button>
        </div>
      </section>

      <section className="panel terminal-panel">
        <h2>Embedded terminal</h2>
        {selectedPaneTarget ? (
          <>
            <p data-testid="terminal-target">
              Bound to <code>{selectedPaneTarget}</code>
            </p>
            <TerminalPane paneTarget={selectedPaneTarget} />
          </>
        ) : (
          <p className="muted">No active pane yet for selected agent. Start the agent to attach terminal.</p>
        )}
      </section>

      <section className="panel logs">
        <h2>Events</h2>
        <ul>
          {events.map((event, index) => (
            <li key={`${event.type}-${index}`}>
              <code>{JSON.stringify(event)}</code>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
