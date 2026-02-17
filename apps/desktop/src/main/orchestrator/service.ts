import fs from "node:fs";
import path from "node:path";
import type { Agent, IntentResult, OrchestratorIntent, PaneRef } from "../../shared/contracts";
import { buildProviderCommand } from "../adapters/providers/index";
import type { TmuxClient } from "../adapters/tmux/tmuxAdapter";
import { AgentRepository, LayoutRepository, ProviderProfileRepository, WorkspaceRepository } from "../state/repositories";
import { OrchestratorEventBus } from "./eventBus";

function paneTarget(pane: PaneRef): string {
  return `${pane.session}:${pane.window}.${pane.pane}`;
}

function sessionNameForWorkspace(workspaceId: string): string {
  return `beam-${workspaceId}`;
}

export class OrchestratorService {
  constructor(
    private readonly workspaceRepo: WorkspaceRepository,
    private readonly agentRepo: AgentRepository,
    private readonly layoutRepo: LayoutRepository,
    private readonly providerProfileRepo: ProviderProfileRepository,
    private readonly tmux: TmuxClient,
    private readonly events: OrchestratorEventBus
  ) {}

  openWorkspace(repoPath: string) {
    const workspace = this.workspaceRepo.openOrCreate(repoPath);
    this.ensureMemoryFiles(repoPath);
    return workspace;
  }

  listWorkspaces() {
    return this.workspaceRepo.list();
  }

  listAgents(workspaceId: string) {
    return this.agentRepo.listByWorkspace(workspaceId);
  }

  async reconcileWorkspace(workspaceId: string): Promise<{ ok: boolean; repairedAgents: string[] }> {
    try {
      const agents = this.agentRepo.listByWorkspace(workspaceId);
      const repairedAgents: string[] = [];
      const orphanPanes: string[] = [];

      if (agents.length === 0) {
        this.events.publish({
          type: "ReconcileCompleted",
          workspaceId,
          repairedAgents,
          orphanPanes
        });
        return { ok: true, repairedAgents };
      }

      const sessionName = sessionNameForWorkspace(workspaceId);
      const panes = await this.tmux.listPanes(sessionName);
      const liveTargets = new Set<string>(panes.map((pane) => paneTarget(pane)));
      const claimedTargets = new Set<string>();

      for (const agent of agents) {
        if (!agent.paneRef) {
          continue;
        }

        const target = paneTarget(agent.paneRef);
        const live = liveTargets.has(target);

        if (live) {
          claimedTargets.add(target);
          this.agentRepo.updateAttachment(agent.id, true);
          continue;
        }

        this.agentRepo.updatePane(agent.id, undefined, false);
        this.agentRepo.updateStatus(agent.id, agent.status === "running" || agent.status === "starting" ? "failed" : "stopped");
        repairedAgents.push(agent.id);
      }

      for (const target of liveTargets) {
        if (!claimedTargets.has(target)) {
          orphanPanes.push(target);
        }
      }

      this.events.publish({
        type: "ReconcileCompleted",
        workspaceId,
        repairedAgents,
        orphanPanes
      });

      return { ok: true, repairedAgents };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown reconcile error";
      this.events.publish({
        type: "CommandFailed",
        command: `ReconcileWorkspace:${workspaceId}`,
        stderr: message,
        category: "reconcile"
      });
      return { ok: false, repairedAgents: [] };
    }
  }

  async dispatch(intent: OrchestratorIntent): Promise<IntentResult> {
    try {
      switch (intent.type) {
        case "CreateAgent": {
          const created = this.agentRepo.create({
            workspaceId: intent.workspaceId,
            providerId: intent.providerId,
            name: intent.name,
            cwd: intent.cwd
          });
          this.events.publish({
            type: "AgentStateChanged",
            agentId: created.id,
            status: "created",
            paneRef: created.paneRef
          });
          return { ok: true };
        }
        case "StartAgent": {
          const agent = this.agentRepo.get(intent.agentId);
          if (!agent) {
            return { ok: false, error: "Agent not found" };
          }

          const sessionName = sessionNameForWorkspace(agent.workspaceId);
          await this.tmux.ensureSession(sessionName, agent.cwd);

          let pane: PaneRef | undefined;
          if (agent.paneRef && (await this.tmux.paneExists(paneTarget(agent.paneRef)))) {
            pane = agent.paneRef;
          } else {
            pane = await this.allocateDedicatedPane(agent, sessionName);
            this.agentRepo.updatePane(agent.id, pane, false);
          }

          this.agentRepo.updateStatus(agent.id, "starting");
          this.events.publish({ type: "PaneAttached", agentId: agent.id, pane });
          this.events.publish({ type: "AgentStateChanged", agentId: agent.id, status: "starting", paneRef: pane });

          const providerCommand = buildProviderCommand(agent.providerId, agent.cwd);
          const fullCommand = [providerCommand.binary, ...providerCommand.args].join(" ");
          await this.tmux.runCommandInPane(paneTarget(pane), fullCommand);

          this.agentRepo.updateStatus(agent.id, "running");
          this.agentRepo.updateAttachment(agent.id, true);
          this.providerProfileRepo.upsert(
            agent.workspaceId,
            agent.providerId,
            { binary: providerCommand.binary, args: providerCommand.args },
            providerCommand.env
          );

          this.events.publish({ type: "AgentStateChanged", agentId: agent.id, status: "running", paneRef: pane });
          return { ok: true };
        }
        case "StopAgent": {
          const agent = this.agentRepo.get(intent.agentId);
          if (!agent?.paneRef) {
            return { ok: false, error: "No pane found for agent" };
          }

          if (await this.tmux.paneExists(paneTarget(agent.paneRef))) {
            await this.tmux.killPane(paneTarget(agent.paneRef));
          }

          this.agentRepo.updateStatus(agent.id, "stopped");
          this.agentRepo.updatePane(agent.id, undefined, false);
          this.events.publish({ type: "PaneDetached", agentId: agent.id });
          this.events.publish({ type: "AgentStateChanged", agentId: agent.id, status: "stopped" });
          return { ok: true };
        }
        case "RestartAgent": {
          const stopped = await this.dispatch({ type: "StopAgent", agentId: intent.agentId });
          if (!stopped.ok) {
            return stopped;
          }
          return this.dispatch({ type: "StartAgent", agentId: intent.agentId });
        }
        case "SplitPane": {
          const agent = this.agentRepo.get(intent.agentId);
          if (!agent) {
            return { ok: false, error: "Agent not found" };
          }
          const sessionName = sessionNameForWorkspace(agent.workspaceId);
          const pane = await this.tmux.newPaneForAgent(sessionName, agent.cwd, agent.id);
          this.agentRepo.updatePane(agent.id, pane, true);
          this.events.publish({ type: "PaneAttached", agentId: agent.id, pane });
          this.events.publish({ type: "AgentStateChanged", agentId: agent.id, status: agent.status, paneRef: pane });
          return { ok: true };
        }
        case "AttachTerminalView": {
          const agent = this.agentRepo.get(intent.agentId);
          if (!agent?.paneRef) {
            return { ok: false, error: "No pane for agent" };
          }
          this.events.publish({ type: "PaneAttached", agentId: agent.id, pane: agent.paneRef });
          return { ok: true };
        }
        case "SyncWorkspace": {
          const graph = this.layoutRepo.load(intent.workspaceId) ?? {
            version: 1,
            root: { type: "pane", paneId: "default" }
          };
          this.layoutRepo.save(intent.workspaceId, graph);
          this.events.publish({
            type: "RecoverySuggested",
            workspaceId: intent.workspaceId,
            action: "Reattach",
            reason: "Workspace sync completed"
          });
          return { ok: true };
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unknown orchestrator error";
      this.events.publish({ type: "CommandFailed", command: intent.type, stderr: message, category: "tmux" });
      return { ok: false, error: message };
    }
  }

  private async allocateDedicatedPane(agent: Agent, sessionName: string): Promise<PaneRef> {
    const panes = await this.tmux.listPanes(sessionName);
    const assigned = new Set(
      this.agentRepo
        .listByWorkspace(agent.workspaceId)
        .filter((existing) => existing.id !== agent.id)
        .map((existing) => existing.paneRef)
        .filter((pane): pane is PaneRef => Boolean(pane))
        .map((pane) => paneTarget(pane))
    );

    const freePane = panes.find((pane) => !assigned.has(paneTarget(pane)));
    if (freePane) {
      return freePane;
    }

    return this.tmux.newPaneForAgent(sessionName, agent.cwd, agent.id);
  }

  private ensureMemoryFiles(repoPath: string): void {
    const memoryDir = path.join(repoPath, ".beam", "memory");
    fs.mkdirSync(memoryDir, { recursive: true });
    for (const file of ["overview.md", "decisions.md", "tasks.md"]) {
      const target = path.join(memoryDir, file);
      if (!fs.existsSync(target)) {
        fs.writeFileSync(target, `# ${file.replace(".md", "")}\n\n`, "utf8");
      }
    }
  }
}
