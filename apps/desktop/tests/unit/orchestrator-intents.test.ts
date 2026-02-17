import { describe, expect, it } from "vitest";
import { OrchestratorService } from "../../src/main/orchestrator/service";
import { OrchestratorEventBus } from "../../src/main/orchestrator/eventBus";
import { AgentRepository, LayoutRepository, ProviderProfileRepository, WorkspaceRepository } from "../../src/main/state/repositories";
import type { TmuxClient } from "../../src/main/adapters/tmux/tmuxAdapter";
import Database from "better-sqlite3";
import { runMigrations } from "../../src/main/state/migrations";

class FakeTmux implements TmuxClient {
  live = new Set<string>(["s:0.0"]);

  async ensureSession(): Promise<void> {}
  async splitPane(): Promise<{ session: string; window: string; pane: string }> {
    return { session: "s", window: "0", pane: "1" };
  }
  async newPaneForAgent(): Promise<{ session: string; window: string; pane: string }> {
    this.live.add("s:0.1");
    return { session: "s", window: "0", pane: "1" };
  }
  async listPanes(): Promise<{ session: string; window: string; pane: string }[]> {
    return [...this.live].map((target) => {
      const [session, rest] = target.split(":");
      const [window, pane] = (rest ?? "0.0").split(".");
      return { session: session ?? "s", window: window ?? "0", pane: pane ?? "0" };
    });
  }
  async listPanesWithMetadata(): Promise<{ session: string; window: string; pane: string; paneId: string; paneTitle: string }[]> {
    return [];
  }
  async paneExists(targetPane: string): Promise<boolean> {
    return this.live.has(targetPane);
  }
  async pipePaneStart(): Promise<void> {}
  async pipePaneStop(): Promise<void> {}
  async sendInput(): Promise<void> {}
  async runCommandInPane(): Promise<void> {}
  async killPane(targetPane: string): Promise<void> {
    this.live.delete(targetPane);
  }
}

function setup() {
  const conn = new Database(":memory:");
  runMigrations(conn);
  const workspaceRepo = new WorkspaceRepository(conn);
  const agentRepo = new AgentRepository(conn);
  const layoutRepo = new LayoutRepository(conn);
  const providerRepo = new ProviderProfileRepository(conn);
  const events = new OrchestratorEventBus();
  const service = new OrchestratorService(
    workspaceRepo,
    agentRepo,
    layoutRepo,
    providerRepo,
    new FakeTmux(),
    events
  );
  return { service, workspaceRepo, agentRepo };
}

describe("orchestrator intents", () => {
  it("creates and starts agent", async () => {
    const { service, workspaceRepo, agentRepo } = setup();
    const workspace = workspaceRepo.openOrCreate(process.cwd());
    const created = await service.dispatch({
      type: "CreateAgent",
      workspaceId: workspace.id,
      providerId: "codex",
      name: "a",
      cwd: process.cwd()
    });

    expect(created.ok).toBe(true);

    const agent = agentRepo.listByWorkspace(workspace.id)[0];
    if (!agent) {
      throw new Error("expected agent to be created");
    }
    const start = await service.dispatch({ type: "StartAgent", agentId: agent.id });

    expect(start.ok).toBe(true);
    expect(agentRepo.get(agent.id)?.status).toBe("running");
    expect(service.listAgents(workspace.id)).toHaveLength(1);

    const reconcile = await service.reconcileWorkspace(workspace.id);
    expect(reconcile.ok).toBe(true);
  });
});
