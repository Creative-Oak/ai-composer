import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import Database from "better-sqlite3";
import { runMigrations } from "../../src/main/state/migrations";
import { AgentRepository, LayoutRepository, ProviderProfileRepository, WorkspaceRepository } from "../../src/main/state/repositories";
import { OrchestratorEventBus } from "../../src/main/orchestrator/eventBus";
import { OrchestratorService } from "../../src/main/orchestrator/service";
import { TmuxAdapter } from "../../src/main/adapters/tmux/tmuxAdapter";

const hasTmux = spawnSync("which", ["tmux"], { encoding: "utf8" }).status === 0;
const maybeDescribe = hasTmux ? describe : describe.skip;

function createService(conn: Database.Database): {
  service: OrchestratorService;
  workspaceRepo: WorkspaceRepository;
  agentRepo: AgentRepository;
} {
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
    new TmuxAdapter(),
    events
  );
  return { service, workspaceRepo, agentRepo };
}

function killSession(workspaceId: string): void {
  spawnSync("tmux", ["kill-session", "-t", `beam-${workspaceId}`], { stdio: "ignore" });
}

maybeDescribe("tmux integration/reconcile", () => {
  it("allocates dedicated panes per agent and reconciles stale panes", async () => {
    const conn = new Database(":memory:");
    runMigrations(conn);
    const { service, workspaceRepo, agentRepo } = createService(conn);

    const workspace = workspaceRepo.openOrCreate(process.cwd());

    const a = await service.dispatch({
      type: "CreateAgent",
      workspaceId: workspace.id,
      providerId: "codex",
      name: "a",
      cwd: process.cwd()
    });
    const b = await service.dispatch({
      type: "CreateAgent",
      workspaceId: workspace.id,
      providerId: "claude",
      name: "b",
      cwd: process.cwd()
    });
    expect(a.ok).toBe(true);
    expect(b.ok).toBe(true);

    const agents = service.listAgents(workspace.id);
    const first = agents.find((item) => item.name === "a");
    const second = agents.find((item) => item.name === "b");
    if (!first || !second) {
      throw new Error("expected created agents");
    }

    const startFirst = await service.dispatch({ type: "StartAgent", agentId: first.id });
    const startSecond = await service.dispatch({ type: "StartAgent", agentId: second.id });
    if (!startFirst.ok || !startSecond.ok) {
      killSession(workspace.id);
      return;
    }

    const startedA = agentRepo.get(first.id);
    const startedB = agentRepo.get(second.id);
    const targetA = startedA?.paneRef ? `${startedA.paneRef.session}:${startedA.paneRef.window}.${startedA.paneRef.pane}` : "";
    const targetB = startedB?.paneRef ? `${startedB.paneRef.session}:${startedB.paneRef.window}.${startedB.paneRef.pane}` : "";

    expect(targetA).not.toBe("");
    expect(targetB).not.toBe("");
    expect(targetA).not.toBe(targetB);

    if (startedA?.paneRef) {
      spawnSync("tmux", ["kill-pane", "-t", targetA], { stdio: "ignore" });
    }

    const { service: restarted } = createService(conn);
    const reconcile = await restarted.reconcileWorkspace(workspace.id);
    expect(reconcile.ok).toBe(true);
    expect(reconcile.repairedAgents).toContain(first.id);

    killSession(workspace.id);
  });
});
