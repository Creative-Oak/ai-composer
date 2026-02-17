import Database from "better-sqlite3";
import crypto from "node:crypto";
import type { Agent, AgentRuntime, AgentStatus, LayoutGraph, ProviderId, Workspace } from "../../shared/contracts";

function now(): string {
  return new Date().toISOString();
}

export class WorkspaceRepository {
  constructor(private readonly conn: Database.Database) {}

  openOrCreate(repoPath: string): Workspace {
    const existing = this.conn
      .prepare("SELECT * FROM workspaces WHERE repo_path = ?")
      .get(repoPath) as
      | { id: string; name: string; repo_path: string; created_at: string; updated_at: string }
      | undefined;

    if (existing) {
      this.conn.prepare("UPDATE workspaces SET updated_at = ? WHERE id = ?").run(now(), existing.id);
      return this.map(existing);
    }

    const id = crypto.randomUUID();
    const ts = now();
    const name = repoPath.split("/").filter(Boolean).pop() ?? "workspace";
    this.conn
      .prepare("INSERT INTO workspaces(id, name, repo_path, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
      .run(id, name, repoPath, ts, ts);

    return {
      id,
      name,
      repoPath,
      createdAt: ts,
      updatedAt: ts
    };
  }

  list(): Workspace[] {
    const rows = this.conn.prepare("SELECT * FROM workspaces ORDER BY updated_at DESC").all() as {
      id: string;
      name: string;
      repo_path: string;
      created_at: string;
      updated_at: string;
    }[];
    return rows.map((row) => this.map(row));
  }

  private map(row: { id: string; name: string; repo_path: string; created_at: string; updated_at: string }): Workspace {
    return {
      id: row.id,
      name: row.name,
      repoPath: row.repo_path,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }
}

export class AgentRepository {
  constructor(private readonly conn: Database.Database) {}

  create(args: { workspaceId: string; providerId: ProviderId; name: string; cwd: string }): Agent {
    const id = crypto.randomUUID();
    const ts = now();
    this.conn
      .prepare(
        "INSERT INTO agents(id, workspace_id, provider_id, name, status, cwd, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .run(id, args.workspaceId, args.providerId, args.name, "created", args.cwd, ts, ts);

    return {
      id,
      workspaceId: args.workspaceId,
      providerId: args.providerId,
      name: args.name,
      status: "created",
      cwd: args.cwd,
      createdAt: ts,
      updatedAt: ts
    };
  }

  get(agentId: string): Agent | undefined {
    const row = this.conn.prepare("SELECT * FROM agents WHERE id = ?").get(agentId) as
      | {
          id: string;
          workspace_id: string;
          provider_id: ProviderId;
          name: string;
          status: AgentStatus;
          tmux_session: string | null;
          tmux_window: string | null;
          tmux_pane: string | null;
          cwd: string;
          created_at: string;
          updated_at: string;
        }
      | undefined;

    if (!row) {
      return undefined;
    }

    return {
      id: row.id,
      workspaceId: row.workspace_id,
      providerId: row.provider_id,
      name: row.name,
      status: row.status,
      cwd: row.cwd,
      paneRef:
        row.tmux_session && row.tmux_window && row.tmux_pane
          ? { session: row.tmux_session, window: row.tmux_window, pane: row.tmux_pane }
          : undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };
  }

  listByWorkspace(workspaceId: string): Agent[] {
    const rows = this.conn.prepare("SELECT id FROM agents WHERE workspace_id = ? ORDER BY updated_at DESC").all(workspaceId) as {
      id: string;
    }[];
    return rows.map((row) => this.get(row.id)).filter((value): value is Agent => Boolean(value));
  }

  listAll(): Agent[] {
    const rows = this.conn.prepare("SELECT id FROM agents ORDER BY updated_at DESC").all() as { id: string }[];
    return rows.map((row) => this.get(row.id)).filter((value): value is Agent => Boolean(value));
  }

  updateStatus(agentId: string, status: AgentStatus): void {
    this.conn.prepare("UPDATE agents SET status = ?, updated_at = ? WHERE id = ?").run(status, now(), agentId);
  }

  updatePane(
    agentId: string,
    pane: { session: string; window: string; pane: string } | undefined,
    attached = false
  ): void {
    this.conn
      .prepare(
        "UPDATE agents SET tmux_session = ?, tmux_window = ?, tmux_pane = ?, attached = ?, last_seen_at = ?, updated_at = ? WHERE id = ?"
      )
      .run(pane?.session ?? null, pane?.window ?? null, pane?.pane ?? null, attached ? 1 : 0, now(), now(), agentId);
  }

  updateAttachment(agentId: string, attached: boolean): void {
    this.conn
      .prepare("UPDATE agents SET attached = ?, last_seen_at = ?, updated_at = ? WHERE id = ?")
      .run(attached ? 1 : 0, now(), now(), agentId);
  }

  runtimeByWorkspace(workspaceId: string): AgentRuntime[] {
    const rows = this.conn
      .prepare(
        "SELECT id, tmux_session, tmux_window, tmux_pane, attached, last_seen_at FROM agents WHERE workspace_id = ? ORDER BY updated_at DESC"
      )
      .all(workspaceId) as {
      id: string;
      tmux_session: string | null;
      tmux_window: string | null;
      tmux_pane: string | null;
      attached: number;
      last_seen_at: string | null;
    }[];

    return rows.map((row) => ({
      agentId: row.id,
      paneRef:
        row.tmux_session && row.tmux_window && row.tmux_pane
          ? { session: row.tmux_session, window: row.tmux_window, pane: row.tmux_pane }
          : undefined,
      sessionName: row.tmux_session ?? "",
      attached: row.attached === 1,
      lastSeenAt: row.last_seen_at ?? now()
    }));
  }
}

export class LayoutRepository {
  constructor(private readonly conn: Database.Database) {}

  save(workspaceId: string, graph: LayoutGraph): void {
    const existing = this.conn.prepare("SELECT id FROM layouts WHERE workspace_id = ?").get(workspaceId) as
      | { id: string }
      | undefined;

    if (existing) {
      this.conn
        .prepare("UPDATE layouts SET graph_json = ?, version = ?, updated_at = ? WHERE id = ?")
        .run(JSON.stringify(graph), graph.version, now(), existing.id);
      return;
    }

    this.conn
      .prepare("INSERT INTO layouts(id, workspace_id, graph_json, version, updated_at) VALUES (?, ?, ?, ?, ?)")
      .run(crypto.randomUUID(), workspaceId, JSON.stringify(graph), graph.version, now());
  }

  load(workspaceId: string): LayoutGraph | undefined {
    const row = this.conn.prepare("SELECT graph_json FROM layouts WHERE workspace_id = ?").get(workspaceId) as
      | { graph_json: string }
      | undefined;
    if (!row) {
      return undefined;
    }
    return JSON.parse(row.graph_json) as LayoutGraph;
  }
}

export class ProviderProfileRepository {
  constructor(private readonly conn: Database.Database) {}

  upsert(workspaceId: string, providerId: ProviderId, commandJson: Record<string, unknown>, envJson: Record<string, string>): void {
    const existing = this.conn
      .prepare("SELECT id FROM provider_profiles WHERE workspace_id = ? AND provider_id = ?")
      .get(workspaceId, providerId) as { id: string } | undefined;

    if (existing) {
      this.conn
        .prepare("UPDATE provider_profiles SET command_json = ?, env_json = ?, updated_at = ? WHERE id = ?")
        .run(JSON.stringify(commandJson), JSON.stringify(envJson), now(), existing.id);
      return;
    }

    this.conn
      .prepare(
        "INSERT INTO provider_profiles(id, workspace_id, provider_id, command_json, env_json, updated_at) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run(crypto.randomUUID(), workspaceId, providerId, JSON.stringify(commandJson), JSON.stringify(envJson), now());
  }
}
